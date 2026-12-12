import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { FAST_TRANSFORM, RUNTIMES, SLOW, bufferInOnePass } from "./patch-next-stream.mjs";

// Next 13.5.11's code, verbatim from app-page.runtime.prod.js (U there, H in the experimental runtimes; D is setImmediate).
const SLOW_SOURCE =
  "let D=setImmediate;function U(){let e=new Uint8Array,t=null,r=r=>{t||(t=new Promise(n=>{D(()=>{r.enqueue(e),e=new Uint8Array,t=null,n()})}))};return new TransformStream({transform(t,n){let o=new Uint8Array(e.length+t.byteLength);o.set(e),o.set(t,e.length),e=o,r(n)},flush(){if(t)return t}})}";

/** Runs a source's U() stream over chunks written in bursts (each burst in one tick) and returns what came out. */
async function run(source, bursts) {
  const make = new Function(`${source};return U;`)();
  const stream = make();
  const writer = stream.writable.getWriter();
  const out = [];
  const reading = (async () => {
    const reader = stream.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      out.push(value);
    }
  })();
  const bytes = (text) => {
    // A view into a bigger buffer, as React's chunks can be, not a buffer of its own.
    const whole = new TextEncoder().encode(`xx${text}`);
    return whole.subarray(2);
  };
  for (const [i, burst] of bursts.entries()) {
    const writes = burst.map((text) => writer.write(bytes(text)));
    // The last burst closes while its flush is still pending, so the stream's flush() has to wait for it.
    if (i === bursts.length - 1) writes.push(writer.close());
    await Promise.all(writes);
    if (i < bursts.length - 1) await new Promise((resolve) => setImmediate(resolve));
  }
  await reading;
  return out.map((bytes) => new TextDecoder().decode(bytes));
}

describe("patch-next-stream", () => {
  it("buffers in a list and joins once", () => {
    const fixed = bufferInOnePass(SLOW_SOURCE);
    expect(fixed).toContain(FAST_TRANSFORM);
    expect(fixed.match(SLOW)).toBeNull();
    expect(fixed).toContain("function U(){");
    expect(fixed).toContain("D(()=>{");
  });

  it("is idempotent", () => expect(bufferInOnePass(bufferInOnePass(SLOW_SOURCE))).toBe(bufferInOnePass(SLOW_SOURCE)));

  it("refuses code it does not recognise", () => expect(() => bufferInOnePass("function U(){return 1}")).toThrow(/known form/));

  it("refuses an alias that would clash with its own names", () =>
    expect(() => bufferInOnePass(SLOW_SOURCE.replaceAll("D(", "$len(").replace("let D=", "let $len="))).toThrow(/clash/));

  it("sends the same bytes, flushed at the same points, as Next's own code", async () => {
    const bursts = [["<html>", "<body>", "é".repeat(3000)], ["<p>late</p>", ""], [], ["a", "b".repeat(9000), "c"]];
    const before = await run(SLOW_SOURCE, bursts);
    const after = await run(bufferInOnePass(SLOW_SOURCE), bursts);
    expect(after).toEqual(before);
    expect(after.join("")).toBe(bursts.flat().join(""));
    expect(after.length).toBe(3);
  });

  it("recognises the installed Next runtimes (fails after a Next upgrade changes them)", () => {
    const present = RUNTIMES.filter((file) => fs.existsSync(file));
    expect(present.length).toBeGreaterThan(0);
    for (const file of present) expect(() => bufferInOnePass(fs.readFileSync(file, "utf8"), file)).not.toThrow();
  });
});
