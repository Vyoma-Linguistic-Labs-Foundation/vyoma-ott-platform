/** Pure helpers for normalizing certificate verification queries and formatting public recipient labels. */

export function normalizeCertificateCode(raw?: string | null): string {
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw.trim();
  }
}

export function maskEmailForPublicCertificate(email?: string | null): string {
  const clean = (email || '').trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return 'Verified Learner';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function formatCertificateRecipient(user?: {
  name?: string | null;
  email?: string | null;
} | null): string {
  const name = user?.name?.trim();
  if (name) return name;
  if (user?.email) return maskEmailForPublicCertificate(user.email);
  return 'Verified Scholar';
}
