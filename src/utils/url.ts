/**
 * Validates and sanitizes CTA/navigation URLs so only safe internal relative paths
 * (starting with a single '/') or https:// URLs are permitted.
 * Blocks javascript:, data:, vbscript:, and protocol-relative // URLs.
 */
export function sanitizeCtaUrl(rawUrl: string | null | undefined, fallback = '/products'): string {
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  // Allow safe internal relative paths like /products or /products?category=Fruits (never //...)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }

  // Allow explicit https:// URLs only
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }

  return fallback;
}
