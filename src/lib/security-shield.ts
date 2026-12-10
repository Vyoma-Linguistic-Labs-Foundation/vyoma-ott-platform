/**
 * Edge-compatible Web Application Firewall (WAF) & Upload Antivirus Scanner.
 * Zero DB imports so it runs safely inside both Node API routes and src/proxy.ts.
 */

export interface AttackDetectionResult {
  blocked: boolean;
  vector?: string;
  reason?: string;
}

export interface UploadScanResult {
  safe: boolean;
  threatType?: string;
  reason?: string;
}

const SUSPICIOUS_PROBE_PATHS = [
  /\/\.env(?:\.|$)/i,
  /\/\.git(?:\/|$)/i,
  /\/\.aws(?:\/|$)/i,
  /\/wp-admin(?:\/|$)/i,
  /\/wp-login\.php/i,
  /\/xmlrpc\.php/i,
  /\/phpmyadmin/i,
  /\/cgi-bin\//i,
  /\/etc\/passwd/i,
  /\/proc\/self\/environ/i,
];

const ATTACK_PATTERNS: { vector: string; regex: RegExp; reason: string }[] = [
  {
    vector: 'PATH_TRAVERSAL',
    regex: /(?:\.\.[\\/]|%2e%2e(?:%2f|%5c|\/|\\))/i,
    reason: 'Directory traversal sequence blocked.',
  },
  {
    vector: 'SQL_INJECTION',
    regex: /(?:\bunion\s+(?:all\s+)?select\b|\bsleep\s*\(\s*\d+\s*\)|\bbenchmark\s*\(|\bwaitfor\s+delay\b|\bxp_cmdshell\b|information_schema\.(?:tables|columns)|'\s*(?:or|and)\s+['"]?\d+['"]?\s*=\s*['"]?\d+)/i,
    reason: 'SQL injection signature detected.',
  },
  {
    vector: 'XSS_INJECTION',
    regex: /(?:<script\b|javascript\s*:|on(?:error|load|mouseover|focus)\s*=|document\.cookie|<iframe\b)/i,
    reason: 'Cross-site scripting payload detected.',
  },
  {
    vector: 'JNDI_OR_SSTI',
    regex: /(?:\$\{jndi:|#\{.*getClass|\{\{\s*7\s*\*\s*7\s*\}\})/i,
    reason: 'Remote template/JNDI exploit signature detected.',
  },
];

/**
 * Inspects URL pathname + query string for automated exploit probes and injection attempts.
 */
export function detectAttackVector(pathname: string, search: string): AttackDetectionResult {
  const cleanPath = pathname || '/';
  let decodedPath = cleanPath;
  let decodedSearch = search || '';
  try {
    decodedPath = decodeURIComponent(cleanPath);
  } catch {
    decodedPath = cleanPath;
  }
  try {
    decodedSearch = decodeURIComponent(search || '');
  } catch {
    decodedSearch = search || '';
  }

  for (const rx of SUSPICIOUS_PROBE_PATHS) {
    if (rx.test(decodedPath) || rx.test(cleanPath)) {
      return {
        blocked: true,
        vector: 'EXPLOIT_PROBE',
        reason: `Blocked unauthorized scanner probe to ${cleanPath}`,
      };
    }
  }

  const combined = `${decodedPath} ${decodedSearch}`.trim();
  for (const entry of ATTACK_PATTERNS) {
    if (entry.regex.test(combined)) {
      return {
        blocked: true,
        vector: entry.vector,
        reason: entry.reason,
      };
    }
  }

  return { blocked: false };
}

function startsWithBytes(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i++) {
    if (buf[offset + i] !== bytes[i]) return false;
  }
  return true;
}

function hasValidImageSignature(buf: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/jpeg') {
    return startsWithBytes(buf, [0xff, 0xd8, 0xff]);
  }
  if (mimeType === 'image/png') {
    return startsWithBytes(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  if (mimeType === 'image/gif') {
    const header = buf.subarray(0, 6).toString('ascii');
    return header === 'GIF87a' || header === 'GIF89a';
  }
  if (mimeType === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

/**
 * Antivirus signature & magic-byte scanner for uploaded media files.
 * Stops renamed executables, polyglot PHP/JS/HTML payloads, and MIME spoofing.
 */
export function scanUploadPayload(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): UploadScanResult {
  if (!buffer || buffer.length === 0) {
    return { safe: false, threatType: 'EMPTY_PAYLOAD', reason: 'Empty file upload rejected.' };
  }

  // 1. Check suspicious double extensions (e.g. avatar.php.jpg, shell.exe.png)
  if (/\.(?:php\d*|phtml|exe|dll|bat|cmd|sh|js|jsp|asp|aspx|svg)\./i.test(fileName || '')) {
    return {
      safe: false,
      threatType: 'DOUBLE_EXTENSION_EXPLOIT',
      reason: 'Blocked upload with suspicious double extension.',
    };
  }

  // 2. Verify binary magic bytes match declared MIME type
  if (!hasValidImageSignature(buffer, mimeType)) {
    return {
      safe: false,
      threatType: 'MIME_SIGNATURE_MISMATCH',
      reason: `File magic bytes do not match declared format (${mimeType}).`,
    };
  }

  // 3. Block Windows PE (MZ) or Linux ELF executables embedded at header
  if (startsWithBytes(buffer, [0x4d, 0x5a]) || startsWithBytes(buffer, [0x7f, 0x45, 0x4c, 0x46])) {
    return {
      safe: false,
      threatType: 'EXECUTABLE_BINARY',
      reason: 'Executable binary signature detected.',
    };
  }

  // 4. Inspect file text slices for embedded polyglot script/PHP/SVG payloads
  const sampleText = buffer.subarray(0, Math.min(buffer.length, 65536)).toString('latin1');
  if (/(?:<\?php|<script\b|<svg\b|<iframe\b|javascript:|onerror\s*=)/i.test(sampleText)) {
    return {
      safe: false,
      threatType: 'EMBEDDED_SCRIPT_PAYLOAD',
      reason: 'Malicious embedded script signature detected inside image payload.',
    };
  }

  return { safe: true };
}
