// Reader blocking. The signed-in reader's block list lives in the Supabase
// `blocked_users` table (see supabase-blocked-users-migration.sql) and is cached here
// so every community screen can hide blocked readers' posts without its own query.
import { useEffect, useState } from "react";

let blockedIds = new Set();
let blockedList = []; // [{ blocked_id, blocked_username, created_at }]
const EVENT = "sk-blocks-changed";
const emit = () => { try { window.dispatchEvent(new CustomEvent(EVENT)); } catch {} };

// Called once a reader is signed in (and with null on sign-out).
export async function loadBlocks(sb, user) {
  if (!sb || !user) { blockedIds = new Set(); blockedList = []; emit(); return; }
  try {
    const { data, error } = await sb.from("blocked_users")
      .select("blocked_id, blocked_username, created_at").order("created_at", { ascending: false });
    if (error) return; // table missing or offline: keep whatever we had
    blockedList = data || [];
    blockedIds = new Set(blockedList.map(b => b.blocked_id));
    emit();
  } catch {}
}

export async function blockUser(sb, blockedId, username) {
  if (!sb || !blockedId) return false;
  const { error } = await sb.from("blocked_users").insert({ blocked_id: blockedId, blocked_username: username || null });
  if (error && error.code !== "23505") return false; // 23505 = already blocked
  if (!blockedIds.has(blockedId)) {
    blockedIds = new Set([...blockedIds, blockedId]);
    blockedList = [{ blocked_id: blockedId, blocked_username: username || null, created_at: new Date().toISOString() }, ...blockedList];
  }
  emit();
  return true;
}

export async function unblockUser(sb, blockedId) {
  if (!sb || !blockedId) return false;
  const { error } = await sb.from("blocked_users").delete().eq("blocked_id", blockedId);
  if (error) return false;
  blockedIds = new Set([...blockedIds].filter(id => id !== blockedId));
  blockedList = blockedList.filter(b => b.blocked_id !== blockedId);
  emit();
  return true;
}

export const isBlocked = (userId) => !!userId && blockedIds.has(userId);
export const notBlocked = (item) => !isBlocked(item?.user_id);

// Re-renders the calling component whenever the block list changes.
export function useBlocks() {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const on = () => setVersion(v => v + 1);
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return { blockedIds, blockedList, isBlocked, notBlocked };
}

// "Block @name?" confirmation, then block. Returns true when blocked.
export async function confirmAndBlock(sb, userId, username, myId) {
  if (!userId || userId === myId) return false;
  const who = username ? `@${username}` : "this reader";
  const ok = window.confirm(`Block ${who}?\n\nYou won't see their posts or replies anywhere in StoryKeeper. They won't be told. You can unblock them in Settings.`);
  if (!ok) return false;
  const done = await blockUser(sb, userId, username);
  if (!done) window.alert("Couldn't block right now. Please check your connection and try again.");
  return done;
}
