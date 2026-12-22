-- Blocks stay secret from the blocked person (December 22, 2026 advisor check).

-- 1. is_blocked() is only for our own policies and functions. In a schema the API does not expose, nobody can
--    call it to ask "did this person block me?". Policies follow the move by themselves; functions that call
--    it by name need the schema on their search path.
create schema private;
revoke all on schema private from public;
alter function public.is_blocked(uuid, uuid) set schema private;
alter function public.can_view_room(uuid) set search_path = public, private;
alter function public.find_profile(text) set search_path = public, private;

-- 2. A friend request to someone who blocked you fails exactly like one to an account that does not exist,
--    which is also how find_profile() answers.
create or replace function public.check_friendship() returns trigger language plpgsql security definer set search_path = public, private as $$
begin
  if tg_op = 'INSERT' then
    if new.requested_by <> auth.uid() or is_blocked(new.user_low, new.user_high)
       or (select count(*) from profiles where id in (new.user_low, new.user_high)) < 2 then raise exception 'cannot send this request'; end if;
    new.state := 'pending';
  elsif new.state = 'accepted' and old.state = 'pending' and auth.uid() = old.requested_by then
    raise exception 'the other person must accept';
  end if;
  return new;
end $$;
