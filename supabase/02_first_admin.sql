-- ============================================================
-- استقامة — إنشاء أول أدمن (يدويًا، مو من التطبيق)
-- ============================================================
--
-- الخطوة أ) أنشئ المستخدم:
--   Supabase Dashboard → Authentication → Users → Add user → Create new user
--   اكتب الإيميل وكلمة المرور، وفعّل "Auto Confirm User".
--   (التريقر ينشئ له profile تلقائيًا بدور 'user'.)
--
-- الخطوة ب) ارفعه لأدمن: غيّر الإيميل تحت وشغّل الـ SQL في SQL Editor.
--   يشتغل لأن SQL Editor يعمل بصلاحيات postgres (auth.uid() = null) فالتريقر يسمح.

update public.profiles
set    role = 'admin'
where  lower(email) = lower('admin@example.com');   -- ← غيّره لإيميل الأدمن

-- تحقق: لازم يطلع صف واحد على الأقل بدور admin وحالة active
select id, name, email, role, status
from   public.profiles
where  role = 'admin';

-- ------------------------------------------------------------
-- أوامر مفيدة لاحقًا (شغّلها يدويًا عند الحاجة)
-- ------------------------------------------------------------
-- إيقاف حساب (يمنعه من الدخول):
--   update public.profiles set status = 'inactive' where lower(email) = lower('user@example.com');
-- إعادة تفعيله:
--   update public.profiles set status = 'active'   where lower(email) = lower('user@example.com');
