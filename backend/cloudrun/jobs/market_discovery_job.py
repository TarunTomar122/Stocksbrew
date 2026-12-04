from __future__ import annotations

import argparse
import subprocess
import sys

BUILDER_TIMEOUT_S = 900


def main() -> None:
    parser = argparse.ArgumentParser(description="Non-critical market discovery models")
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--lane", default="market_discovery")
    parser.add_argument("--market", choices=["US", "IN"], required=True)
    parser.add_argument("--universe", required=True)
    args = parser.parse_args()

    market_only = ["--market", args.market]
    universe_pair = [
        "--ai-universe",
        args.universe,
        "--price-universe",
        args.universe,
    ]
    # Run these one at a time. Heat list, divergence and sentiment flip each load
    # every stored news enrichment (~48k articles, ~0.9 GB per process). Side by
    # side, the 10:30 and 17:00 ET runs peaked at 2.7 GB with ~3.3 GB available,
    # and the 22:01 UTC page-load stalls on Dec 2 and Dec 3 lined up with them.
    # Nothing waits on these, so the extra ~2 minutes is fine. Heat list goes
    # first: it is the only one the app reads (lib/heat.ts). Each gets at most
    # BUILDER_TIMEOUT_S so a stuck one can't hold up the rest; a killed builder
    # leaves its previous output in place.
    commands = [
        [sys.executable, "-m", "backend.scripts.build_heat_list", *market_only, *universe_pair],
        [sys.executable, "-m", "backend.scripts.build_interesting_stocks", *market_only, *universe_pair],
        [sys.executable, "-m", "backend.scripts.build_divergence", *market_only, *universe_pair],
        [sys.executable, "-m", "backend.scripts.build_sentiment_flip", *market_only, *universe_pair],
    ]
    failures: list[str] = []
    for command in commands:
        try:
            result = subprocess.run(command, check=False, timeout=BUILDER_TIMEOUT_S)
        except subprocess.TimeoutExpired:
            print(f"timed out after {BUILDER_TIMEOUT_S}s: {command[2]}", flush=True)
            failures.append(" ".join(command))
            continue
        if result.returncode != 0:
            failures.append(" ".join(command))
    print(
        {
            "run_id": args.run_id,
            "lane": args.lane,
            "model_count": len(commands),
            "failure_count": len(failures),
            "failures": failures,
        }
    )
    if failures:
        raise RuntimeError(f"{len(failures)} market discovery models failed")


if __name__ == "__main__":
    main()
