// Next 13.5's app renderer passes React's HTML through createBufferedTransformStream, which grows one Uint8Array by
// copying all of it again for every ~2 KB chunk React writes, until the next setImmediate flushes it. A page React
// renders in one go is buffered whole, so the copying grows with the square of the page size: the screener's
// "Show all" (971 rows, 3.9 MB) spent ~4 s of its 5 s render in that loop (CPU profile, Dec 12), and 25-32 s when
// the box was busy. Next 14.1 rewrote it to keep the chunks in a list and join them once per flush; this puts the
// same fix into Next's compiled app-page runtimes. deploy-web.sh runs it before `next build` (npm ci runs with
// --ignore-scripts) and checks the standalone output after. Idempotent; it fails loudly if a runtime holds the code in
// neither known form (after a Next upgrade: check whether the copy loop is still there, then drop this).
//   node scripts/patch-next-stream.mjs [root]            patch root/node_modules (default: .)
//   node scripts/patch-next-stream.mjs --check [root]    exit 1 unless every app-page runtime under root is patched
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = "node_modules/next/dist/compiled/next-server";
export const RUNTIMES = [
  "app-page.runtime.prod.js",
  "app-page-experimental.runtime.prod.js",
  "app-page-turbo.runtime.prod.js",
  "app-page-turbo-experimental.runtime.prod.js",
].map((name) => `${DIR}/${name}`);

// The minified function, as Next 13.5.11 ships it in every app-page runtime. Only its own name differs between files
// (U or H, captured as $1); the setImmediate alias ($2) is D in all four, captured in case a rebuild renames it.
export const SLOW =
  /function ([\w$]+)\(\)\{let e=new Uint8Array,t=null,r=r=>\{t\|\|\(t=new Promise\(n=>\{([\w$]+)\(\(\)=>\{r\.enqueue\(e\),e=new Uint8Array,t=null,n\(\)\}\)\}\)\)\};return new TransformStream\(\{transform\(t,n\)\{let o=new Uint8Array\(e\.length\+t\.byteLength\);o\.set\(e\),o\.set\(t,e\.length\),e=o,r\(n\)\},flush\(\)\{if\(t\)return t\}\}\)\}/g;
// e: the chunks since the last flush, $len: their total length. The flush joins them once, in order. The new names
// start with $ so they cannot collide with the minifier's one-letter names (the alias is called from inside).
export const FAST_TRANSFORM = "transform(t,n){e.push(t),$len+=t.byteLength,r(n)}";
const fast = (name, defer) =>
  `function ${name}(){let e=[],$len=0,t=null,r=r=>{t||(t=new Promise(n=>{${defer}(()=>{let $all=new Uint8Array($len),$at=0;for(let $c of e)$all.set($c,$at),$at+=$c.byteLength;r.enqueue($all),e=[],$len=0,t=null,n()})}))};return new TransformStream({${FAST_TRANSFORM},flush(){if(t)return t}})}`;

export function bufferInOnePass(source, file = "runtime") {
  const slow = source.match(SLOW) ?? [];
  if (slow.length === 0) {
    if (source.includes(FAST_TRANSFORM)) return source;
    throw new Error(`${file}: createBufferedTransformStream not in a known form; check the copy loop by hand`);
  }
  if (slow.length !== 1 || source.includes(FAST_TRANSFORM)) throw new Error(`${file}: expected one buffered stream, found ${slow.length}`);
  return source.replace(SLOW, (_, name, defer) => {
    if (["$len", "$all", "$at", "$c"].includes(defer)) throw new Error(`${file}: setImmediate alias ${defer} would clash with the patch's names`);
    return fast(name, defer);
  });
}

// realpath: run through a symlinked path, a plain resolve would not match and the script would exit 0 doing nothing.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const check = process.argv[2] === "--check";
  const root = process.argv[check ? 3 : 2] ?? ".";
  const files = RUNTIMES.map((rel) => path.join(root, rel)).filter((file) => fs.existsSync(file));
  // app-page.runtime.prod.js is the one production loads, so it must be there.
  if (!files.includes(path.join(root, RUNTIMES[0]))) {
    console.error(`${root}: no ${RUNTIMES[0]}`);
    process.exit(1);
  }
  let bad = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    if (check) {
      if (source.match(SLOW) || !source.includes(FAST_TRANSFORM)) {
        console.error(`${file}: HTML is still buffered by copying (big pages render in quadratic time)`);
        bad += 1;
      } else console.log(`ok: ${file} buffers HTML in one pass`);
    } else {
      const fixed = bufferInOnePass(source, file);
      if (fixed !== source) {
        fs.writeFileSync(file, fixed);
        console.log(`patched ${file}`);
      }
    }
  }
  if (bad) process.exit(1);
}
