/** أنواع ودوال بسيطة لنقاط الجسم (بدون أي اعتماد على المكتبات) — تُستخدم في المدقّقات والاختبارات. */

export interface PoseLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/** أقل رؤية (visibility) نعتبرها كافية لنقطة في الجسم. */
export const VISIBILITY_MIN = 0.5;

export function landmarkOk(v?: { visibility?: number }): boolean {
  return !!v && (v.visibility ?? 1) > VISIBILITY_MIN;
}
