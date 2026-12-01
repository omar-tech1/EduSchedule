-- OPTIONAL hardening, for Omar to review and run in Supabase SQL Editor. The app works without it.
-- What it does: a department-head account (app_metadata.role is not 'admin') can only save a lecture on a
-- hall of its own department or on a shared lecture hall. Dean / vice dean (role 'admin') are not limited.
-- Not applied to SQL Editor / service-role writes (no JWT there), and existing rows are not touched.
-- No new columns or tables. Hall names must match public.halls.name (see halls-insert.sql).
-- Keep this list in sync with HALL_GROUPS in src/halls.js.

create or replace function public.validate_lecture_hall_scope()
returns trigger
language plpgsql
as $$
declare
  jwt_role text := auth.jwt() -> 'app_metadata' ->> 'role';
  jwt_dept text := auth.jwt() -> 'app_metadata' ->> 'department';
  hall_name text;
  shared text[] := array['902','903','905','906','909'];
  own text[];
begin
  if auth.jwt() is null or jwt_role = 'admin' or coalesce(jwt_dept, '') = '' then
    return new;
  end if;
  select name into hall_name from public.halls where id = new.hall_id;
  own := case jwt_dept
    when 'تكنولوجيا التعليم' then array['211','201']
    when 'فنية' then array['1س','2س','3س','4س','خ1','خ2','خ3','خ4','خ5','خ6','ساحة كبيرة بمظلات']
    when 'موسيقى' then array['406','309','438']
    when 'اقتصاد منزلي' then array['208','216','316']
    else array[]::text[]
  end;
  if hall_name = any(shared) or hall_name = any(own) then
    return new;
  end if;
  raise exception 'HALL_NOT_IN_DEPARTMENT' using errcode = '42501';
end;
$$;

drop trigger if exists lectures_validate_hall_scope on public.lectures;
create trigger lectures_validate_hall_scope
before insert or update on public.lectures
for each row execute function public.validate_lecture_hall_scope();
