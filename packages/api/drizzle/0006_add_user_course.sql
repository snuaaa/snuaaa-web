-- Custom SQL migration file, put your code below! --
-- The course a new member is in, from the freshman join form: 학부, 대학원
-- or 기타 (exchange students and the like). Null for members who joined
-- another way.
ALTER TABLE tb_user ADD COLUMN IF NOT EXISTS course varchar(16);
