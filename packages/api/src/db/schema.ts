import {
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/*
 * Drizzle table definitions for the tables `repositories/` use. They mirror
 * the SQL in `drizzle/` and don't drive it: migrations stay hand-written
 * (`pnpm db:generate --custom`), so when a migration changes one of these
 * tables, update the definition here too. Tables that only Sequelize uses
 * are added as their domain moves (#158).
 *
 * Soft deletes (`deleted_at`) are not applied automatically like Sequelize's
 * `paranoid`; repositories filter `deleted_at IS NULL` themselves.
 */

const timestamps = {
  created_at: timestamp('created_at', { withTimezone: true }).notNull(),
  updated_at: timestamp('updated_at', { withTimezone: true }).notNull(),
};

export const board = pgTable('tb_board', {
  board_id: varchar('board_id', { length: 16 }).primaryKey(),
  board_name: varchar('board_name', { length: 32 }).notNull(),
  board_type: varchar('board_type', { length: 16 }),
  board_desc: text('board_desc'),
  menu: integer('menu'),
  order: integer('order'),
  lv_read: integer('lv_read'),
  lv_write: integer('lv_write'),
  lv_edit: integer('lv_edit'),
});

export const category = pgTable('tb_category', {
  category_id: varchar('category_id', { length: 16 }).primaryKey(),
  board_id: varchar('board_id', { length: 16 }).notNull(),
  category_name: varchar('category_name', { length: 32 }),
  category_color: varchar('category_color', { length: 8 }),
});

export const tag = pgTable('tb_tag', {
  tag_id: varchar('tag_id', { length: 16 }).primaryKey(),
  board_id: varchar('board_id', { length: 16 }).notNull(),
  tag_name: varchar('tag_name', { length: 32 }),
  tag_type: varchar('tag_type', { length: 8 }),
});

/**
 * `tb_user`, without `password`. Only the columns in `authorJson`
 * (`repositories/user.repository.ts`) are safe to show to every member.
 */
export const user = pgTable('tb_user', {
  user_id: serial('user_id').primaryKey(),
  user_uuid: uuid('user_uuid'),
  /** The login id. */
  id: varchar('id', { length: 16 }).notNull(),
  /** The bcrypt hash. Never select it into a response. */
  password: varchar('password', { length: 64 }),
  username: varchar('username', { length: 16 }),
  aaa_no: varchar('aaa_no', { length: 16 }),
  nickname: varchar('nickname', { length: 16 }),
  col_no: varchar('col_no', { length: 8 }),
  major: varchar('major', { length: 32 }),
  /** Encrypted with `utils/encryption.ts`; legacy rows may be plain. */
  email: varchar('email', { length: 512 }),
  /** `hashEmail` of the email, to look it up. Never select it into a response. */
  email_hash: varchar('email_hash', { length: 64 }),
  /** Encrypted with `utils/encryption.ts`; legacy rows may be plain. */
  mobile: varchar('mobile', { length: 255 }),
  introduction: text('introduction'),
  grade: integer('grade'),
  level: integer('level'),
  /** @deprecated Use `profile_url`. */
  profile_path: varchar('profile_path', { length: 256 }),
  profile_url: varchar('profile_url', { length: 256 }),
  login_at: timestamp('login_at', { withTimezone: true }),
  /** When the member agreed that 임원진 may read their mobile number. */
  privacy_agreed_at: timestamp('privacy_agreed_at', { withTimezone: true }),
  ...timestamps,
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
});

export const content = pgTable('tb_content', {
  content_id: serial('content_id').primaryKey(),
  content_uuid: uuid('content_uuid'),
  author_id: integer('author_id').notNull(),
  board_id: varchar('board_id', { length: 16 }),
  category_id: varchar('category_id', { length: 16 }),
  type: varchar('type', { length: 16 }),
  title: varchar('title', { length: 128 }),
  text: text('text'),
  view_num: integer('view_num').default(0),
  comment_num: integer('comment_num').default(0),
  like_num: integer('like_num').default(0),
  ...timestamps,
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
  parent_id: integer('parent_id'),
});

export const post = pgTable('tb_post', {
  content_id: integer('content_id').primaryKey(),
});

export const document = pgTable('tb_document', {
  content_id: integer('content_id').primaryKey(),
  generation: integer('generation'),
});

export const attachedFile = pgTable('tb_file', {
  file_id: serial('file_id').primaryKey(),
  parent_id: integer('parent_id').notNull(),
  original_name: varchar('original_name', { length: 256 }),
  /** @deprecated Old local paths; newer files only have `file_url`. */
  file_path: varchar('file_path', { length: 256 }),
  file_url: varchar('file_url', { length: 256 }),
  file_type: varchar('file_type', { length: 16 }),
  download_count: integer('download_count').default(0),
  ...timestamps,
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
});

export const album = pgTable('tb_album', {
  content_id: integer('content_id').primaryKey(),
  is_private: boolean('is_private'),
  /** The cover photo's content id. */
  tn_photo_id: integer('tn_photo_id'),
});

/** `album_id` is left out: it is a legacy column, the album is `parent_id`. */
export const photo = pgTable('tb_photo', {
  content_id: integer('content_id').primaryKey(),
  /** @deprecated Old local paths; newer photos only have `img_url`. */
  file_path: varchar('file_path', { length: 256 }),
  /** @deprecated Old local paths; newer photos only have `thumbnail_url`. */
  thumbnail_path: varchar('thumbnail_path', { length: 256 }),
  img_url: varchar('img_url', { length: 256 }).notNull(),
  thumbnail_url: varchar('thumbnail_url', { length: 256 }).notNull(),
  location: varchar('location', { length: 256 }),
  camera: varchar('camera', { length: 256 }),
  lens: varchar('lens', { length: 256 }),
  exposure_time: varchar('exposure_time', { length: 256 }),
  focal_length: varchar('focal_length', { length: 64 }),
  f_stop: varchar('f_stop', { length: 64 }),
  iso: varchar('iso', { length: 64 }),
  date: timestamp('date', { withTimezone: true }),
});

export const exhibition = pgTable('tb_exhibition', {
  content_id: integer('content_id').primaryKey(),
  exhibition_no: integer('exhibition_no'),
  slogan: varchar('slogan', { length: 64 }),
  date_start: timestamp('date_start', { withTimezone: true }),
  date_end: timestamp('date_end', { withTimezone: true }),
  place: varchar('place', { length: 64 }),
  /** @deprecated Holds the same URL as `poster_url` for new posters. */
  poster_path: varchar('poster_path', { length: 256 }),
  /** @deprecated Holds the same URL as `poster_thumbnail_url` for new posters. */
  poster_thumbnail_path: varchar('poster_thumbnail_path', { length: 256 }),
  poster_url: varchar('poster_url', { length: 256 }),
  poster_thumbnail_url: varchar('poster_thumbnail_url', { length: 256 }),
});

/** `exhibition_id` is a legacy column; the exhibition is `parent_id`. */
export const exhibitPhoto = pgTable('tb_exhibit_photo', {
  content_id: integer('content_id').primaryKey(),
  exhibition_id: integer('exhibition_id'),
  order: integer('order'),
  photographer_id: integer('photographer_id'),
  photographer_alt: varchar('photographer_alt', { length: 32 }),
  /** @deprecated Holds the same URL as `img_url` for new photos. */
  file_path: varchar('file_path', { length: 256 }),
  /** @deprecated Holds the same URL as `thumbnail_url` for new photos. */
  thumbnail_path: varchar('thumbnail_path', { length: 256 }),
  location: varchar('location', { length: 256 }),
  camera: varchar('camera', { length: 256 }),
  lens: varchar('lens', { length: 256 }),
  exposure_time: varchar('exposure_time', { length: 256 }),
  focal_length: varchar('focal_length', { length: 32 }),
  f_stop: varchar('f_stop', { length: 8 }),
  iso: varchar('iso', { length: 8 }),
  date: timestamp('date', { withTimezone: true }),
  img_url: varchar('img_url', { length: 256 }),
  thumbnail_url: varchar('thumbnail_url', { length: 256 }),
});

export const contentTag = pgTable(
  'tb_content_tag',
  {
    content_id: integer('content_id').notNull(),
    tag_id: varchar('tag_id', { length: 16 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.content_id, t.tag_id] })],
);

