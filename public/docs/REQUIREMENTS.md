# ============================================================
#  استقامة (Istiqamah) — متطلبات تشغيل المشروع
# ============================================================
#  المشروع مبني بـ TypeScript + React + Vite (وليس Python)،
#  لذلك التثبيت الفعلي يتم عبر npm من ملف package.json.
#  هذا الملف يوثّق كل المتطلبات والإصدارات المعتمدة في مكان واحد.
#
#  التشغيل:
#    npm install  &&  npm run dev
# ============================================================

# ---------- متطلبات النظام ----------
node>=20.19          # تم الاختبار على Node 24.17.0
npm>=10              # يأتي مع Node
# متصفح حديث يدعم WebAssembly + WebGL + getUserMedia (Chrome / Edge / Safari / Firefox)
# كاميرا ويب (للمراقبة الحيّة)
# اتصال إنترنت عند أول تشغيل للمراقبة: تحميل ملفات MediaPipe WASM ونموذج pose_landmarker_lite

# ---------- dependencies (تشغيل) ----------
@mediapipe/tasks-vision==1.0.1     # كشف 33 نقطة جسم بالكاميرا (WASM + GPU)
react==19.2.8                      # واجهة المستخدم
react-dom==19.2.8
react-router-dom==7.18.3           # التوجيه + حرّاس المسارات
framer-motion==13.2.0              # الحركات والانتقالات
@supabase/supabase-js==^2.45.0     # تسجيل الدخول وقاعدة البيانات (Supabase)
i18next==^25.0.0                   # الترجمة وتعدد اللغات (عربي/إنجليزي)
react-i18next==^15.5.0             # ربط i18next مع React
# الإصدارات المضبوطة بـ == هي المثبّتة فعليًا في package-lock.json،
# وما قبله علامة ^ هو نطاق من package.json (يتثبّت إصداره في package-lock.json عند أول npm install)

# ---------- devDependencies (تطوير وبناء) ----------
vite==8.2.2                        # dev server + bundler
@vitejs/plugin-react==6.1.1
typescript==6.0.3
@types/react==19.2.18
@types/react-dom==19.2.7
@types/node==24.13.3
oxlint==1.81.0                     # فحص جودة الكود (npm run lint)

# ---------- واجهات المتصفح المستخدمة (مدمجة — لا تحتاج تثبيت) ----------
# Web Audio API   → نغمات التنبيه (src/lib/audio.ts)
# MediaDevices    → الكاميرا
# localStorage    → الإعدادات المحلية (الصوت، الحساسية، اللغة)
