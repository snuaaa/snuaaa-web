import * as users from '../repositories/user.repository';
import { encrypt, hashEmail } from '../utils/encryption';

const BATCH_SIZE = 500;

/** Runs `encryptRow` on every row `list` answers, a batch at a time. */
async function encryptAll<Row>(
  list: (limit: number) => Promise<Row[]>,
  encryptRow: (row: Row) => Promise<void>,
) {
  let encrypted = 0;
  for (;;) {
    const rows = await list(BATCH_SIZE);
    for (const row of rows) {
      await encryptRow(row);
      encrypted += 1;
    }
    if (rows.length < BATCH_SIZE) {
      return encrypted;
    }
  }
}

/**
 * Encrypts the mobile numbers still stored as plain text (from before
 * encryption), a batch at a time. Runs on startup after the migrations; it
 * does nothing once every number is encrypted. A number changed meanwhile
 * is skipped and picked up on the next run. Answers how many it encrypted.
 */
export function encryptPlainMobiles() {
  return encryptAll(users.listPlainMobiles, async (row) => {
    if (row.mobile) {
      await users.replaceMobile(row.user_id, row.mobile, encrypt(row.mobile));
    }
  });
}

/**
 * Encrypts the emails still stored as plain text and stores their hash, the
 * same way as `encryptPlainMobiles`. Answers how many it encrypted.
 */
export function encryptPlainEmails() {
  return encryptAll(users.listPlainEmails, async (row) => {
    if (row.email) {
      await users.replaceEmail(row.user_id, row.email, {
        email: encrypt(row.email),
        email_hash: hashEmail(row.email),
      });
    }
  });
}