export const comment = pgTable('tb_comment', {
  comment_id: serial('comment_id').primaryKey(),
  comment_uuid: uuid('comment_uuid'),
  parent_id: integer('parent_id').notNull(),
  author_id: integer('author_id').notNull(),
  text: text('text'),
  like_num: integer('like_num').default(0),
  ...timestamps,
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
  parent_comment_id: integer('parent_comment_id'),
});

export const contentLike = pgTable(
  'tb_content_like',
  {
    content_id: integer('content_id').notNull(),
    user_id: integer('user_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.content_id, t.user_id] })],
);

export const commentLike = pgTable(
  'tb_comment_like',
  {
    comment_id: integer('comment_id').notNull(),
    user_id: integer('user_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.comment_id, t.user_id] })],
);

export const equipmentCategory = pgTable('tb_equipment_category', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 256 }),
  ...timestamps,
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
});

export const equipment = pgTable('tb_equipment', {
  id: serial('id').primaryKey(),
  category_id: integer('category_id'),
  name: varchar('name', { length: 256 }),
  nickname: varchar('nickname', { length: 256 }),
  description: text('description'),
  location: varchar('location', { length: 64 }),
  maker: varchar('maker', { length: 64 }),
  /** `enums/equipmentStatusEnum.ts`. */
  status: varchar('status', { length: 16 }),
  /** `enums/equipmentRentEnum.ts`; kept in step with the status and rents. */
  rent_status: varchar('rent_status', { length: 16 }).default('RENTABLE'),
  img_path: varchar('img_path', { length: 256 }),
  ...timestamps,
  deleted_at: timestamp('deleted_at', { withTimezone: true }),
});

export const rent = pgTable('tb_rent', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull(),
  equipment_id: integer('equipment_id').notNull(),
  start_date: timestamp('start_date', { withTimezone: true }).notNull(),
  end_date: timestamp('end_date', { withTimezone: true }),
  returned: boolean('returned').default(false),
});

