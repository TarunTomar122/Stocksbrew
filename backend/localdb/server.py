"""Minimal authenticated HTTP API for the local document store."""

from __future__ import annotations

import argparse
import hmac
import json
import os
import sys
import threading
import time
import traceback
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, unquote, urlsplit

from .firestore import (
    LocalFirestoreClient,
    _MISSING,
    _apply_operation,
    _delete_field,
    _field_value,
    _select_data,
    _set_field,
)
from .metrics import DEFAULT_WINDOW_SECONDS, StoreMetrics, collection_label, per_collection_sizes, start_summary_logger
from .paths import validate_collection_name, validate_document_path, validate_path_prefix
from .query import sql_selectable
from .store import LocalDocumentStore

MAX_BODY_BYTES = 16 * 1024 * 1024
MAX_BATCH_DOCUMENTS = 500
MAX_BATCH_GET_DOCUMENTS = 500
MAX_LIST_DOCUMENTS = 5_000
MAX_QUERY_DOCUMENTS = 10_000
QUERY_CONCURRENCY = 4
# What this server can do beyond the original API, listed in /health so an
# operator (or a client) can tell which code is deployed. "select_sql": a
# `select` field mask on GET /documents/<path>, /documents:batchGet and /query
# is applied inside SQLite, so the unselected part of a document is never
# decoded or sent. Older servers already accepted `select` on batchGet and
# /query (projected in Python after a whole read) and ignore it on GET.
FEATURES = ("select_sql",)


# The client only sees "internal error": the cause goes to the journal (Nov 29: a burst of 500s at 11:50 left nothing
# to go on). One full traceback per exception type a minute, then a count, so a failure on every request cannot fill the
# 2 GB journal and push out everything else.
INTERNAL_ERROR_LOG_INTERVAL_SECONDS = 60.0
_internal_error_log_lock = threading.Lock()
_internal_error_log: dict[str, tuple[float, int]] = {}


def _log_internal_error(line: str, error: BaseException, now: float | None = None) -> None:
    """``line`` (method and path, never the query or headers) and the active traceback, rate-limited (never raises)."""

    try:
        now = time.monotonic() if now is None else now
        kind = type(error).__name__
        with _internal_error_log_lock:
            last, suppressed = _internal_error_log.get(kind, (float("-inf"), 0))
            if now - last < INTERNAL_ERROR_LOG_INTERVAL_SECONDS:
                _internal_error_log[kind] = (last, suppressed + 1)
                return
            _internal_error_log[kind] = (now, 0)
        more = f" (+{suppressed} more {kind} in the last minute)" if suppressed else ""
        sys.stderr.write(f"{line}{more}\n{traceback.format_exc().rstrip()}\n")
        sys.stderr.flush()
    except Exception:
        pass


def _read_documents(store: LocalDocumentStore, paths: list[str], select: list[str] | None) -> list[dict[str, Any]]:
    """Documents by path, projected to ``select`` when given (same shape either way)."""

    if select is None or sql_selectable(select):
        return store.get_many(paths, select=select)
    # A field path SQLite's JSON path cannot address: read whole, project here.
    documents = store.get_many(paths)
    for document in documents:
        document["data"] = _select_data(document["data"], select)
    return documents


def _write_counts(paths: Any) -> dict[str, tuple[int, int]]:
    """Documents written per collection (bytes are not counted for writes)."""

    counts: dict[str, int] = {}
    for path in paths:
        label = collection_label(str(path))
        counts[label] = counts.get(label, 0) + 1
    return {label: (count, 0) for label, count in counts.items()}


