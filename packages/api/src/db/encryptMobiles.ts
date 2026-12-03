import * as users from '../repositories/user.repository';
import { encrypt } from '../utils/encryption';

const BATCH_SIZE = 500;

/**
 * Encrypts the mobile numbers still stored as plain text (from before
 * encryption), a batch at a time. Runs on startup after the migrations; it
 * does nothing once every number is encrypted. A number changed meanwhile
 * is skipped and picked up on the next run. Answers how many it encrypted.
 */
export async function encryptPlainMobiles() {
  let encrypted = 0;
  for (;;) {
    const rows = await users.listPlainMobiles(BATCH_SIZE);
    for (const row of rows) {
      if (row.mobile) {
        await users.replaceMobile(row.user_id, row.mobile, encrypt(row.mobile));
        encrypted += 1;
      }
    }
    if (rows.length < BATCH_SIZE) {
      return encrypted;
    }
  }
}