export const rentReturn = pgTable('tb_rent_return', {
  rent_id: integer('rent_id').primaryKey(),
  photo_path: varchar('photo_path', { length: 256 }),
  return_date: timestamp('return_date', { withTimezone: true }),
  /** `enums/penaltyStatusEnum.ts`. */
  penalty_status: varchar('penalty_status', { length: 16 }),
});

/** One row per recorded login (at most one an hour, see `auth.service`). */
export const statsLogin = pgTable(
  'tb_stats_login',
  {
    user_id: integer('user_id').notNull(),
    login_at: timestamp('login_at', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.user_id, t.login_at] })],
);

/** One officer role of a generation, such as 관측부장 and who held it. */
export type OfficerRole = { role: string; names: string[] };

/**
 * 역대 임원진: one row per 기수 (a 기수 is one semester). 회장 is required,
 * so it has its own column; the other roles are in display order.
 */
export const officerGeneration = pgTable('tb_officer_generation', {
  generation: integer('generation').primaryKey(),
  president: varchar('president', { length: 32 }).notNull(),
  /** The 회장's account; null for the 기수 imported from the old site. */
  president_user_id: integer('president_user_id'),
  roles: jsonb('roles').$type<OfficerRole[]>().notNull().default([]),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/** Why a member's grade changed (`tb_grade_log.reason`). */
export type GradeChangeReason =
  /** A member of grade 1–6 changed it, alone or with others. */
  | 'manual'
  /** 회기 넘기기. */
  | 'handover'
  /** The member gave a club number on their own profile (9 → 8). */
  | 'profile';

/**
 * Every change of a member's grade. `batch_id` groups the rows of one
 * change of many members (a bulk change, 회기 넘기기).
 */
export const gradeLog = pgTable('tb_grade_log', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull(),
  /** Who made the change; null when no member did. */
  changed_by: integer('changed_by'),
  from_grade: integer('from_grade'),
  to_grade: integer('to_grade').notNull(),
  reason: varchar('reason', { length: 16 })
    .$type<GradeChangeReason>()
    .notNull(),
  batch_id: uuid('batch_id'),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Every read of a member's mobile number by 임원진: whose (`user_id`), by
 * whom (`viewed_by`, null when that row is gone) and when.
 */
export const contactViewLog = pgTable('tb_contact_view_log', {
  id: serial('id').primaryKey(),
  user_id: integer('user_id').notNull(),
  viewed_by: integer('viewed_by'),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * The codes mailed on signup (`services/emailVerification.service.ts`), as
 * hashes only. `token_hash` and `verified_at` are set by the right code.
 */
export const emailVerification = pgTable('tb_email_verification', {
  id: serial('id').primaryKey(),
  email_hash: varchar('email_hash', { length: 64 }).notNull(),
  code_hash: varchar('code_hash', { length: 64 }).notNull(),
  wrong_attempts: integer('wrong_attempts').notNull().default(0),
  token_hash: varchar('token_hash', { length: 64 }),
  verified_at: timestamp('verified_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true }).notNull(),
});

/**
 * A 확인 요청 for the server costs a member paid back. `confirmed_at` is null
 * until 운영진 confirm it. Nobody requested or confirmed the ones brought
 * over from the old sheet.
 */
export const serverCostSettlement = pgTable('tb_server_cost_settlement', {
  id: serial('id').primaryKey(),
  /** The 기수 that paid. */
  generation: integer('generation'),
  requested_by: integer('requested_by'),
  requested_at: timestamp('requested_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  confirmed_by: integer('confirmed_by'),
  confirmed_at: timestamp('confirmed_at', { withTimezone: true }),
});

/** One month's server cost, unsettled while `settlement_id` is null. */
export const serverCost = pgTable('tb_server_cost', {
  /** `YYYY-MM` */
  month: varchar('month', { length: 7 }).primaryKey(),
  /** In won. */
  amount: integer('amount').notNull(),
  note: varchar('note', { length: 200 }),
  settlement_id: integer('settlement_id'),
});
