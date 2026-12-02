import { NextRequest } from "next/server";
import sharp from "sharp";

const stored: Record<string, Record<string, unknown>> = {};

vi.mock("@/lib/firebase-admin", () => ({
  adminFirestore: {
    collection: () => ({
      doc: (key: string) => ({ get: async () => ({ exists: key in stored, data: () => stored[key] }) }),
    }),
  },
}));

describe("/api/logo-proxy", () => {
  it("serves the app's own stored tile as a PNG before any third-party logo (Finnhub's GOOGL reads as Adobe)", async () => {
    const webp = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#4285f4" } }).webp().toBuffer();
    stored.GOOGL = { status: "ok", mime: "image/webp", data_b64: webp.toString("base64") };
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { GET } = await import("@/app/api/logo-proxy/route");
    const res = await GET(new NextRequest("http://localhost/api/logo-proxy?ticker=GOOGL&fallback=1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    const body = Buffer.from(await res.arrayBuffer());
    expect(body.subarray(1, 4).toString()).toBe("PNG");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("falls back to the lettered PNG when there is no stored tile and every source fails", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    const { GET } = await import("@/app/api/logo-proxy/route");
    const res = await GET(new NextRequest("http://localhost/api/logo-proxy?ticker=ZZZQ&fallback=1"));
    expect(res.headers.get("content-type")).toBe("image/png");
    fetchSpy.mockRestore();
  });

  it("answers an old email's Finnhub URL that 404s with the lettered PNG, not a 502", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 404, headers: { "content-type": "application/json" } }));
    const { GET } = await import("@/app/api/logo-proxy/route");
    const url = encodeURIComponent("https://static2.finnhub.io/file/publicdatany/finnhubimage/stock_logo/SOXL.png");
    const res = await GET(new NextRequest(`http://localhost/api/logo-proxy?url=${url}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toContain("max-age=3600");
    fetchSpy.mockRestore();
  });

  it("serves our stored tile for an old email's Finnhub URL without asking Finnhub (BRK-B is BRK.B)", async () => {
    const webp = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#123456" } }).webp().toBuffer();
    stored["BRK.B"] = { status: "ok", mime: "image/webp", data_b64: webp.toString("base64") };
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { GET } = await import("@/app/api/logo-proxy/route");
    const url = encodeURIComponent("https://static2.finnhub.io/file/publicdatany/finnhubimage/stock_logo/BRK-B.png");
    const res = await GET(new NextRequest(`http://localhost/api/logo-proxy?url=${url}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("max-age=86400");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("answers any other missing single URL with a 404", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("nope", { status: 404 }));
    const { GET } = await import("@/app/api/logo-proxy/route");
    const url = encodeURIComponent("https://logo.clearbit.com/example.com");
    const res = await GET(new NextRequest(`http://localhost/api/logo-proxy?url=${url}`));
    expect(res.status).toBe(404);
    fetchSpy.mockRestore();
  });
});
