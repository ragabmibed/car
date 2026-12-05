/**
 * يطبّع اسم المستخدم بتوحيد المسافات والحروف العربية المتشابهة (أ/إ/آ -> ا، ى -> ي، ة -> ه)
 * وتحويل الحروف اللاتينية إلى أحرف صغيرة.
 */
export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

/**
 * تعبير SQL مكافئ لتطبيع عمود `username` أثناء المقارنة دون الحاجة لتعديل الصفوف القديمة.
 */
export const SQL_NORMALIZE_USERNAME_EXPR =
  "LOWER(TRANSLATE(TRIM(REGEXP_REPLACE(username, '\\s+', ' ', 'g')), 'أإآىة', 'ااايه'))";
