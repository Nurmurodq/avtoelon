/** Only same-origin relative paths are allowed as post-login redirects (prevents open redirects). */
export function safeRedirectPath(value: string | null | undefined, fallback = "/kabinet"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\r\n]/.test(value)) return fallback;
  return value;
}
