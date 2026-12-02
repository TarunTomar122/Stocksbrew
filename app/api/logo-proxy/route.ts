import { createElement } from "react";
import { ImageResponse } from "next/dist/server/web/spec-extension/image-response";
import { NextRequest, NextResponse } from "next/server";

import { isLogoKey, logoKey } from "@/lib/stock-logo-sources";

export const runtime = "nodejs";

/**
 * Server-side logo proxy for emails and OG images.
 *
 * Single URL:  /api/logo-proxy?url=<encoded>
 * Ticker chain: /api/logo-proxy?ticker=NET&fallback=1&url=<optional-preferred>
 */
const ALLOWED_HOSTS = [
  "static2.finnhub.io",
  "static9.finnhub.io",
  "logo.clearbit.com",
  "www.google.com",
  "financialmodelingprep.com",
  "cdn.brandfetch.io",
  "storage.googleapis.com",
  "s3.amazonaws.com",
  "companiesmarketcap.com",
];

const US_DOMAIN: Record<string, string> = {
  AAPL: "apple.com",
  AMD: "amd.com",
  AMZN: "amazon.com",
  AVGO: "broadcom.com",
  COIN: "coinbase.com",
  CRM: "salesforce.com",
  DE: "deere.com",
  F: "ford.com",
  GOOGL: "abc.xyz",
  GOOG: "abc.xyz",
  INTC: "intel.com",
  MDB: "mongodb.com",
  META: "meta.com",
  MSFT: "microsoft.com",
  NET: "cloudflare.com",
  NFLX: "netflix.com",
  NVDA: "nvidia.com",
  ORCL: "oracle.com",
  QCOM: "qualcomm.com",
  RIVN: "rivian.com",
  TSLA: "tesla.com",
  UBER: "uber.com",
};

function hostAllowed(hostname: string): boolean {
  return ALLOWED_HOSTS.some((h) => hostname === h || hostname.endsWith("." + h));
}

function finnhubUrl(ticker: string): string {
  return `https://static2.finnhub.io/file/publicdatany/finnhubimage/stock_logo/${encodeURIComponent(
    ticker.replace(/\./g, "-").toUpperCase(),
  )}.png`;
}

function fmpUrl(ticker: string): string {
  const base = ticker.replace(/\./g, "-").toUpperCase();
  return `https://financialmodelingprep.com/image-stock/${encodeURIComponent(base)}.png`;
}

function clearbitUrl(domain: string): string {
  return `https://logo.clearbit.com/${domain}`;
}

