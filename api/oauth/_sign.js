// Shared by the X/TikTok connect routes (the leading "_" keeps Vercel from serving this file).
//
// Connecting X or TikTok starts with a plain page visit, which can't carry the reader's
// sign-in, so the app first asks /api/oauth/ticket (with its sign-in) for a short-lived
// signed ticket naming the reader. The start route only accepts a valid ticket, and the
// state it hands to X/TikTok is signed too, so the callback can trust which reader to update.
import { createHmac, timingSafeEqual } from "crypto";

function secret() {
  const s = process.env.OAUTH_STATE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("No signing secret configured");
  return s;
}

function mac(text) {
  return createHmac("sha256", secret()).update(text).digest("base64url");
}

function macMatches(text, sig) {
  const want = Buffer.from(mac(text));
  const got = Buffer.from(String(sig || ""));
  return want.length === got.length && timingSafeEqual(want, got);
}

// "<payload>.<sig>"; payload fields joined with "__"
export function sign(fields) {
  const payload = fields.join("__");
  return `${payload}.${mac(payload)}`;
}

// Returns the fields if the signature is good and the last field (an expiry, ms) hasn't passed.
export function verify(token) {
  const str = String(token || "");
  const dot = str.lastIndexOf(".");
  if (dot < 0) return null;
  const payload = str.slice(0, dot);
  if (!macMatches(payload, str.slice(dot + 1))) return null;
  const fields = payload.split("__");
  if (!(Number(fields[fields.length - 1]) > Date.now())) return null;
  return fields;
}

export function platformOf(value) {
  return ["ios", "android"].includes(value) ? value : "web";
}

// Where to send the reader when connecting finishes: back into the phone app
// (same return routes as Google/Apple sign-in), or to the website.
export function backTo(platform, hash) {
  if (platform === "ios") return `co.thestorykeeper.app://social-callback#${hash}`;
  if (platform === "android") return `https://www.thestorykeeper.co/app?social=1#${hash}`;
  return `https://www.thestorykeeper.co/app#${hash}`;
}
