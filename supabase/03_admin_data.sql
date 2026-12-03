-- ============================================================
-- استقامة — الخطوة 2: بيانات حقيقية للأدمن
-- جداول: sessions / events / exercise_completions + RLS
-- وتعديل صلاحيات profiles ليقدر الأدمن يوقف/يفعّل الحسابات.
--
-- شغّله بعد 01_schema_and_rls.sql، في: Supabase → SQL Editor → New query → Run.
-- آمن لإعادة التشغيل أكثر من مرة (idempotent).
-- ملاحظة: كل الجداول أرقام ونصوص قصيرة فقط — لا صور ولا فيديو أبدًا.
-- ============================================================

-- ------------------------------------------------------------
-- 1) دالة is_active(): هل المستخدم الحالي حسابه فعّال؟
--    تمنع الحساب الموقوف من كتابة بيانات جديدة حتى لو جلسته ما زالت مفتوحة.
-- ------------------------------------------------------------
create or replace function public.is_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active'
  );
$$;

revoke all on function public.is_active() from public, anon;
grant execute on function public.is_active() to authenticated;

-- ------------------------------------------------------------
-- 2) جدول الجلسات: كل صف = جلسة مراقبة واحدة (أرقام فقط)
-- ------------------------------------------------------------
create table if not exists public.sessions (
  id                  uuid        primary key default gen_random_uuid(),
  user_id             uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
  started_at          timestamptz not null default now(),
  duration_sec        integer     not null check (duration_sec        between 0 and 86400),
  good_sec            integer     not null default 0 check (good_sec    between 0 and 86400),
  warning_sec         integer     not null default 0 check (warning_sec between 0 and 86400),
  danger_sec          integer     not null default 0 check (danger_sec  between 0 and 86400),
  alerts              integer     not null default 0 check (alerts          between 0 and 10000),
  neck_alerts         integer     not null default 0 check (neck_alerts     between 0 and 10000),
  shoulder_alerts     integer     not null default 0 check (shoulder_alerts between 0 and 10000),
  first_deviation_sec integer              check (first_deviation_sec is null or first_deviation_sec between 0 and 86400),
  created_at          timestamptz not null default now()
);

create index if not exists sessions_user_started_idx on public.sessions (user_id, started_at desc);
create index if not exists sessions_started_idx      on public.sessions (started_at desc);

-- ------------------------------------------------------------
-- 3) جدول الأحداث: تغيّر الحالة أثناء المراقبة + إكمال تمرين
--    type: warning = مؤشر أصفر · alert = تنبيه أحمر · exercise = تمرين · improved = تحسّن
-- ------------------------------------------------------------
create table if not exists public.events (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
  type        text        not null check (type in ('warning', 'alert', 'exercise', 'improved')),
  area        text                 check (area is null or area in ('neck', 'shoulders', 'back', 'activation')),
  created_at  timestamptz not null default now()
);

create index if not exists events_user_created_idx on public.events (user_id, created_at desc);
create index if not exists events_created_idx      on public.events (created_at desc);

-- ------------------------------------------------------------
-- 4) جدول إكمال التمارين
-- ------------------------------------------------------------
create table if not exists public.exercise_completions (
  id                  uuid        primary key default gen_random_uuid(),
  user_id             uuid        not null default auth.uid() references public.profiles (id) on delete cascade,
  exercise_id         text        not null check (char_length(exercise_id) between 1 and 80),
  completed_correctly boolean     not null default true,
  reps_done           integer     not null default 0 check (reps_done between 0 and 1000),
  created_at          timestamptz not null default now()
);

create index if not exists exercise_completions_user_created_idx on public.exercise_completions (user_id, created_at desc);

-- ------------------------------------------------------------
-- 5) الصلاحيات + RLS للجداول الثلاثة
--    - المستخدم: يضيف ويقرأ صفوفه هو فقط (والحساب لازم يكون active للإضافة).
--    - الأدمن: يقرأ كل الصفوف.
--    - لا تعديل ولا حذف من التطبيق لأي أحد: السجلات للقراءة فقط بعد كتابتها.
-- ------------------------------------------------------------
alter table public.sessions             enable row level security;
alter table public.events               enable row level security;
alter table public.exercise_completions enable row level security;

