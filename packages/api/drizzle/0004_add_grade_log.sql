-- Custom SQL migration file, put your code below! --
-- Every change of a member's grade: who changed it, from what to what, and
-- why. `changed_by` is null when no member made the change. `batch_id`
-- groups the rows of one change of many members (a bulk change, 회기
-- 넘기기), so they can be shown and undone together.
CREATE TABLE IF NOT EXISTS tb_grade_log (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES tb_user (user_id) ON DELETE CASCADE,
  changed_by integer REFERENCES tb_user (user_id) ON DELETE SET NULL,
  from_grade integer,
  to_grade integer NOT NULL,
  reason varchar(16) NOT NULL,
  batch_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_grade_log_user_id_idx
  ON tb_grade_log (user_id, created_at DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_grade_log_created_at_idx
  ON tb_grade_log (created_at DESC);
