-- ============================================================
-- استقامة — الخطوة 3: ربط قواعد الأدمن بالمستخدمين
-- جداول: app_rules (قواعد التنبيه) + exercises (التمارين) + مخزن صور التمارين
--
-- شغّله بعد 01 و 03، في: Supabase → SQL Editor → New query → Run.
-- آمن لإعادة التشغيل أكثر من مرة (ما يمسح تعديلاتك على القواعد ولا التمارين).
-- ملاحظة: Supabase ممكن يطلع تحذير "destructive operations" بسبب أوامر drop policy —
-- هي بس تعيد إنشاء قواعد الحماية، ما تمس بياناتك.
-- ============================================================

-- ------------------------------------------------------------
-- 1) جدول قواعد التدخل: صف واحد فقط لكل النظام
--    القيم الافتراضية = نفس قيم صفحة «قواعد التدخل» في لوحة الأدمن.
-- ------------------------------------------------------------
create table if not exists public.app_rules (
  id           smallint    primary key default 1 check (id = 1),
  warning_sec  integer     not null default 20  check (warning_sec between 5 and 90),
  alert_sec    integer     not null default 60  check (alert_sec between 20 and 180),
  repeat_count integer     not null default 3   check (repeat_count between 1 and 10),
  idle_min     integer     not null default 45  check (idle_min between 15 and 90),
  alert_type   text        not null default 'sound' check (alert_type in ('silent', 'light', 'sound')),
  updated_at   timestamptz not null default now(),
  updated_by   uuid        references public.profiles (id) on delete set null,
  constraint app_rules_warning_before_alert check (warning_sec <= alert_sec)
);

insert into public.app_rules (id) values (1) on conflict (id) do nothing;

-- ------------------------------------------------------------
-- 2) جدول التمارين: الثمانية الأساسية + أي تمرين يضيفه الأدمن
--    id نصي (نفس أسماء التمارين القديمة) عشان سجل التمارين السابق يبقى صحيح.
-- ------------------------------------------------------------
create table if not exists public.exercises (
  id           text        primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  name         text        not null check (char_length(btrim(name)) between 1 and 80),
  area         text        not null check (area in ('neck', 'shoulders', 'back', 'activation')),
  duration_sec integer     not null check (duration_sec between 5 and 180),
  reps         text        not null default '٦ تكرارات' check (char_length(reps) between 1 and 40),
  cue          text        not null default '' check (char_length(cue) <= 300),
  trigger_text text        not null default '' check (char_length(trigger_text) <= 200),
  success_text text        not null default '' check (char_length(success_text) <= 200),
  enabled      boolean     not null default true,
  is_custom    boolean     not null default false,
  image_url    text        check (image_url is null or char_length(image_url) <= 600),
  sort_order   integer     not null default 1000,
  created_at   timestamptz not null default now()
);

create index if not exists exercises_area_sort_idx on public.exercises (area, sort_order);

-- التمارين الأساسية (ما تتكرر ولا ترجع للوضع الافتراضي لو الأدمن عطّلها)
insert into public.exercises (id, name, area, duration_sec, reps, cue, trigger_text, success_text, sort_order) values
  ('chin-tuck', 'سحب الذقن', 'neck', 24, '٦ تكرارات',
   'رجّع ذقنك بلطف للداخل، كأنك تسوي ذقن مزدوج خفيف.',
   'عند اكتشاف تقدّم الرأس للأمام', 'عودة زاوية الرقبة لخط الأساس', 10),
  ('neck-side-stretch', 'تمديد الرقبة الجانبي', 'neck', 30, '٦ تكرارات',
   'مِل راسك بهدوء للجهة الثانية، وثبّت الوضع كم ثانية.',
   'عند تكرار ميل الرقبة لجهة واحدة', 'ثبات الإمالة الجانبية لثانيتين', 20),
  ('shoulder-rolls', 'تدوير الكتفين', 'shoulders', 24, '٨ تكرارات',
   'حرّك كتوفك بحركة دائرية بطيئة للخلف، بهدوء وبدون شد.',
   'عند ارتفاع أو تقدّم الكتفين', 'اكتمال 6 دورات كتف', 30),
  ('scapular-retraction', 'ضم لوحي الكتف', 'shoulders', 30, '٨ تكرارات',
   'رجّع كتوفك للخلف بخفة وبدون شد، ثم ارجع واسترخِ.',
   'عند عدم تساوي الكتفين', 'ضم لوحي الكتف بدرجة كافية', 40),
  ('thoracic-extension', 'فتح الصدر', 'back', 30, '٦ تكرارات',
   'خذ نفس عميق، وافتح صدرك وارفع ظهرك شوي براحة.',
   'عند انحناء واضح في أعلى الظهر', 'فتح زاوية أعلى الظهر', 50),
  ('seated-cat-cow', 'تنشيط الظهر', 'back', 36, '٦ تكرارات',
   'حرّك أعلى ظهرك بلطف للأمام والخلف، ورقبتك مستقيمة.',
   'عند ثبات الظهر لفترة طويلة', 'اكتمال حركة للأمام وللخلف', 60),
  ('micro-circulation', 'وقفة تنشيط قصيرة', 'activation', 30, 'دورة واحدة',
   'ارفع ذراعيك لفوق وشبّك يديك، وثبّت كم ثانية.',
   'بعد 45 دقيقة بدون حركة', 'تسجيل حركة واضحة لليدين', 70),
  ('leg-activation', 'حرّك رجولك ونشّط الدورة الدموية', 'activation', 30, '٨ تكرارات',
   'ارفع كعبيك شوي، ثم ارفع أصابع رجولك، بهدوء.',
   'بعد فترة طويلة من الجلوس الثابت', 'اكتمال رفع الكعب والأصابع', 80)
