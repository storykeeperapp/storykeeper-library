-- Block readers (community safety). Each reader keeps their own private block list.
-- Blocking only hides the blocked reader's posts and replies for the person who blocked
-- them; the blocked reader is never told and can still post for everyone else.

create table if not exists blocked_users (
  blocker_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  blocked_username text,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table blocked_users enable row level security;

-- Readers can see, add and remove only their own blocks. Nobody can see who blocked them.
create policy "read own blocks"   on blocked_users for select using (blocker_id = auth.uid());
create policy "add own blocks"    on blocked_users for insert with check (blocker_id = auth.uid());
create policy "remove own blocks" on blocked_users for delete using (blocker_id = auth.uid());

-- Signed-out visitors get nothing.
revoke all on blocked_users from anon;
grant select, insert, delete on blocked_users to authenticated;
