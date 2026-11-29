// Report and Block buttons for any community post, reply or comment.
import React, { useState } from "react";
import { confirmAndBlock, useBlocks, unblockUser } from "./blocks.js";

const linkStyle = (color) => ({ background: "none", border: "none", padding: 0, cursor: "pointer", color, fontSize: 12, fontFamily: "inherit" });

// Just the Block link, for places that already have their own Report button.
export function BlockButton({ sb, authUser, userId, username, color = "#8B7355", style, onBlocked }) {
  const [busy, setBusy] = useState(false);
  if (!authUser || !userId || userId === authUser.id) return null;
  return (
    <button disabled={busy} style={{ ...linkStyle(color), ...style }} title={`Block ${username || "this reader"}`}
      onClick={async () => { setBusy(true); const done = await confirmAndBlock(sb, userId, username, authUser.id); setBusy(false); if (done && onBlocked) onBlocked(); }}>
      🚫 Block
    </button>
  );
}

// Report + Block together, for places that had neither.
// contentType must match a type the admin Moderation dashboard knows (see AdminDashboard).
export function ModActions({ sb, authUser, myUsername, item, contentType, context, color = "#8B7355", style }) {
  const [reported, setReported] = useState(false);
  if (!authUser || !item || item.user_id === authUser.id) return null;
  const report = async () => {
    if (reported) return;
    const ok = window.confirm("Report this to the StoryKeeper team for review?");
    if (!ok) return;
    const { error } = await sb.from("reported_content").insert({
      content_id: item.id, content_type: contentType, content_text: item.content ?? item.body ?? item.title ?? "",
      content_username: item.username, reported_by: authUser.id, reporter_username: myUsername || null,
      context: context || null, status: "pending",
    });
    if (!error) setReported(true); else window.alert("Couldn't send the report. Please try again.");
  };
  return (
    <span style={{ display: "inline-flex", gap: 12, alignItems: "center", ...style }}>
      <button onClick={report} style={linkStyle(reported ? "#6B8C5E" : color)} disabled={reported}>{reported ? "✓ Reported" : "⚑ Report"}</button>
      <BlockButton sb={sb} authUser={authUser} userId={item.user_id} username={item.username} color={color} />
    </span>
  );
}

// Settings → "Blocked readers": everyone the reader has blocked, with Unblock.
export function BlockedReadersList({ sb, th }) {
  const { blockedList } = useBlocks();
  const [busyId, setBusyId] = useState(null);
  const font = '"Palatino Linotype", Palatino, serif';
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: th.textSoft, textTransform: "uppercase", letterSpacing: 1, marginBottom: 10 }}>Blocked readers</div>
      {blockedList.length === 0 ? (
        <div style={{ fontSize: 13, color: th.textMid, lineHeight: 1.5 }}>
          You haven't blocked anyone. If someone bothers you in the community, tap 🚫 Block on any of their posts and you won't see them anymore.
        </div>
      ) : blockedList.map(b => (
        <div key={b.blocked_id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: `1px solid ${th.border}` }}>
          <span style={{ flex: 1, fontSize: 14, color: th.text, fontFamily: font }}>@{b.blocked_username || "reader"}</span>
          <button disabled={busyId === b.blocked_id}
            onClick={async () => { setBusyId(b.blocked_id); const ok = await unblockUser(sb, b.blocked_id); setBusyId(null); if (!ok) window.alert("Couldn't unblock right now. Please try again."); }}
            style={{ padding: "6px 14px", borderRadius: 16, border: `1px solid ${th.border}`, background: th.bgMuted, color: th.text, fontSize: 13, fontFamily: font, cursor: "pointer" }}>
            {busyId === b.blocked_id ? "…" : "Unblock"}
          </button>
        </div>
      ))}
    </div>
  );
}
