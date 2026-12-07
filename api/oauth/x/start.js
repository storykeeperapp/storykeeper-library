import { randomBytes } from "crypto";
import { sign, verify, platformOf, backTo } from "../_sign.js";

// GET ?ticket=<from /api/oauth/ticket>&native=ios|android
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "OPTIONS") return res.status(200).end();

  const platform = platformOf(req.query.native);
  const ticket = verify(req.query.ticket);
  if (!ticket) return res.redirect(backTo(platform, "x_error=signin"));
  const user_id = ticket[0];

  const clientId = process.env.X_CLIENT_ID;
  const redirectUri = "https://www.thestorykeeper.co/api/oauth/x/callback";

  const csrf = randomBytes(8).toString("hex");
  const codeVerifier = randomBytes(32).toString("base64url");

  // Everything travels in signed state (not cookies, which don't survive app-switches on iOS)
  const state = sign([csrf, user_id, codeVerifier, platform, String(Date.now() + 15 * 60 * 1000)]);

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "users.read tweet.read offline.access",
    state,
    code_challenge: codeVerifier,
    code_challenge_method: "plain",
  });

  res.redirect(`https://x.com/i/oauth2/authorize?${params.toString()}`);
}
