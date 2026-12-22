-- The people you blocked, so you can unblock them. The profiles policy hides a blocked person from you too, so
-- their name has to come from here. It lists only blocks the caller made; being blocked still shows nowhere.
-- Unblocking is an ordinary delete on public.blocks (policy blocks_own). It does not bring a friendship back.
create function public.my_blocks() returns table (id uuid, username citext, display_name text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.display_name from blocks b join profiles p on p.id = b.blocked
  where b.blocker = auth.uid() order by b.created_at desc
$$;
revoke all on function public.my_blocks() from public, anon;
grant execute on function public.my_blocks() to authenticated;
