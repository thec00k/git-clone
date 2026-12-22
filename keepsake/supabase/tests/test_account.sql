-- Tests the blocked list and what deleting an account removes (migration 20261222000003_blocked_list.sql).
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


-- Lea blocks Max. Ned is a bystander and Lea's friend.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000f1'), ('00000000-0000-0000-0000-0000000000f2'), ('00000000-0000-0000-0000-0000000000f3');
\set lea '\'00000000-0000-0000-0000-0000000000f1\''
\set max '\'00000000-0000-0000-0000-0000000000f2\''
\set ned '\'00000000-0000-0000-0000-0000000000f3\''
select pg_temp.act_as(:max); select complete_signup('max', 'Max', (current_date - interval '30 years')::date);
select pg_temp.act_as(:ned); select complete_signup('ned', 'Ned', (current_date - interval '30 years')::date);
select pg_temp.act_as(:lea); select complete_signup('lea', 'Lea', (current_date - interval '30 years')::date);
insert into blocks (blocker, blocked) values (auth.uid(), :max);
select pg_temp.ok((select count(*) from profiles where username = 'max') = 0, 'the profile itself stays hidden from the blocker');
select pg_temp.ok((select array_agg(username::text) from my_blocks()) = array['max'], 'the blocker can see who they blocked');
select pg_temp.act_as(:max); select pg_temp.ok((select count(*) from my_blocks()) = 0, 'the blocked person learns nothing');
delete from blocks where blocker = :lea;
select pg_temp.act_as(:ned); select pg_temp.ok((select count(*) from my_blocks()) = 0, 'nor does anyone else');
select pg_temp.act_as(:lea);
select pg_temp.ok((select count(*) from my_blocks()) = 1, 'only the blocker can lift the block');
delete from blocks where blocker = auth.uid() and blocked = :max;
select pg_temp.ok((select count(*) from my_blocks()) = 0 and (select count(*) from find_profile('max')) = 1, 'unblocking lets them find each other again');

-- Deleting the sign-in (the delete-account function does this last) leaves no row of Lea's behind, and nobody else loses anything.
insert into blocks (blocker, blocked) values (auth.uid(), :max);
insert into friendships (user_low, user_high, requested_by) values (auth.uid(), :ned, auth.uid());
select save_room('woodland', '{}'::jsonb, '{}'::jsonb, 0);
select save_book('00000000-0000-0000-0000-00000000b0f1', 'Summer', '', 'private', '{}'::jsonb, '[{"id":"00000000-0000-0000-0000-00000000c0f1","elements":[],"paper":{},"photos":[]}]'::jsonb);
select claim_daily_stamps('UTC');
insert into reports (reporter, target_type, target_id, reason) values (auth.uid(), 'profile', :max, 'spam');
select pg_temp.act_as(null);
insert into photos (owner_id, storage_path, width, height, bytes, sha256) values (:lea, 'lea/1.webp', 10, 10, 10, repeat('a', 64));
delete from auth.users where id = :lea;
do $$ declare c record; n bigint; begin
  -- Every uuid column in our tables, so a table added later is covered too.
  for c in select table_name, column_name from information_schema.columns join information_schema.tables using (table_schema, table_name)
           where table_schema = 'public' and table_type = 'BASE TABLE' and data_type = 'uuid' loop
    execute format('select count(*) from public.%I where %I = %L', c.table_name, c.column_name, '00000000-0000-0000-0000-0000000000f1') into n;
    if n > 0 then raise exception 'FAILED: deleting an account leaves % row(s) in %.%', n, c.table_name, c.column_name; end if;
  end loop;
end $$;
select pg_temp.ok(not exists (select 1 from books where id = '00000000-0000-0000-0000-00000000b0f1') and not exists (select 1 from pages where id = '00000000-0000-0000-0000-00000000c0f1'), 'books and pages are gone');
select pg_temp.ok((select count(*) from profiles where id in (:max, :ned)) = 2, 'other people are untouched');
\echo account and unblock tests passed
