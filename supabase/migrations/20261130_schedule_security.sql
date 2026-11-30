-- Run this file in: Supabase Dashboard -> SQL Editor -> New query.
-- It assumes lectures(department_id, hall_id, instructor, study_year, day_of_week,
-- start_time, end_time) and lookup tables departments(id, name), halls(id, name).

create extension if not exists btree_gist;

alter table public.lectures enable row level security;
alter table public.departments enable row level security;
alter table public.halls enable row level security;

drop policy if exists "public read lectures" on public.lectures;
drop policy if exists "public read departments" on public.departments;
drop policy if exists "public read halls" on public.halls;
drop policy if exists "department members manage own lectures" on public.lectures;

create policy "public read lectures" on public.lectures for select using (true);
create policy "public read departments" on public.departments for select using (true);
create policy "public read halls" on public.halls for select using (true);

create policy "department members manage own lectures"
on public.lectures
for all
to authenticated
using (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or department_id in (
    select id from public.departments
    where name = (auth.jwt() -> 'app_metadata' ->> 'department')
  )
)
with check (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or department_id in (
    select id from public.departments
    where name = (auth.jwt() -> 'app_metadata' ->> 'department')
  )
);

-- There is deliberately no INSERT/UPDATE/DELETE policy for departments or halls.
-- The browser can only read them; seed them from the SQL editor or an admin service.

create or replace function public.validate_lecture_conflicts()
returns trigger
language plpgsql
as $$
begin
  if new.start_time < time '08:00' or new.end_time > time '18:00' or new.end_time <= new.start_time then
    raise exception 'INVALID_LECTURE_TIME' using errcode = '22007';
  end if;

  if exists (
    select 1 from public.lectures l
    where l.id is distinct from new.id
      and l.day_of_week = new.day_of_week
      and l.hall_id = new.hall_id
      and tsrange(date '2000-01-01' + l.start_time, date '2000-01-01' + l.end_time, '[)')
          && tsrange(date '2000-01-01' + new.start_time, date '2000-01-01' + new.end_time, '[)')
  ) then
    raise exception 'HALL_TIME_CONFLICT' using errcode = '23P01';
  end if;

  if exists (
    select 1 from public.lectures l
    where l.id is distinct from new.id
      and l.day_of_week = new.day_of_week
      and lower(coalesce(l.instructor, '')) = lower(coalesce(new.instructor, ''))
      and coalesce(new.instructor, '') <> ''
      and tsrange(date '2000-01-01' + l.start_time, date '2000-01-01' + l.end_time, '[)')
          && tsrange(date '2000-01-01' + new.start_time, date '2000-01-01' + new.end_time, '[)')
  ) then
    raise exception 'DOCTOR_TIME_CONFLICT' using errcode = '23P01';
  end if;

  if exists (
    select 1 from public.lectures l
    where l.id is distinct from new.id
      and l.day_of_week = new.day_of_week
      and l.department_id = new.department_id
      and l.study_year = new.study_year
      and tsrange(date '2000-01-01' + l.start_time, date '2000-01-01' + l.end_time, '[)')
          && tsrange(date '2000-01-01' + new.start_time, date '2000-01-01' + new.end_time, '[)')
  ) then
    raise exception 'COHORT_TIME_CONFLICT' using errcode = '23P01';
  end if;
  return new;
end;
$$;

drop trigger if exists lectures_validate_conflicts on public.lectures;
create trigger lectures_validate_conflicts
before insert or update on public.lectures
for each row execute function public.validate_lecture_conflicts();

-- Review Sunday 08:00 bookings before changing data.
select l.id, l.title, l.instructor, d.name as department, h.name as hall,
       l.day_of_week, l.start_time, l.end_time
from public.lectures l
join public.departments d on d.id = l.department_id
join public.halls h on h.id = l.hall_id
where l.day_of_week = 'الأحد'
  and l.start_time <= time '08:00'
  and l.end_time > time '08:00'
order by h.name, l.start_time;

-- Safe preview: inspect candidates first.
select id, title, instructor, day_of_week, start_time, end_time
from public.lectures
where lower(title) in ('ggg', 'weeep');

-- Delete only after reviewing the preview above. Keep this commented until ready.
-- delete from public.lectures where lower(title) in ('ggg', 'weeep');

