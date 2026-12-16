export const STUDENT_EMAIL_DOMAIN = '@alum.uca.es';

export const STUDENT_EMAIL_ERROR_MESSAGE =
  'Para registrarte como estudiante debes usar tu correo institucional terminado en @alum.uca.es';

export const STUDENT_GOOGLE_ERROR_MESSAGE =
  'Para registrarte como estudiante con Google debes usar tu cuenta institucional terminada en @alum.uca.es. Si ya tenías una cuenta previa, entra desde "Iniciar sesión".';

export function normalizeEmail(email?: string | null): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isUcaStudentEmail(email?: string | null): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized || /\s/.test(normalized)) return false;
  if (!normalized.endsWith(STUDENT_EMAIL_DOMAIN)) return false;
  const localPart = normalized.slice(0, -STUDENT_EMAIL_DOMAIN.length);
  return localPart.length > 0 && !localPart.includes('@');
}
