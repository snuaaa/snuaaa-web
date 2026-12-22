-- Custom SQL migration file, put your code below! --
-- The email is stored encrypted (utils/encryption.ts), which is longer than
-- the 64 characters the plain email needed.
ALTER TABLE tb_user ALTER COLUMN email TYPE varchar(512);
--> statement-breakpoint
-- A keyed hash of the email (`hashEmail`), to find a member by email.
-- The API fills it on startup for the members who have an email
-- (db/encryptContacts.ts). Not unique: members who joined earlier may share
-- an email.
ALTER TABLE tb_user ADD COLUMN email_hash varchar(64);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_user_email_hash_idx ON tb_user (email_hash);
