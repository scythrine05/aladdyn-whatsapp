import crypto from 'crypto';

// Simple AES-256-GCM encryption/decryption helpers
// Requires ENCRYPTION_KEY (32 bytes base64 or hex). In prod, rotate keys and use a KMS.
const ALGO = 'aes-256-gcm';
const IV_LEN = 12; // GCM standard

function getKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  if (!key) throw new Error('ENCRYPTION_KEY is not set');
  // Accept base64 or hex; fallback to utf8 (dev only)
  if (/^[A-Fa-f0-9]{64}$/.test(key)) return Buffer.from(key, 'hex');
  if (/^[A-Za-z0-9+/=]+$/.test(key)) {
    try { return Buffer.from(key, 'base64'); } catch {}
  }
  // Dev fallback (NOT for production)
  const buf = Buffer.alloc(32);
  buf.write(key);
  return buf;
}

export function encrypt(text: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Return iv:tag:ciphertext (base64)
  return [iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

export function decrypt(payload: string): string {
  const key = getKey();
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivB64, tagB64, dataB64] = parts as [string, string, string];
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  const dec = Buffer.concat([decipher.update(data), decipher.final()]);
  return dec.toString('utf8');
}

export function maybeEncrypt(value?: string | null): string | undefined {
  if (value === undefined || value === null) return undefined;
  return encrypt(value);
}

export function maybeDecrypt(value?: string | null): string | undefined {
  if (!value) return undefined;
  try { return decrypt(value); } catch {
    // if value wasn't encrypted, return as-is (dev convenience)
    return value;
  }
}
