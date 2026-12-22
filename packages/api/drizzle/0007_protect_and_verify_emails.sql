-- Custom SQL migration file, put your code below! --
-- The email is stored encrypted (utils/encryption.ts), which is longer than
-- the 64 characters the plain email needed.
ALTER TABLE tb_user ALTER COLUMN email TYPE varchar(512);
--> statement-breakpoint
-- A keyed hash of the email (`hashEmail`), to find a member by email and to
-- refuse a second account with it. The API fills it on startup for the
-- members who have an email (db/encryptContacts.ts). Not unique: members
-- from before the check may share an email, so the services check it under
-- a lock (`lockEmail`).
ALTER TABLE tb_user ADD COLUMN email_hash varchar(64);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_user_email_hash_idx ON tb_user (email_hash);
--> statement-breakpoint
-- The codes mailed on signup to check that the email is theirs. Only hashes
-- are stored: of the email, of the code, and of the token the right code
-- gives, which the signup then uses up. Old rows are deleted when a new code
-- is sent.
CREATE TABLE IF NOT EXISTS tb_email_verification (
  id serial PRIMARY KEY,
  email_hash varchar(64) NOT NULL,
  code_hash varchar(64) NOT NULL,
  wrong_attempts integer NOT NULL DEFAULT 0,
  token_hash varchar(64),
  verified_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_email_verification_email_hash_idx
  ON tb_email_verification (email_hash, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_email_verification_created_at_idx
  ON tb_email_verification (created_at);
