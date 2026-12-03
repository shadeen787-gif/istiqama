-- ============================================================
-- 05) السماح برفع GIF لصور التمارين المخصصة (اختياري)
--     شغّله في SQL Editor مرة واحدة. لا يغيّر شيئًا آخر.
-- ============================================================
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
 where id = 'exercise-images';
