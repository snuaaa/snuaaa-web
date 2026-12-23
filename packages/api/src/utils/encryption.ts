import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
} from 'crypto';

/*
 * Reversible encryption of personal data at rest (a member's mobile number
 * and email), with AES-256-GCM. The key is `PII_ENCRYPTION_KEY`: 32 random bytes in
 * base64 (`openssl rand -base64 32`). Losing it loses every encrypted
 * value, so keep a copy outside the server.
 *
 * A stored value is `v1:<iv>:<tag>:<ciphertext>`, each part base64. The
 * version names the key, so a new key can be added as `v2` and the old rows
 * re-encrypted later. A value without the prefix is legacy plain text,
 * stored before encryption; `encryptPlainMobiles` and
 * `encryptPlainEmails` (db/encryptContacts.ts) encrypt those on startup.
 *
 * An encrypted value can't be searched, so an email also gets a keyed hash
 * (`hashEmail`). Its key comes from the same `PII_ENCRYPTION_KEY`.
 */

const ALGORITHM = 'aes-256-gcm';
const VERSION = 'v1';
const IV_BYTES = 12;

function key() {
  const encoded = process.env.PII_ENCRYPTION_KEY;
  if (!encoded) {
    throw new Error('PII_ENCRYPTION_KEY is not set');
  }
  const decoded = Buffer.from(encoded, 'base64');
  if (decoded.length !== 32) {
    throw new Error('PII_ENCRYPTION_KEY must be 32 bytes in base64');
  }
  return decoded;
}

/** Throws unless `PII_ENCRYPTION_KEY` is a usable key. */
export function assertEncryptionKey() {
  key();
}

/** Whether the stored value is encrypted (not legacy plain text). */
export const isEncrypted = (stored: string) => stored.startsWith(`${VERSION}:`);

/** Encrypts the text; null, undefined and '' stay as they are. */
export function encrypt<T extends string | null | undefined>(plain: T): T {
  if (!plain) {
    return plain;
  }
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plain, 'utf8'),
    cipher.final(),
  ]);
  return [
    VERSION,
    iv.toString('base64'),
    cipher.getAuthTag().toString('base64'),
    ciphertext.toString('base64'),
  ].join(':') as T;
}

/**
 * Decrypts a stored value. Legacy plain text comes back as it is; null,
 * undefined and '' stay. Throws when the value was tampered with or the
 * key is wrong.
 */
export function decrypt<T extends string | null | undefined>(stored: T): T {
  if (!stored || !isEncrypted(stored)) {
    return stored;
  }
  const [, iv, tag, ciphertext] = stored.split(':');
  const decipher = createDecipheriv(
    ALGORITHM,
    key(),
    Buffer.from(iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8') as T;
}

/** HMAC-SHA256 in hex, with a key of its own for each purpose. */
function keyedHash(purpose: string, text: string) {
  const purposeKey = Buffer.from(hkdfSync('sha256', key(), '', purpose, 32));
  return createHmac('sha256', purposeKey).update(text).digest('hex');
}

/**
 * A hash of the email that is the same whatever its case, to find a member
 * by email. Without the key nobody can check guesses against it.
 */
export function hashEmail(email: string) {
  return keyedHash('email', email.trim().toLowerCase());
}

/** A hash of a signup code mailed to the email. */
export function hashEmailCode(email: string, code: string) {
  return keyedHash('email-code', `${email.trim().toLowerCase()}:${code}`);
}
