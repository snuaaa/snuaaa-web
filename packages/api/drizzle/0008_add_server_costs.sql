-- Custom SQL migration file, put your code below! --
-- 서버 비용, one row a month, and the 정산 that pays them back. A cost
-- without a settlement is unsettled. A settlement is a member's 확인 요청 for
-- the costs they paid back; `confirmed_at` is null until 운영진 confirm it.
-- `requested_by` and `confirmed_by` are null for the ones brought over from
-- the old sheet, or when that member's row is gone.
CREATE TABLE IF NOT EXISTS tb_server_cost_settlement (
  id serial PRIMARY KEY,
  generation integer,
  requested_by integer REFERENCES tb_user (user_id) ON DELETE SET NULL,
  requested_at timestamp with time zone NOT NULL DEFAULT now(),
  confirmed_by integer REFERENCES tb_user (user_id) ON DELETE SET NULL,
  confirmed_at timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tb_server_cost (
  month varchar(7) PRIMARY KEY CHECK (month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  amount integer NOT NULL CHECK (amount >= 0),
  note varchar(200),
  settlement_id integer REFERENCES tb_server_cost_settlement (id) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tb_server_cost_settlement_id_idx
  ON tb_server_cost (settlement_id);
