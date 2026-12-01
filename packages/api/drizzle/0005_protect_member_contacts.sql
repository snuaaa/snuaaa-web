-- Custom SQL migration file, put your code below! --
-- The mobile number is stored encrypted (utils/encryption.ts), which is
-- longer than the 16 characters the plain number needed.
ALTER TABLE tb_user ALTER COLUMN mobile TYPE varchar(255);
--> statement-breakpoint
-- When the member agreed, on signup, that 임원진 may read their mobile
-- number to reach them. Null for members who joined before the consent.
ALTER TABLE tb_user ADD COLUMN IF NOT EXISTS privacy_agreed_at timestamp with time zone;
--> statement-breakpoint
-- A member who leaves loses their contact details; clear those of the
-- members who already left.
UPDATE tb_user SET mobile = NULL, email = NULL
  WHERE deleted_at IS NOT NULL AND (mobile IS NOT NULL OR email IS NOT NULL);
--> statement-breakpoint
-- Every time a member's contact details were shown to a staff member.
CREATE TABLE IF NOT EXISTS tb_contact_view_log (
  id serial PRIMARY KEY,
  viewer_id integer REFERENCES tb_user (user_id) ON DELETE SET NULL,
  user_id integer NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_contact_view_log_user_id_idx
  ON tb_contact_view_log (user_id, created_at DESC);
