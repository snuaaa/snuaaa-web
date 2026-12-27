// [LOAD PACKAGES]
import './instrument';
import { createServer } from 'http';
import * as Sentry from '@sentry/node';
import app from './app';
import { runMigrations } from './db/migrate';
import { encryptPlainEmails, encryptPlainMobiles } from './db/encryptContacts';
import { startServerCostSync } from './services/serverCostSync.service';
import { assertEncryptionKey } from './utils/encryption';

// [CONFIGURE SERVER PORT]
const port = process.env.PORT || 8080;

// [RUN SERVER]
// Check the encryption key and bring the DB up to date (schema, then the
// contact details still stored as plain text) before serving any request.
Promise.resolve()
  .then(assertEncryptionKey)
  .then(runMigrations)
  .then(async () => {
    const mobiles = await encryptPlainMobiles();
    const emails = await encryptPlainEmails();
    if (mobiles + emails > 0) {
      console.log(`Encrypted ${mobiles} plain mobiles, ${emails} plain emails`);
    }
    createServer(app).listen(port, () =>
      console.log(`Server listening on port ${port}`),
    );
    void startServerCostSync();
  })
  .catch(async (e) => {
    console.error('Failed to start the server >> ', e);
    Sentry.captureException(e);
    await Sentry.flush(2000);
    process.exit(1);
  });
