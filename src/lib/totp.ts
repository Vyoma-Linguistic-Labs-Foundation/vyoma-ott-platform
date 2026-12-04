import crypto from 'crypto';

function getSecretKeyMaterial(): Buffer {
  const raw =
    process.env.AUTH_SECRET ||
    process.env.SESSION_SECRET ||
    (process.env.NODE_ENV !== 'production' ? 'vyoma_dev_totp_key_material' : '');
  if (!raw) {
    throw new Error('AUTH_SECRET or SESSION_SECRET environment variable must be set in production.');
  }
  return crypto.createHash('sha256').update(`vyoma-totp-aes:${raw}`).digest();
}

function getChallengeHmacSecret(): string {
  const raw =
    process.env.AUTH_SECRET ||
    process.env.SESSION_SECRET ||
    (process.env.NODE_ENV !== 'production' ? 'vyoma_dev_totp_hmac_material' : '');
  if (!raw) {
    throw new Error('AUTH_SECRET or SESSION_SECRET environment variable must be set in production.');
  }
  return `vyoma-2fa-challenge:${raw}`;
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(base32: string): Buffer {
  const clean = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/** Generates a 160-bit cryptographically random Base32 TOTP secret compatible with Google Authenticator. */
export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

/** Computes a 6-digit RFC 6238 TOTP code for a given Base32 secret and 30-second time step. */
export function computeTotpCode(secretBase32: string, stepOffset = 0, periodSeconds = 30): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(Date.now() / 1000 / periodSeconds) + stepOffset;
  const counterBuf = Buffer.alloc(8);
  // Write 64-bit unsigned big-endian counter (hi 32 bits, lo 32 bits)
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(codeInt % 1000000).padStart(6, '0');
}

/** Constant-time verification of a 6-digit Google Authenticator TOTP code across +/- 1 time window (90s total). */
export function verifyTotpCode(secretBase32: string, submittedCode: string, window = 1): boolean {
  const cleanCode = submittedCode.replace(/\s+/g, '').trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const submittedBuf = Buffer.from(cleanCode, 'utf8');
  for (let offset = -window; offset <= window; offset++) {
    const candidate = computeTotpCode(secretBase32, offset);
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (
      submittedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(submittedBuf, candidateBuf)
    ) {
      return true;
    }
  }
  return false;
}

export function buildOtpAuthUri(email: string, secretBase32: string, issuer = 'Vyoma Admin'): string {
  const label = `${issuer}:${email.toLowerCase().trim()}`;
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
}

export function encryptTotpSecret(plainSecret: string): string {
  const key = getSecretKeyMaterial();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainSecret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptTotpSecret(stored: string): string {
  if (!stored.startsWith('enc1:')) return stored;
  const parts = stored.split(':');
  if (parts.length !== 4) {
    throw new Error('Malformed encrypted 2FA secret.');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getSecretKeyMaterial();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/** Signs a 5-minute single-purpose challenge token after Step 1 password verification. */
export function signTwoFactorChallenge(email: string, sessionVersion: number): string {
  const normalized = email.toLowerCase().trim();
  const issuedAt = Date.now();
  const payload = `${normalized}|${issuedAt}|${sessionVersion}`;
  const sig = crypto.createHmac('sha256', getChallengeHmacSecret()).update(payload).digest('hex');
  return `${payload}|${sig}`;
}

export function verifyTwoFactorChallenge(
  token: string
): { email: string; sessionVersion: number } | null {
  if (!token) return null;
  const parts = token.trim().split('|');
  if (parts.length !== 4) return null;

  const [rawEmail, rawTs, rawVer, sig] = parts;
  const email = rawEmail.toLowerCase().trim();
  const issuedAt = parseInt(rawTs, 10);
  const sessionVersion = parseInt(rawVer, 10);

  if (!email || isNaN(issuedAt) || isNaN(sessionVersion) || !sig) return null;

  // Strictly 5 minute challenge window
  if (Date.now() - issuedAt > 5 * 60 * 1000) return null;

  const expected = crypto
    .createHmac('sha256', getChallengeHmacSecret())
    .update(`${email}|${issuedAt}|${sessionVersion}`)
    .digest('hex');

  try {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { email, sessionVersion };
    }
  } catch {}
  return null;
}
