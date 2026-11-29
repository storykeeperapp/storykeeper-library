// Daily job (Vercel Cron, see vercel.json): emails each reader once, 5 days before
// their 30-day full access ends. Full access starts on first signed-in launch and is
// stored in user_metadata.full_access_start (see App.jsx, FULL_ACCESS_DAYS).
//
// Safety:
// - Needs CRON_SECRET (Vercel sends it as "Authorization: Bearer <secret>" on cron runs).
// - ?dry_run=1 lists who WOULD get the email (count + days left only) and sends nothing.
// - Each reader gets it at most once: user_metadata.trial_reminder_sent is set after sending.
// - Skips paying subscribers, unconfirmed emails, and anyone whose full access already ended.
import { createClient } from "@supabase/supabase-js";

const DAY = 24 * 60 * 60 * 1000;
const FULL_ACCESS_DAYS = 30;
const REMIND_DAYS_BEFORE_END = 5;
const FROM = "StoryKeeper <hello@thestorykeeper.co>";

export function endDateText(endMs) {
  return new Date(endMs).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });
}

export function reminderHtml(endText) {
  const row = (name, price, yearly, what) => `
          <tr style="border-bottom:1px solid #E8D8BF">
            <td style="padding:10px 0;vertical-align:top"><strong>${name}</strong><br><span style="color:#6B4E32;font-size:13px">${what}</span></td>
            <td style="padding:10px 0 10px 12px;text-align:right;vertical-align:top;white-space:nowrap">${price}/mo<br><span style="color:#6B4E32;font-size:13px">or ${yearly}/yr</span></td>
          </tr>`;
  return `<div style="background:#FDF6EC;padding:24px 0;font-family:Georgia,serif;color:#3A2A1A">
  <div style="max-width:520px;margin:0 auto;padding:32px 28px;background:#FFFBF4;border-radius:12px;border:1px solid #E8D8BF">
    <h1 style="font-family:'Palatino Linotype',Palatino,serif;font-size:24px;margin:0 0 16px">Your full access ends ${endText}</h1>
    <p style="font-size:16px;line-height:1.6;margin:0 0 16px">Hi there,</p>
    <p style="font-size:16px;line-height:1.6;margin:0 0 16px">Your 30 days of full StoryKeeper access end on <strong>${endText}</strong>. Here's what happens then, so nothing catches you by surprise.</p>
    <p style="font-size:16px;line-height:1.6;margin:0 0 8px"><strong>If you pick a plan,</strong> everything stays just as it is.</p>
    <p style="font-size:16px;line-height:1.6;margin:0 0 20px"><strong>If you don't,</strong> your account moves to the free plan, The Reluctant Reader. It holds 25 books, and you choose which 25 stay on your shelves. <strong>Your other books are never deleted.</strong> They're saved and locked, and they come back the moment you upgrade.</p>
    <table style="width:100%;border-collapse:collapse;font-size:15px;line-height:1.4;margin:0 0 20px">${
      row("The Storyteller", "$4.99", "$49.99", "Up to 250 books, sync across your devices") +
      row("The Librarian", "$9.99", "$99.99", "Up to 500 books, every platform import") +
      row("The StoryKeeper", "$14.99", "$149.99", "Unlimited books, plus book clubs")
    }
    </table>
    <p style="font-size:16px;line-height:1.6;margin:0 0 24px"><strong>To choose a plan:</strong> open StoryKeeper, tap the menu, then <strong>Subscription</strong>.</p>
    <p style="font-size:16px;line-height:1.6;margin:0 0 4px">Happy reading,</p>
    <p style="font-size:16px;line-height:1.6;margin:0 0 24px">Michelle, StoryKeeper</p>
    <p style="font-size:12px;line-height:1.5;color:#8A7158;margin:0;border-top:1px solid #E8D8BF;padding-top:16px">You're getting this one-time notice because your StoryKeeper full access is ending. Questions? Just reply to this email.</p>
  </div>
</div>`;
}

export function reminderText(endText) {
  return `Your 30 days of full StoryKeeper access end on ${endText}.

If you pick a plan, everything stays just as it is.

If you don't, your account moves to the free plan, The Reluctant Reader. It holds 25 books, and you choose which 25 stay on your shelves. Your other books are never deleted. They're saved and locked, and they come back the moment you upgrade.

The Storyteller: $4.99/mo or $49.99/yr. Up to 250 books, sync across your devices.
The Librarian: $9.99/mo or $99.99/yr. Up to 500 books, every platform import.
The StoryKeeper: $14.99/mo or $149.99/yr. Unlimited books, plus book clubs.

To choose a plan: open StoryKeeper, tap the menu, then Subscription.

Happy reading,
Michelle, StoryKeeper

You're getting this one-time notice because your StoryKeeper full access is ending. Questions? Just reply to this email.`;
}

// Who is due: full access started, 25+ days in, not ended, not reminded yet.
export function isDue(user, nowMs) {
  const meta = user.user_metadata || {};
  if (!user.email || !user.email_confirmed_at) return false;
  if (meta.trial_reminder_sent) return false;
  const start = Date.parse(meta.full_access_start || "");
  if (!start) return false;
  const end = start + FULL_ACCESS_DAYS * DAY;
  return nowMs >= end - REMIND_DAYS_BEFORE_END * DAY && nowMs < end;
}

async function listAllUsers(admin) {
  const users = [];
  for (let page = 1; page < 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return users;
}

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const dryRun = req.query?.dry_run === "1";

  const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const now = Date.now();
    const due = (await listAllUsers(admin)).filter(u => isDue(u, now));

    // Paying readers don't need the notice.
    let paid = new Set();
    if (due.length) {
      const { data, error } = await admin.from("user_subscriptions").select("user_id, status")
        .in("user_id", due.map(u => u.id));
      if (error) throw error;
      paid = new Set((data || []).filter(s => s.status === "active").map(s => s.user_id));
    }
    const toSend = due.filter(u => !paid.has(u.id));

    if (dryRun) {
      return res.status(200).json({
        dry_run: true,
        would_send: toSend.length,
        days_left: toSend.map(u => Math.ceil((Date.parse(u.user_metadata.full_access_start) + FULL_ACCESS_DAYS * DAY - now) / DAY)),
      });
    }

    let sent = 0;
    const failures = [];
    for (const u of toSend) {
      const endText = endDateText(Date.parse(u.user_metadata.full_access_start) + FULL_ACCESS_DAYS * DAY);
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
        body: JSON.stringify({
          from: FROM,
          to: u.email,
          subject: `Your StoryKeeper full access ends ${endText}`,
          html: reminderHtml(endText),
          text: reminderText(endText),
        }),
      });
      if (!r.ok) { failures.push({ status: r.status, body: (await r.text()).slice(0, 200) }); continue; }
      // Mark as sent so tomorrow's run skips them. updateUserById merges user_metadata.
      const { error } = await admin.auth.admin.updateUserById(u.id, {
        user_metadata: { trial_reminder_sent: new Date().toISOString() },
      });
      if (error) failures.push({ status: "mark_failed", body: error.message });
      sent++;
    }
    if (failures.length) console.error("trial-reminder failures:", failures);
    return res.status(200).json({ due: toSend.length, sent, failed: failures.length });
  } catch (e) {
    console.error("trial-reminder error:", e);
    return res.status(500).json({ error: e.message });
  }
}