def _resolve_value(value: Any, existing: Any = _MISSING) -> Any:
    if isinstance(value, dict):
        transform = value.get("__localdb_transform__")
        if transform == "delete":
            return _MISSING
        if transform == "server_timestamp":
            return datetime.now(timezone.utc).isoformat()
        if transform == "increment":
            current = existing if isinstance(existing, (int, float)) and not isinstance(existing, bool) else 0
            return current + value.get("value", 0)
        if transform in {"array_union", "array_remove"}:
            current = list(existing) if isinstance(existing, list) else []
            values = value.get("values") if isinstance(value.get("values"), list) else []
            if transform == "array_union":
                for item in values:
                    if item not in current:
                        current.append(item)
                return current
            remove = {repr(item) for item in values}
            return [item for item in current if repr(item) not in remove]
        return {key: _resolve_value(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_resolve_value(item) for item in value]
    return value


def _resolve_operation(existing: dict[str, Any], operation: dict[str, Any]) -> dict[str, Any]:
    return _apply_operation(existing, operation, _resolve_value, _MISSING)


# How long an idle keep-alive connection is held open. Longer than Caddy's
# upstream keep-alive (2 minutes), so the proxy is the side that closes an idle
# connection and never sends a request down one this server just dropped.
KEEPALIVE_IDLE_SECONDS = 150
# Pending connections the kernel queues for accept(). The socketserver default
# is 5: past that, new connections were dropped and the client retried the SYN
# about a second later, which showed up as one-second stalls whenever more than
# about six requests were in flight at once.
ACCEPT_BACKLOG = 128


class _HTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = ACCEPT_BACKLOG


class LocalDBRequestHandler(BaseHTTPRequestHandler):
    server: _HTTPServer
    # Keep-alive: a caller (Caddy, the web app, a job) reuses one connection
    # for many requests instead of paying a new TCP handshake on each. Every
    # response states its Content-Length (see _send_json), which HTTP/1.1
    # needs to know where one response ends and the next begins.
    protocol_version = "HTTP/1.1"
    # Applied to the connection socket: closes idle keep-alive connections and
    # bounds a stalled read.
    timeout = KEEPALIVE_IDLE_SECONDS
    # Headers and body go out as two writes; without TCP_NODELAY the second one
    # can wait on a delayed ACK (tens of milliseconds) on a reused connection.
    disable_nagle_algorithm = True

    def log_message(self, _format: str, *_args: Any) -> None:
        return

    def parse_request(self) -> bool:
        # Reset per request: one connection now carries many requests.
        self._body_consumed = False
        self._started = time.monotonic()
        return super().parse_request()

    def _elapsed_ms(self) -> float:
        return (time.monotonic() - getattr(self, "_started", time.monotonic())) * 1000

    def _record(self, endpoint: str, per_collection: dict[str, tuple[int, int]]) -> None:
        """One sample per collection for /metrics (never raises)."""

        try:
            self.server.metrics.record(endpoint, per_collection, self._elapsed_ms())
        except Exception:
            pass

    def _send_documents(self, endpoint: str, documents: list[dict[str, Any]], empty_label: str) -> None:
        """``{"documents": [...], "count": n}``, recorded per collection with each document's encoded size.

        The body is the same bytes ``json.dumps`` would give (same separators and
        key order); each document is encoded once and its length kept.
        """

        encoded = [json.dumps(document, ensure_ascii=True, separators=(",", ":")).encode("utf-8") for document in documents]
        body = b'{"documents":[' + b",".join(encoded) + b'],"count":' + str(len(documents)).encode("ascii") + b"}"
        self._send_body(body, 200)
        sizes = per_collection_sizes(documents, (len(item) for item in encoded))
        self._record(endpoint, sizes or {empty_label: (0, 0)})

    def _has_unread_body(self) -> bool:
        if getattr(self, "_body_consumed", False):
            return False
        if self.headers.get("Transfer-Encoding"):
            return True
        try:
            return int(self.headers.get("Content-Length") or "0") > 0
        except ValueError:
            return True

    def _send_json(self, payload: dict[str, Any], status: int = 200) -> int:
        body = json.dumps(payload, ensure_ascii=True, separators=(",", ":")).encode("utf-8")
        self._send_body(body, status)
        return len(body)

    def _send_body(self, body: bytes, status: int) -> None:
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        # Tells the web app this server queues connections instead of dropping
        # them, so it may run more requests at once (lib/local-firestore.ts).
        self.send_header("X-LocalDB-Backlog", str(self.server.request_queue_size))
        if self._has_unread_body():
            # Answered before reading the request body (refused, too large,
            # bad length). Its bytes are still on the socket and would be read
            # as the next request, so this connection ends here.
            self.close_connection = True
            self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def _error(self, message: str, status: int) -> None:
        error = sys.exc_info()[1] if status >= 500 else None
        if isinstance(error, (BrokenPipeError, ConnectionResetError)):
            # The client went away (the web app aborts a slow read): no one to answer, and nothing went wrong here.
            self.close_connection = True
            return
        if error is not None:
            _log_internal_error(f"localdb {message} ({status}) {self.command} {urlsplit(self.path).path}", error)
        self._send_json({"error": message}, status)

    def _authorised(self) -> bool:
        header = self.headers.get("Authorization", "")
        token = header[7:] if header.startswith("Bearer ") else self.headers.get("X-LocalDB-Token", "")
        return bool(token) and hmac.compare_digest(token, self.server.api_token)

    def _require_auth(self) -> bool:
        if self._authorised():
            return True
        self._error("authentication required", 401)
        return False

    def _read_json(self) -> Any:
        raw_length = self.headers.get("Content-Length")
        try:
            length = int(raw_length or "-1")
        except ValueError as error:
            raise ValueError("invalid request body") from error
        if length < 0 or length > MAX_BODY_BYTES or self.headers.get("Transfer-Encoding"):
            raise ValueError("request body is too large or missing")
        raw = self.rfile.read(length)
        self._body_consumed = len(raw) == length
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise ValueError("request body must be valid JSON") from error

    def _allowed(self, path: str) -> bool:
        allowed = self.server.allowed_collections
        return isinstance(path, str) and (not allowed or path.split("/", 1)[0] in allowed)

    def do_GET(self) -> None:
        parsed = urlsplit(self.path)
        if parsed.path == "/health":
            try:
                self._send_json({"ok": self.server.store.health(), "service": "localdb", "features": list(FEATURES)})
            except Exception:
                self._send_json({"ok": False, "service": "localdb"}, 503)
            return
        if not self._require_auth():
            return
        try:
            if parsed.path == "/metrics":
                # ?window=<seconds> narrows the rolling window (never widens it).
                raw_window = parse_qs(parsed.query).get("window", [""])[0] if parsed.query else ""
                window = float(raw_window) if raw_window else None
                if window is not None and not (0 < window <= 86_400):
                    raise ValueError("window is out of range")
                self._send_json(self.server.metrics.snapshot(window))
                return
            if parsed.path == "/documents":
                query = parse_qs(parsed.query, strict_parsing=True)
                collection = validate_collection_name(query.get("collection", [""])[0])
                if not self._allowed(collection):
                    self._error("collection is not allowed", 403)
                    return
                prefix_value = query.get("prefix", [None])[0]
                prefix = validate_path_prefix(prefix_value) if prefix_value else None
                raw_limit = query.get("limit", ["1000"])[0]
                limit = int(raw_limit)
                if limit < 0 or limit > MAX_LIST_DOCUMENTS:
                    raise ValueError("limit is out of range")
                documents = self.server.store.list_documents(collection, prefix=prefix, limit=limit)
                self._send_documents("list", documents, collection_label(collection))
                return
            if parsed.path.startswith("/documents/"):
                path = validate_document_path(unquote(parsed.path[len("/documents/") :]))
                if not self._allowed(path):
                    self._error("collection is not allowed", 403)
                    return
                # ?select=a&select=b.c: only those fields. Absent: the whole document.
                select = parse_qs(parsed.query).get("select") if parsed.query else None
                documents = _read_documents(self.server.store, [path], select)
                document = documents[0] if documents else None
                if document is None:
                    self._error("document not found", 404)
                    self._record("get", {collection_label(path): (0, 0)})
                else:
                    size = self._send_json({"document": document})
                    self._record("get", {collection_label(path): (1, size)})
                return
            self._error("not found", 404)
        except ValueError as error:
            self._error(str(error), 400)
        except RuntimeError as error:
            self._error(str(error), 409)
        except Exception:
            self._error("internal error", 500)

    def do_PUT(self) -> None:
        if not self._require_auth():
            return
        parsed = urlsplit(self.path)
        try:
            if not parsed.path.startswith("/documents/"):
                self._error("not found", 404)
                return
            path = validate_document_path(unquote(parsed.path[len("/documents/") :]))
            if not self._allowed(path):
                self._error("collection is not allowed", 403)
                return
            body = self._read_json()
            if not isinstance(body, dict) or "data" not in body:
                raise ValueError("body must contain data")
            operation = {
                "op": "create" if body.get("create") else "set",
                "path": path,
                "data": body["data"],
                "merge": bool(body.get("merge")),
            }
            document = self.server.store.apply_operations(
                [operation],
                resolve_operation=_resolve_operation,
            )[0]
            self._send_json({"document": document})
            self._record("put", {collection_label(path): (1, 0)})
        except ValueError as error:
            self._error(str(error), 400)
        except Exception:
            self._error("internal error", 500)

    def do_POST(self) -> None:
        if not self._require_auth():
            return
        endpoint = urlsplit(self.path).path
        if endpoint == "/documents:batchGet":
            try:
                body = self._read_json()
                paths = body.get("paths") if isinstance(body, dict) else None
                select = body.get("select") if isinstance(body, dict) else None
                if not isinstance(paths, list) or len(paths) > MAX_BATCH_GET_DOCUMENTS:
                    raise ValueError("paths must be a list of at most 500 items")
                if select is not None and (not isinstance(select, list) or not all(isinstance(item, str) for item in select)):
                    raise ValueError("select must be a list of field paths")
                valid_paths = [validate_document_path(path) for path in paths]
                for path in valid_paths:
                    if not self._allowed(path):
                        self._error("collection is not allowed", 403)
                        return
                documents = _read_documents(self.server.store, valid_paths, select)
                empty = collection_label(valid_paths[0]) if valid_paths else "-"
                self._send_documents("batchGet", documents, empty)
            except ValueError as error:
                self._error(str(error), 400)
            except Exception:
                self._error("internal error", 500)
            return
        if endpoint == "/query":
            acquired = False
            try:
                body = self._read_json()
                collection = body.get("collection") if isinstance(body, dict) else None
                if not isinstance(collection, str) or not collection:
                    raise ValueError("collection is required")
                if not self._allowed(collection):
                    self._error("collection is not allowed", 403)
                    return
                client = LocalFirestoreClient(self.server.store)
                query = client.collection_group(collection) if body.get("collection_group") else client.collection(collection)
                filters = body.get("filters") or []
                orders = body.get("orders") or []
                if not isinstance(filters, list) or not isinstance(orders, list):
                    raise ValueError("filters and orders must be lists")
                for item in filters:
                    if not isinstance(item, dict):
                        raise ValueError("invalid query filter")
                    query = query.where(item.get("field"), item.get("op"), item.get("value"))
                for item in orders:
                    if not isinstance(item, dict):
                        raise ValueError("invalid query order")
                    query = query.order_by(item.get("field"), item.get("direction", "ASCENDING"))
                if body.get("select") is not None:
                    query = query.select(body["select"])
                if body.get("limit") is not None:
                    limit = int(body["limit"])
                    if limit < 0 or limit > MAX_QUERY_DOCUMENTS:
                        raise ValueError("limit is out of range")
                    query = query.limit(limit)
                else:
                    query = query.limit(MAX_QUERY_DOCUMENTS)
                if not self.server.query_gate.acquire(timeout=30):
                    self._error("query backlog", 503)
                    return
                acquired = True
                started = time.monotonic()
                documents = [
                    {"path": snap.reference.path, "data": snap.to_dict() or {}}
                    for snap in query.stream()
                ]
                elapsed_ms = int((time.monotonic() - started) * 1000)
                print(
                    "localdb query "
                    f"collection={collection} group={bool(body.get('collection_group'))} "
                    f"filters={len(filters)} orders={len(orders)} limit={query._limit_count} "
                    f"rows={len(documents)} ms={elapsed_ms}",
                    flush=True,
                )
                label = f"{collection} (group)" if body.get("collection_group") else collection_label(collection)
                self._send_documents("query", documents, label)
            except ValueError as error:
                self._error(str(error), 400)
            except Exception:
                self._error("internal error", 500)
            finally:
                if acquired:
                    self.server.query_gate.release()
            return
        if endpoint not in {"/documents:batchUpsert", "/documents:batchWrite", "/transactions:commit"}:
            self._error("not found", 404)
            return
        try:
            body = self._read_json()
            if endpoint == "/transactions:commit":
                reads = body.get("reads", {}) if isinstance(body, dict) else {}
                operations = body.get("operations", []) if isinstance(body, dict) else []
                if not isinstance(reads, dict) or not isinstance(operations, list):
                    raise ValueError("transaction body is invalid")
                for path in [*reads.keys(), *(operation.get("path", "") for operation in operations)]:
                    valid_path = validate_document_path(path)
                    if not self._allowed(valid_path):
                        self._error("collection is not allowed", 403)
                        return
                expected = {validate_document_path(path): value for path, value in reads.items()}
                result = self.server.store.apply_operations(
                    operations,
                    expected,
                    resolve_operation=_resolve_operation,
                )
                self._send_json({"count": len(result), "documents": [item for item in result if item]})
                self._record("commit", _write_counts(operation.get("path", "") for operation in operations))
                return
            if endpoint == "/documents:batchWrite":
                operations = body.get("operations") if isinstance(body, dict) else None
                if not isinstance(operations, list) or len(operations) > MAX_BATCH_DOCUMENTS:
                    raise ValueError("operations must be a list of at most 500 items")
                for operation in operations:
                    path = validate_document_path(operation.get("path", ""))
                    if not self._allowed(path):
                        self._error("collection is not allowed", 403)
                        return
                result = self.server.store.apply_operations(
                    operations,
                    resolve_operation=_resolve_operation,
                )
                self._send_json({"count": len(result), "documents": [item for item in result if item]})
                self._record("batchWrite", _write_counts(operation.get("path", "") for operation in operations))
                return
            documents = body.get("documents") if isinstance(body, dict) else None
            if not isinstance(documents, list) or len(documents) > MAX_BATCH_DOCUMENTS:
                raise ValueError("documents must be a list of at most 500 items")
            for document in documents:
                if not isinstance(document, dict):
                    raise ValueError("each document must be an object")
                path = validate_document_path(document.get("path", ""))
                if not self._allowed(path):
                    self._error("collection is not allowed", 403)
                    return
            result = self.server.store.batch_upsert(documents)
            self._send_json({"documents": result, "count": len(result)})
            self._record("batchUpsert", _write_counts(document.get("path", "") for document in documents))
        except ValueError as error:
            self._error(str(error), 400)
        except RuntimeError as error:
            self._error(str(error), 409)
        except Exception:
            self._error("internal error", 500)

    def do_DELETE(self) -> None:
        if not self._require_auth():
            return
        parsed = urlsplit(self.path)
        try:
            if not parsed.path.startswith("/documents/"):
                self._error("not found", 404)
                return
            path = validate_document_path(unquote(parsed.path[len("/documents/") :]))
            if not self._allowed(path):
                self._error("collection is not allowed", 403)
                return
            self.server.store.delete(path)
            self._send_json({"deleted": path})
            self._record("delete", {collection_label(path): (1, 0)})
        except ValueError as error:
            self._error(str(error), 400)
        except Exception:
            self._error("internal error", 500)


def make_server(
    host: str,
    port: int,
    store: LocalDocumentStore,
    token: str,
    allowed_collections: set[str] | None = None,
) -> _HTTPServer:
    if not token:
        raise ValueError("API token is required")
    server = _HTTPServer((host, port), LocalDBRequestHandler)
    server.store = store
    server.api_token = token
    server.allowed_collections = allowed_collections or set()
    server.query_gate = threading.Semaphore(QUERY_CONCURRENCY)
    server.metrics = StoreMetrics(window_seconds=_env_seconds("LOCALDB_METRICS_WINDOW_SECONDS", DEFAULT_WINDOW_SECONDS))
    return server


def _env_seconds(name: str, default: float) -> float:
    try:
        return max(0.0, float(os.getenv(name, "") or default))
    except ValueError:
        return default


def _env_collections() -> set[str] | None:
    raw = os.getenv("LOCALDB_ALLOWED_COLLECTIONS", "")
    if not raw.strip():
        return None
    return {validate_collection_name(item.strip()) for item in raw.split(",") if item.strip()}


def main() -> None:
    parser = argparse.ArgumentParser(description="serve the local document store")
    parser.add_argument("--db", default=os.getenv("LOCALDB_PATH", "localdb.sqlite3"))
    parser.add_argument("--host", default=os.getenv("LOCALDB_HOST", "127.0.0.1"))
    parser.add_argument("--port", type=int, default=int(os.getenv("LOCALDB_PORT", "8500")))
    args = parser.parse_args()
    store = LocalDocumentStore(args.db)
    server = make_server(args.host, args.port, store, os.getenv("LOCALDB_API_TOKEN", ""), _env_collections())
    print(f"localdb listening on {args.host}:{args.port}", flush=True)
    # A compact read summary every 5 minutes (LOCALDB_METRICS_LOG_SECONDS, 0 = off); the full one is GET /metrics.
    start_summary_logger(server.metrics, _env_seconds("LOCALDB_METRICS_LOG_SECONDS", 300))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
