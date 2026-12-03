-- ============================================================
-- استقامة — الخطوة 1: جدول profiles + RLS
-- شغّل هذا الملف كامل في: Supabase Dashboard → SQL Editor → New query → Run
-- آمن لإعادة التشغيل أكثر من مرة (idempotent).
-- ============================================================

-- ------------------------------------------------------------
-- 1) جدول الملفات الشخصية
--    id = نفس id المستخدم في auth.users
-- ------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text        not null check (char_length(btrim(name)) between 1 and 60),
  email       text        not null,
  age         integer              check (age between 10 and 100),
  role        text        not null default 'user'   check (role   in ('user', 'admin')),
  status      text        not null default 'active' check (status in ('active', 'inactive')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);

alter table public.profiles enable row level security;

-- ------------------------------------------------------------
-- 2) دالة is_admin()
--    SECURITY DEFINER عشان تقرأ الجدول بدون ما تدخل في حلقة سياسات (recursion).
--    تعتبر المستخدم أدمن فقط لو role = 'admin' و status = 'active'.
-- ------------------------------------------------------------
create or replace function public.is_admin()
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
      and p.role = 'admin'
      and p.status = 'active'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ------------------------------------------------------------
-- 3) إنشاء الـ profile تلقائيًا عند التسجيل
--    - الـ role و الـ status ما نقراهم أبدًا من بيانات المستخدم → دايمًا القيم الافتراضية (user / active).
--    - الاسم والعمر ييجون من raw_user_meta_data اللي يرسلها signUp.
--    - يشتغل حتى لو تأكيد الإيميل مفعّل (وقتها ما فيه session عند العميل).
-- ------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_age  integer;
begin
  v_name := left(btrim(coalesce(new.raw_user_meta_data ->> 'name', '')), 60);
  if v_name = '' then
    v_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'مستخدم استقامة');
  end if;

  begin
    v_age := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'age', '')), '')::integer;
  exception when others then
    v_age := null;
  end;
  if v_age is not null and (v_age < 10 or v_age > 100) then
    v_age := null;
  end if;

  insert into public.profiles (id, name, email, age)
  values (new.id, v_name, coalesce(new.email, ''), v_age)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ------------------------------------------------------------
-- 4) حماية الحقول الحساسة
--    المستخدم العادي ما يقدر يغيّر id / email / role / status لنفسه.
--    (القيود من SQL Editor أو service_role تمر لأن auth.uid() = null هناك.)
-- ------------------------------------------------------------
create or replace function public.profiles_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.id     is distinct from old.id
       or new.email  is distinct from old.email
       or new.role   is distinct from old.role
       or new.status is distinct from old.status then
      raise exception 'غير مسموح بتعديل هذه الحقول' using errcode = '42501';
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

-- ------------------------------------------------------------
-- 5) صلاحيات الجدول (طبقة حماية أولى قبل الـ RLS)
--    - anon: ولا شيء.
--    - authenticated: قراءة، وتعديل عمودين فقط (name, age). لا insert ولا delete من العميل.
-- ------------------------------------------------------------
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, age) on public.profiles to authenticated;

-- ------------------------------------------------------------
-- 6) سياسات RLS
-- ------------------------------------------------------------
drop policy if exists "profiles_select_own"   on public.profiles;
drop policy if exists "profiles_select_admin" on public.profiles;
drop policy if exists "profiles_update_own"   on public.profiles;

-- المستخدم يقرأ ملفه فقط (حتى لو كان inactive، عشان التطبيق يعرف ويمنعه)
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

-- الأدمن (active) يقرأ كل الملفات
create policy "profiles_select_admin"
  on public.profiles for select
  to authenticated
  using (public.is_admin());

-- المستخدم يعدّل ملفه فقط (والأعمدة المسموحة name, age بس بسبب الـ GRANT أعلاه)
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ما فيه سياسة insert/delete عمدًا: الإنشاء يتم عبر التريقر فقط، والحذف يتم بحذف المستخدم من auth.

-- ------------------------------------------------------------
-- 7) (اختياري) تعبئة profiles لأي مستخدمين موجودين مسبقًا في auth.users
-- ------------------------------------------------------------
insert into public.profiles (id, name, email)
select u.id,
       coalesce(nullif(btrim(u.raw_user_meta_data ->> 'name'), ''), nullif(split_part(u.email, '@', 1), ''), 'مستخدم استقامة'),
       coalesce(u.email, '')
from auth.users u
on conflict (id) do nothing;
