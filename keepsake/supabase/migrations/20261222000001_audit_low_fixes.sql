-- The two low-risk database findings from the December 22, 2026 security audit.

-- 1. The server sets a new book's dates. Before this, a book could be added already in the trash with a date
--    far in the future, so it never counted against the 12-book cap and was never purged.
revoke insert on public.books from authenticated;
grant insert (id, owner_id, title, subtitle, visibility, cover) on public.books to authenticated;

-- 2. No embedded files in anything a friend can read: pictures belong in `photos`, where they are held until
--    checked. The app already sends file keys here, never data: URLs. Matches text values that start like a
--    data: URL ("data:image/png;base64,..."); an ordinary caption such as "Data: red, blue" has a space first.
--    Not validated against existing rows, so nothing already saved can block this migration.
alter table public.pages add constraint pages_no_files check (not (
  elements @? '$.** ? (@ like_regex "^\\s*data:[^\\s,]*," flag "i")' or
  paper @? '$.** ? (@ like_regex "^\\s*data:[^\\s,]*," flag "i")')) not valid;
alter table public.page_photos add constraint page_photos_no_files check (not
  layout @? '$.** ? (@ like_regex "^\\s*data:[^\\s,]*," flag "i")') not valid;
alter table public.books add constraint books_no_files check (not
  cover @? '$.** ? (@ like_regex "^\\s*data:[^\\s,]*," flag "i")') not valid;
alter table public.rooms add constraint rooms_no_files check (not
  settings @? '$.** ? (@ like_regex "^\\s*data:[^\\s,]*," flag "i")') not valid;
