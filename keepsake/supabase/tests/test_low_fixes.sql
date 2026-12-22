-- Tests for the December 22 audit's low-risk fixes (migration 20261222000001_audit_low_fixes.sql).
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

-- One person: sol.
insert into auth.users (id) values ('00000000-0000-0000-0000-0000000000d1');
\set sol '\'00000000-0000-0000-0000-0000000000d1\''
select pg_temp.act_as(:sol); select complete_signup('sol', 'Sol', (current_date - interval '30 years')::date);

-- A new book's dates come from the server.
select pg_temp.expect_error($$insert into books (owner_id, title, deleted_at) values (auth.uid(), 'Hidden', '2999-01-01')$$, 'permission denied');
select pg_temp.expect_error($$insert into books (owner_id, title, created_at) values (auth.uid(), 'Backdated', '2000-01-01')$$, 'permission denied');
insert into books (id, owner_id, title) values ('40000000-0000-0000-0000-000000000001', auth.uid(), 'Ok');

-- Embedded files are refused wherever a friend could read them; file keys and ordinary words are not.
select save_book('40000000-0000-0000-0000-000000000002', 'Keys', '', 'private', '{"photo": "keepsake-asset:abc"}',
  '[{"elements": [{"type": "text", "text": "Data: red, blue"}, {"type": "photo", "src": "keepsake-asset:abc"}]}]');
select pg_temp.ok((select count(*) from pages where book_id = '40000000-0000-0000-0000-000000000002') = 1, 'an ordinary page still saves');
select pg_temp.expect_error($$select save_book('40000000-0000-0000-0000-000000000002', 'x', '', 'private', '{}',
  '[{"elements": [{"type": "photo", "nested": [{"src": " DATA:image/png;base64,AAAA"}]}]}]')$$, 'pages_no_files');
select pg_temp.expect_error($$select save_book('40000000-0000-0000-0000-000000000002', 'x', '', 'private', '{}',
  '[{"paper": {"image": "data:;base64,AAAA"}}]')$$, 'pages_no_files');
select pg_temp.expect_error($$select save_book('40000000-0000-0000-0000-000000000002', 'x', '', 'private', '{"photo": "data:image/png;base64,AAAA"}', '[]')$$, 'books_no_files');
select pg_temp.expect_error($$update rooms set settings = '{"decor": "data:image/png;base64,AAAA"}' where owner_id = auth.uid()$$, 'rooms_no_files');
select pg_temp.act_as(null);
insert into photos (id, owner_id, storage_path, width, height, bytes, sha256) values
  ('50000000-0000-0000-0000-000000000001', :sol, 'sol/1.webp', 1, 1, 1, repeat('d', 64));
select pg_temp.act_as(:sol);
select pg_temp.expect_error($$insert into page_photos (page_id, photo_id, slot, layout)
  select id, '50000000-0000-0000-0000-000000000001', 0, '{"frame": "data:image/png;base64,AAAA"}' from pages$$, 'page_photos_no_files');
select pg_temp.act_as(null);
\echo low-risk audit fix tests passed
