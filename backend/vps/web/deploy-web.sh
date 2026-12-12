#!/usr/bin/env bash
# Build the web app on this machine (the VPS has too little memory to build) and ship it to the VPS.
#   bash backend/vps/web/deploy-web.sh [git-ref]      default: HEAD; it must contain origin/main (ALLOW_STALE=1 skips)
# Needs: ssh alias "vps", the production env at $WEB_ENV (default ~/.config/tikrr/web.env, mode 600; it holds
# NEXT_PUBLIC_* values, which are baked into the build). Keeps the last 2 releases; rollback = point
# /opt/tikrr-web/current at the older one and restart tikrr-web.
set -euo pipefail
REF="${1:-HEAD}"
WEB_ENV="${WEB_ENV:-$HOME/.config/tikrr/web.env}"
REPO="$(git rev-parse --show-toplevel)"
# Every build must contain origin/main: on Nov 22 "deploy-web.sh main" from a worktree resolved the never-pulled local
# main and had Nov 18's build live for three minutes. An older build on purpose (a rollback by rebuild): ALLOW_STALE=1.
git -C "$REPO" rev-parse --verify -q "$REF^{commit}" >/dev/null || { echo "unknown ref $REF" >&2; exit 1; }
if GIT_TERMINAL_PROMPT=0 GIT_SSH_COMMAND="ssh -o ConnectTimeout=10 -o BatchMode=yes" git -C "$REPO" fetch -q origin main 2>/dev/null; then
  if [ "${ALLOW_STALE:-}" != 1 ] && ! git -C "$REPO" merge-base --is-ancestor origin/main "$REF"; then
    echo "$REF is missing $(git -C "$REPO" rev-list --count "$REF..origin/main") commit(s) on origin/main: deploy origin/main, or ALLOW_STALE=1 for an older build" >&2
    exit 1
  fi
else
  echo "warning: could not fetch origin; $REF not checked against origin/main" >&2
fi
SHA="$(git -C "$REPO" rev-parse --short "$REF")"
# A dedicated worktree with its own real node_modules: a symlinked node_modules makes Next's standalone file
# tracing write outside the build folder. Created once: git worktree add --detach ~/.cache/tikrr-web-build main
# && (cd ~/.cache/tikrr-web-build && npm ci --ignore-scripts).
WORK="${WEB_BUILD_DIR:-$HOME/.cache/tikrr-web-build}"
[ -s "$WEB_ENV" ] || { echo "missing $WEB_ENV" >&2; exit 1; }
[ -d "$WORK/node_modules" ] || { echo "missing build worktree $WORK (see the comment above)" >&2; exit 1; }
git -C "$WORK" checkout -q -f --detach "$(git -C "$REPO" rev-parse "$REF")"
git -C "$WORK" clean -fdq -e node_modules -e .next
if ! git -C "$WORK" diff --quiet HEAD -- package-lock.json 2>/dev/null || [ "$WORK/package-lock.json" -nt "$WORK/node_modules/.package-lock.json" ]; then
  ( cd "$WORK" && npm ci --no-audit --no-fund --ignore-scripts >/dev/null )
