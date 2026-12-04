-- Custom SQL migration file, put your code below! --
-- The mobile number is stored encrypted (utils/encryption.ts), which is
-- longer than the 16 characters the plain number needed.
ALTER TABLE tb_user ALTER COLUMN mobile TYPE varchar(255);
--> statement-breakpoint
-- When the member agreed, on signup, that 임원진 may read their mobile
-- number to reach them. Null for members who joined before the consent.
-- No `IF NOT EXISTS`: the dev server (and maybe prod) runs PostgreSQL before 9.6,
-- which doesn't accept it on ADD COLUMN.
ALTER TABLE tb_user ADD COLUMN privacy_agreed_at timestamp with time zone;
--> statement-breakpoint
-- A member who leaves loses their contact details; clear those of the
-- members who already left.
UPDATE tb_user SET mobile = NULL, email = NULL
  WHERE deleted_at IS NOT NULL AND (mobile IS NOT NULL OR email IS NOT NULL);