function fallbackColor(ticker: string): string {
  let hash = 0;
  for (let i = 0; i < ticker.length; i += 1) {
    hash = (hash * 31 + ticker.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  return `hsl(${hue} 62% 28%)`;
}

/**
 * The fallback as a PNG: Gmail and Outlook do not show SVG images, so an email logo for a ticker with no
 * logo would otherwise be blank. Same look as monogramSvg (initials on a colour from the ticker).
 */
function monogramPng(ticker: string, size = 64, maxAge = 86400): Response {
  const symbol = ticker.toUpperCase();
  const initials = symbol.replace(/[^A-Z0-9]/g, "").slice(0, 2) || "?";
  return new ImageResponse(
    createElement(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: fallbackColor(symbol),
          borderRadius: 8,
          color: "#ffffff",
          fontSize: initials.length > 1 ? Math.round(size * 0.34) : Math.round(size * 0.45),
          fontWeight: 700,
        },
      },
      initials,
    ),
    {
      width: size,
      height: size,
      headers: {
        // lowercase so it replaces ImageResponse's own year-long immutable default (a ticker that gets a real logo
        // later must not keep its monogram)
        "cache-control": `public, max-age=${maxAge}, stale-while-revalidate=604800`,
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}

function monogramSvg(ticker: string, size = 64): string {
  const symbol = ticker.toUpperCase();
  const initials = symbol.replace(/[^A-Z0-9]/g, "").slice(0, 2) || "?";
  const fontSize = initials.length > 1 ? Math.round(size * 0.34) : Math.round(size * 0.45);
  const bg = fallbackColor(symbol);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="8" fill="${bg}" />
  <text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" fill="#ffffff"
    font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif" font-weight="700"
    font-size="${fontSize}">${initials}</text>
</svg>`;
}

function logoCandidates(ticker: string, preferredUrl?: string | null): string[] {
  const symbol = ticker.toUpperCase();
  const domain = US_DOMAIN[symbol.replace(/\./g, "_").replace(/-/g, "_")];
  const out: string[] = [];
  if (preferredUrl) {
    try {
      const parsed = new URL(preferredUrl);
      if (parsed.protocol === "https:" && hostAllowed(parsed.hostname)) out.push(preferredUrl);
    } catch {
      // ignore invalid preferred url
    }
  }
  out.push(finnhubUrl(symbol));
  if (domain) out.push(clearbitUrl(domain));
  out.push(fmpUrl(symbol));
  return [...new Set(out)];
}

/**
 * The tile the app itself shows (tm_stock_logos, backend/agentdata/stock_logos.py), as a PNG: emails need one, and the
 * stored tiles are WebP. Tried before the third-party chain, which can be wrong: Finnhub's GOOGL logo is a red "A"
 * that reads as Adobe's, so the daily email showed it for Alphabet (Nov 24). Null when there is no stored tile or the
 * store is slow, and the chain takes over.
 */
async function storedTilePng(ticker: string): Promise<Buffer | null> {
  const key = logoKey(ticker);
  if (!isLogoKey(key)) return null;
  try {
    const { adminFirestore } = await import("@/lib/firebase-admin");
    const read = adminFirestore.collection("tm_stock_logos").doc(key).get();
    const snap = await Promise.race([read, new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))]);
    const doc = snap && snap.exists ? (snap.data() as { status?: string; data_b64?: string } | undefined) : undefined;
    if (doc?.status !== "ok" || !doc.data_b64) return null;
    const sharp = (await import("sharp")).default;
    return await sharp(Buffer.from(doc.data_b64, "base64")).png().toBuffer();
  } catch {
    return null;
  }
}

async function fetchLogoBytes(url: string): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  try {
    let current = url;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const parsed = new URL(current);
      if (parsed.protocol !== "https:" || !hostAllowed(parsed.hostname)) return null;
      const upstream = await fetch(current, {
        headers: { "User-Agent": "stocksbrew-logo-proxy/1.0" },
        signal: AbortSignal.timeout(3000),
        redirect: "manual",
      });
      if ([301, 302, 303, 307, 308].includes(upstream.status)) {
        const location = upstream.headers.get("location");
        if (!location) return null;
        current = new URL(location, current).toString();
        continue;
      }
      if (!upstream.ok) return null;
      const contentType = upstream.headers.get("content-type") ?? "";
      if (!/^(image\/png|image\/jpeg|image\/webp)(;|$)/i.test(contentType)) return null;
      const buffer = await upstream.arrayBuffer();
      // Reject favicons / blank placeholders.
      if (buffer.byteLength < 220) return null;
      return { buffer, contentType: contentType.split(";")[0] };
    }
    return null;
  } catch {
    return null;
  }
}

function imageResponse(buffer: ArrayBuffer, contentType: string) {
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export async function GET(req: NextRequest) {
  const ticker = (req.nextUrl.searchParams.get("ticker") || "").trim().toUpperCase();
  const preferredUrl = req.nextUrl.searchParams.get("url");
  const useFallback = req.nextUrl.searchParams.get("fallback") === "1";

  if (ticker) {
    const stored = preferredUrl ? null : await storedTilePng(ticker);
    if (stored) return imageResponse(new Uint8Array(stored).buffer as ArrayBuffer, "image/png");
    for (const candidate of logoCandidates(ticker, preferredUrl)) {
      const image = await fetchLogoBytes(candidate);
      if (image) {
        return imageResponse(image.buffer, image.contentType);
      }
    }
    if (useFallback) {
      // emails ask for the PNG; a page can still ask for the lighter SVG with format=svg
      if (req.nextUrl.searchParams.get("format") !== "svg") return monogramPng(ticker);
      const svg = monogramSvg(ticker);
      return new NextResponse(svg, {
        headers: {
          "Content-Type": "image/svg+xml",
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }
    return new NextResponse("Logo not found", { status: 404 });
  }

  const url = req.nextUrl.searchParams.get("url");
  if (!url) {
    return new NextResponse("Missing url or ticker param", { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return new NextResponse("Invalid url", { status: 400 });
  }

  if (parsed.protocol !== "https:" || !hostAllowed(parsed.hostname)) {
    return new NextResponse("Host not allowed", { status: 403 });
  }

  // Emails sent before the ticker form linked Finnhub's file straight, and Brevo fetches it again each time one is
  // opened. Our own tile comes first, as for the ticker form; Finnhub has none for some tickers (SOXL, CEG: 404), which
  // came back as a 502 (Dec 1, the ops-health "Server errors" warn), so those get the lettered PNG, kept only an hour
  // in case Finnhub was just slow. Any other URL that fails is a plain 404.
  const finnhubTicker = tickerFromFinnhubUrl(parsed);
  const stored = finnhubTicker ? await storedTilePng(finnhubTicker) : null;
  if (stored) return imageResponse(new Uint8Array(stored).buffer as ArrayBuffer, "image/png");
  const image = await fetchLogoBytes(url);
  if (image) return imageResponse(image.buffer, image.contentType);
  if (finnhubTicker) return monogramPng(finnhubTicker, 64, 3600);
  return new NextResponse("Logo not found", { status: 404 });
}

/** The ticker in a Finnhub logo URL (`.../stock_logo/BRK-B.png` gives BRK-B), or null for any other URL. */
function tickerFromFinnhubUrl(url: URL): string | null {
  if (!/(^|\.)finnhub\.io$/.test(url.hostname)) return null;
  const match = /\/stock_logo\/([A-Za-z0-9-]{1,12})\.png$/.exec(url.pathname);
  return match ? match[1].toUpperCase() : null;
}