fi
# Next's bundled @vercel/og leaks every OG render into wasm memory: free it (scripts/patch-next-og.mjs). Run from
# this checkout, not the ref being built, so rebuilding an older ref (a rollback) gets the fix too.
node "$REPO/scripts/patch-next-og.mjs" "$WORK"
# Next 13.5 buffers each page's HTML by copying the whole buffer again per chunk, quadratic in page size (the
# screener's Show all took 5 s, 4 of them in that loop): join the chunks once instead (scripts/patch-next-stream.mjs).
node "$REPO/scripts/patch-next-stream.mjs" "$WORK"
trap 'rm -f "$WORK/.env.production.local"' EXIT
cp "$WEB_ENV" "$WORK/.env.production.local"
( cd "$WORK" && rm -rf .next/standalone && NEXT_OUTPUT=standalone NEXT_PUBLIC_APP_VERSION="$SHA" npx next build )
rm -f "$WORK/.env.production.local"
OUT="$WORK/.next/standalone"
node "$REPO/scripts/patch-next-og.mjs" --check "$OUT"
node "$REPO/scripts/patch-next-stream.mjs" --check "$OUT"
mkdir -p "$OUT/.next" && cp -R "$WORK/.next/static" "$OUT/.next/static"
[ -d "$WORK/public" ] && cp -R "$WORK/public" "$OUT/public"
# Never ship env files inside the build.
find "$OUT" -maxdepth 1 -name '.env*' -delete
SHARP="$(node -p "require('$REPO/node_modules/sharp/package.json').version")"
ssh vps "mkdir -p /opt/tikrr-web/releases/$SHA"
rsync -a --delete "$OUT/" "vps:/opt/tikrr-web/releases/$SHA/"
# Native modules must match the VPS (linux x64), not this laptop.
# sharp's prebuilt binaries (@img/sharp-*) are per platform: swap the laptop's for linux-x64 ones, installed in a
# scratch folder so npm never touches the release's own tree. sharp's own JS dependencies (semver, detect-libc) go in
# sharp/node_modules: the standalone trace leaves semver out, and without it sharp never loaded (Nov 13-16).
# The last line loads sharp from the release the way the server does, so a broken swap fails the deploy here.
ssh vps "set -e; REL=/opt/tikrr-web/releases/$SHA; T=\$(mktemp -d); cd \$T && npm init -y >/dev/null && npm install --no-audit --no-fund --os=linux --cpu=x64 --libc=glibc sharp@$SHARP >/dev/null; rm -rf \$REL/node_modules/sharp \$REL/node_modules/@img; cp -R \$T/node_modules/sharp \$T/node_modules/@img \$REL/node_modules/; mkdir -p \$REL/node_modules/sharp/node_modules; for dep in semver detect-libc; do cp -R \$T/node_modules/\$dep \$REL/node_modules/sharp/node_modules/; done; rm -rf \$T; cd \$REL && /usr/local/bin/node -e \"require('sharp'); console.log('sharp loads')\""
# Swap in the new release one instance at a time, so Varnish always has one ready backend (no downtime). Keeps the
# two newest builds plus the one this deploy replaced (after a manual rollback that is the good one, not the newest):
# each is ~0.9 GB of a system disk that sat at 12% free on Nov 16 and 4.1 GB free on Dec 5. Anything older: rebuild it
# with ALLOW_STALE=1.
# Before each restart Varnish stops sending that instance new requests (backend.set_health sick) and the script waits
# up to 30 s for the ones in flight, so a restart doesn't cut a page off (Dec 6 18:39: /stock/CPT got a 503 that way).
# Varnish is checked before the release switch, an instance that never answers stops the deploy (the other one keeps
# the old build), and the trap hands both back to Varnish (auto) however the script ends.
ssh vps "set -e; sudo varnishadm ping >/dev/null; trap 'sudo varnishadm backend.set_health \"*.web1\" auto >/dev/null; sudo varnishadm backend.set_health \"*.web2\" auto >/dev/null' EXIT; PREV=\$(readlink -f /opt/tikrr-web/current || true); ln -sfn /opt/tikrr-web/releases/$SHA /opt/tikrr-web/current; for port in 3000 3001; do B=web1; [ \$port = 3001 ] && B=web2; sudo varnishadm backend.set_health \"*.\$B\" sick >/dev/null; for i in \$(seq 1 30); do N=\$(sudo varnishstat -1 -f \"VBE.*.\$B.conn\" | awk '{n+=\$2} END {print NR ? n : -1}'); [ \"\$N\" = 0 ] && break; [ \"\$N\" = -1 ] && { echo \"varnishstat shows no \$B: restarting without waiting\" >&2; break; }; sleep 1; done; [ \"\$N\" -gt 0 ] && echo \"\$B: \$N requests still in flight after 30 s\" >&2; sudo systemctl restart tikrr-web@\$port; OK=0; for i in \$(seq 1 60); do curl -sf -o /dev/null --max-time 2 http://localhost:\$port/robots.txt && { OK=1; break; }; sleep 1; done; [ \$OK = 1 ] || { echo \"tikrr-web@\$port not ready after 60 s: deploy stopped\" >&2; exit 1; }; sudo varnishadm backend.set_health \"*.\$B\" auto >/dev/null; done; ls -1dt /opt/tikrr-web/releases/* | tail -n +3 | grep -vxF -e /opt/tikrr-web/releases/$SHA -e \"\$PREV\" | xargs -r rm -rf"
# The cached pages and API answers came from the old build (its HTML names the old build's script files): drop
# everything but the content-hashed build files, which both builds can still serve.
ssh vps "curl -s -o /dev/null -w 'varnish ban %{http_code}\n' -X BAN -H 'X-Ban-Url: ^/(?!_next/static/)' http://127.0.0.1:6081/"
# Warm the busiest pages on both instances, so nobody waits on a cold render after a deploy, then once through
# Varnish (signed out, no cookie), so the first visitors get cached copies.
ssh vps 'PAGES="/ /briefing /explore /signals /news /calendar /sectors /screener /markets /pricing /stock/AAPL /stock/NVDA /stock/AMD /stock/TSLA /stock/MSFT /sitemap.xml"; for port in 3000 3001; do for p in $PAGES; do curl -s -o /dev/null --max-time 90 -H "Host: www.stocksbrew.online" -H "X-Forwarded-Proto: https" http://localhost:$port$p; done; done; for p in $PAGES; do curl -s -o /dev/null --max-time 90 -H "Host: www.stocksbrew.online" -H "X-Forwarded-Proto: https" http://127.0.0.1:6081$p; done'

echo "deployed $SHA"