on conflict (id) do nothing;

-- ------------------------------------------------------------
-- 3) الصلاحيات + RLS
--    app_rules : كل مستخدم مسجّل يقرأ (عشان جلسته تستخدم القواعد) — الأدمن فقط يعدّل.
--    exercises : المستخدم يشوف المفعّلة فقط — الأدمن يشوف الكل ويضيف ويعدّل ويحذف (المخصص فقط).
-- ------------------------------------------------------------
alter table public.app_rules enable row level security;
alter table public.exercises enable row level security;

revoke all on public.app_rules from anon, authenticated;
revoke all on public.exercises from anon, authenticated;

grant select on public.app_rules to authenticated;
grant update (warning_sec, alert_sec, repeat_count, idle_min, alert_type) on public.app_rules to authenticated;

grant select, insert, delete on public.exercises to authenticated;
grant update (name, area, duration_sec, reps, cue, trigger_text, success_text, enabled, image_url, sort_order)
  on public.exercises to authenticated;

drop policy if exists "app_rules_select_all"   on public.app_rules;
drop policy if exists "app_rules_update_admin" on public.app_rules;
create policy "app_rules_select_all" on public.app_rules for select to authenticated using (true);
create policy "app_rules_update_admin" on public.app_rules for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "exercises_select"       on public.exercises;
drop policy if exists "exercises_insert_admin" on public.exercises;
drop policy if exists "exercises_update_admin" on public.exercises;
drop policy if exists "exercises_delete_admin" on public.exercises;
create policy "exercises_select" on public.exercises for select to authenticated
  using (enabled or public.is_admin());
create policy "exercises_insert_admin" on public.exercises for insert to authenticated
  with check (public.is_admin() and is_custom = true);
create policy "exercises_update_admin" on public.exercises for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "exercises_delete_admin" on public.exercises for delete to authenticated
  using (public.is_admin() and is_custom = true);

-- ------------------------------------------------------------
-- 4) تريقرات: تاريخ التعديل ومن عدّل، وحماية التمارين الأساسية
-- ------------------------------------------------------------
create or replace function public.app_rules_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

revoke all on function public.app_rules_before_update() from public, anon, authenticated;

drop trigger if exists app_rules_before_update on public.app_rules;
create trigger app_rules_before_update
  before update on public.app_rules
  for each row execute function public.app_rules_before_update();

-- الأدمن ما يقدر يحذف تمرين أساسي (يعطّله فقط) — الـ RLS يمنع الحذف، وهذا خط دفاع ثاني
create or replace function public.exercises_protect_builtin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.is_custom is not true and auth.uid() is not null then
      raise exception 'التمارين الأساسية ما تنحذف، عطّلها بدل الحذف' using errcode = '42501';
    end if;
    return old;
  end if;
  if auth.uid() is not null and (new.id is distinct from old.id or new.is_custom is distinct from old.is_custom) then
    raise exception 'غير مسموح بتعديل هذه الحقول' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.exercises_protect_builtin() from public, anon, authenticated;

drop trigger if exists exercises_protect_builtin on public.exercises;
create trigger exercises_protect_builtin
  before update or delete on public.exercises
  for each row execute function public.exercises_protect_builtin();

-- ------------------------------------------------------------
-- 5) مخزن صور التمارين المخصصة (اختياري لكل تمرين)
--    الصور عامة للقراءة (عشان تظهر للمستخدمين)، والرفع/الحذف للأدمن فقط.
--    حد الحجم 2 ميجا، وأنواع الصور jpeg/png/webp فقط.
-- ------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-images', 'exercise-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "exercise_images_select" on storage.objects;
drop policy if exists "exercise_images_insert" on storage.objects;
drop policy if exists "exercise_images_update" on storage.objects;
drop policy if exists "exercise_images_delete" on storage.objects;
create policy "exercise_images_select" on storage.objects for select to authenticated
  using (bucket_id = 'exercise-images');
create policy "exercise_images_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'exercise-images' and public.is_admin());
create policy "exercise_images_update" on storage.objects for update to authenticated
  using (bucket_id = 'exercise-images' and public.is_admin())
  with check (bucket_id = 'exercise-images' and public.is_admin());
create policy "exercise_images_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'exercise-images' and public.is_admin());
