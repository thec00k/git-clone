-- Tests that a blocked person cannot tell (migration 20261222000002_silent_blocks.sql).
\set QUIET on
create or replace function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), false);
  perform set_config('role', case when uid is null then 'postgres' else 'authenticated' end, false);
end $$;
create or replace function pg_temp.expect_error(sql text, needle text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if position(lower(needle) in lower(sqlerrm)) = 0 then raise exception 'expected error containing "%", got "%"', needle, sqlerrm; end if;
    return;
  end;
  raise exception 'expected an error containing "%" from: %', needle, sql;
end $$;
create or replace function pg_temp.ok(cond boolean, what text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FAILED: %', what; end if; end $$;
grant execute on all functions in schema pg_temp to authenticated;


-- Ivy blocks Jon. Kit is a friend of Ivy.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000e1'), ('00000000-0000-0000-0000-0000000000e2'), ('00000000-0000-0000-0000-0000000000e3');
\set ivy '\'00000000-0000-0000-0000-0000000000e1\''
\set jon '\'00000000-0000-0000-0000-0000000000e2\''
\set kit '\'00000000-0000-0000-0000-0000000000e3\''
select pg_temp.act_as(:jon); select complete_signup('jon', 'Jon', (current_date - interval '30 years')::date);
select pg_temp.act_as(:kit); select complete_signup('kit', 'Kit', (current_date - interval '30 years')::date);
select pg_temp.act_as(:ivy); select complete_signup('ivy', 'Ivy', (current_date - interval '30 years')::date);
update rooms set visibility = 'open' where owner_id = auth.uid();
select pg_temp.act_as(:jon);
select pg_temp.ok(can_view_room(:ivy) and (select count(*) from find_profile('ivy')) = 1, 'before the block Jon can visit and look Ivy up');
select pg_temp.act_as(:ivy); insert into blocks (blocker, blocked) values (auth.uid(), :jon);

select pg_temp.act_as(:jon);
select pg_temp.expect_error($$select private.is_blocked(auth.uid(), '00000000-0000-0000-0000-0000000000e1')$$, 'permission denied for schema private');
select pg_temp.expect_error($$select public.is_blocked(auth.uid(), '00000000-0000-0000-0000-0000000000e1')$$, 'does not exist');
select pg_temp.ok(not can_view_room(:ivy), 'the block still closes the room');
select pg_temp.ok((select count(*) from find_profile('ivy')) = 0 and (select count(*) from profiles where username = 'ivy') = 0, 'the block still hides the profile');
-- The same error for a blocker and for an account that does not exist.
select pg_temp.expect_error($$insert into friendships (user_low, user_high, requested_by) values ('00000000-0000-0000-0000-0000000000e1', auth.uid(), auth.uid())$$, 'cannot send this request');
select pg_temp.expect_error($$insert into friendships (user_low, user_high, requested_by) values ('00000000-0000-0000-0000-000000000099', auth.uid(), auth.uid())$$, 'cannot send this request');
-- Everyone else is unaffected.
select pg_temp.act_as(:kit); insert into friendships (user_low, user_high, requested_by) values (:ivy, auth.uid(), auth.uid());
select pg_temp.act_as(:ivy); update friendships set state = 'accepted' where user_high = :kit;
select pg_temp.act_as(:kit); select pg_temp.ok(are_friends(auth.uid(), :ivy) and can_view_room(:ivy), 'an ordinary friend request still works');
insert into guestbook_notes (room_owner, author, body) values (:ivy, auth.uid(), 'hello');
select pg_temp.act_as(:ivy); update guestbook_notes set state = 'shown' where author = :kit;
select pg_temp.ok((select count(*) from guestbook_notes where author = :kit) = 1, 'guestbook notes still show');
select pg_temp.act_as(null);
\echo silent block tests passed
