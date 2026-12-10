-- Custom SQL migration file, put your code below! --
-- Every time a member of 임원진 read a member's mobile number
-- (`GET /api/user/:user_uuid/contact`): whose, by whom, and when, so the
-- club can answer who looked at a number. `viewed_by` is null when the
-- viewer's row is gone.
CREATE TABLE IF NOT EXISTS tb_contact_view_log (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  viewed_by integer REFERENCES tb_user (user_id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_contact_view_log_user_id_idx
  ON tb_contact_view_log (user_id, created_at DESC);
