import { randomBytes } from "crypto";
import { sign, verify, platformOf, backTo } from "../_sign.js";

// GET ?ticket=<from /api/oauth/ticket>&native=ios|android
export default function handler(req, res) {
  const clientKey = process.env.TIKTOK_CLIENT_ID;
  const redirectUri = "https://www.thestorykeeper.co/api/oauth/tiktok/callback/";
  const platform = platformOf(req.query.native);

  if (!clientKey) {
    return res.status(500).send("TikTok client key not configured.");
  }

  const ticket = verify(req.query.ticket);
  if (!ticket) return res.redirect(backTo(platform, "tiktok_error=signin"));
  const user_id = ticket[0];

  const state = sign([randomBytes(16).toString("hex"), user_id, platform, String(Date.now() + 15 * 60 * 1000)]);

  const params = new URLSearchParams({
    client_key: clientKey,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "user.info.basic",
    state,
  });

  res.redirect(`https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`);
}