revoke all on public.sessions             from anon, authenticated;
revoke all on public.events               from anon, authenticated;
revoke all on public.exercise_completions from anon, authenticated;

grant select, insert on public.sessions             to authenticated;
grant select, insert on public.events               to authenticated;
grant select, insert on public.exercise_completions to authenticated;

drop policy if exists "sessions_select_own"   on public.sessions;
drop policy if exists "sessions_select_admin" on public.sessions;
drop policy if exists "sessions_insert_own"   on public.sessions;
create policy "sessions_select_own"   on public.sessions for select to authenticated using (user_id = auth.uid());
create policy "sessions_select_admin" on public.sessions for select to authenticated using (public.is_admin());
create policy "sessions_insert_own"   on public.sessions for insert to authenticated
  with check (user_id = auth.uid() and public.is_active());

drop policy if exists "events_select_own"   on public.events;
drop policy if exists "events_select_admin" on public.events;
drop policy if exists "events_insert_own"   on public.events;
create policy "events_select_own"   on public.events for select to authenticated using (user_id = auth.uid());
create policy "events_select_admin" on public.events for select to authenticated using (public.is_admin());
create policy "events_insert_own"   on public.events for insert to authenticated
  with check (user_id = auth.uid() and public.is_active());

drop policy if exists "completions_select_own"   on public.exercise_completions;
drop policy if exists "completions_select_admin" on public.exercise_completions;
drop policy if exists "completions_insert_own"   on public.exercise_completions;
create policy "completions_select_own"   on public.exercise_completions for select to authenticated using (user_id = auth.uid());
create policy "completions_select_admin" on public.exercise_completions for select to authenticated using (public.is_admin());
create policy "completions_insert_own"   on public.exercise_completions for insert to authenticated
  with check (user_id = auth.uid() and public.is_active());

-- ------------------------------------------------------------
-- 6) زر «إيقاف/تفعيل الحساب» في لوحة الأدمن: تحديث profiles.status
--    قواعد الحماية (في التريقر + الصلاحيات):
--      • الأدمن يغيّر عمود status فقط (الدور والإيميل والـ id يتغيّرون من SQL فقط).
--      • الأدمن ما يقدر يغيّر حالة حسابه هو (حتى ما يقفل نفسه).
--      • المستخدم العادي ما يقدر يغيّر status أبدًا، والاسم والعمر يعدّلهما لنفسه فقط.
-- ------------------------------------------------------------
create or replace function public.profiles_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  -- طلب من التطبيق (فيه مستخدم مسجّل). SQL Editor و service_role ما فيهم auth.uid() فيمرّون.
  if v_uid is not null then
    if new.id    is distinct from old.id
       or new.email is distinct from old.email
       or new.role  is distinct from old.role then
      raise exception 'غير مسموح بتعديل هذه الحقول' using errcode = '42501';
    end if;

    if new.status is distinct from old.status then
      if not public.is_admin() then
        raise exception 'غير مسموح بتعديل حالة الحساب' using errcode = '42501';
      end if;
      if old.id = v_uid then
        raise exception 'لا يمكنك تغيير حالة حسابك بنفسك' using errcode = '42501';
      end if;
    end if;

    if (new.name is distinct from old.name or new.age is distinct from old.age) and old.id <> v_uid then
      raise exception 'غير مسموح بتعديل بيانات مستخدم آخر' using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.profiles_before_update() from public, anon, authenticated;

drop trigger if exists profiles_before_update on public.profiles;
create trigger profiles_before_update
  before update on public.profiles
  for each row execute function public.profiles_before_update();

-- عمود status صار قابلًا للتعديل من التطبيق (والتريقر أعلاه يحدد من يحق له)
grant update (status) on public.profiles to authenticated;

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
