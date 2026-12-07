// POST with "Authorization: Bearer <Supabase access token>" → { ticket }
// The ticket lets /api/oauth/{x,tiktok}/start know which signed-in reader is connecting.
// It expires after 10 minutes.
import { createClient } from "@supabase/supabase-js";
import { sign } from "./_sign.js";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Not signed in" });
  const supabaseUrl = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !key) return res.status(500).json({ error: "Server not configured" });

  const { data: { user } = {}, error } = await createClient(supabaseUrl, key).auth.getUser(auth.slice(7));
  if (error || !user) return res.status(401).json({ error: "Not signed in" });

  return res.status(200).json({ ticket: sign([user.id, String(Date.now() + 10 * 60 * 1000)]) });
}
