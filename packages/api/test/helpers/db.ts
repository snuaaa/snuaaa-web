import { pool, query } from './sql';
import type { User } from './factories';

/*
 * Reads and changes to the test database that tests need beyond the
 * factories. Test files call these instead of writing SQL, so the SQL (and
 * the table layout it depends on) stays in `test/helpers/`.
 */

/** Empties every table, so each test starts from an empty database. */
export async function resetDb() {
  const tables = await query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
  );
  if (tables.length === 0) {
    return;
  }
  const names = tables.map((t) => `public."${t.tablename}"`).join(', ');
  await query(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
}

/** The user's grade as stored now. */
export async function gradeOf(user: Pick<User, 'user_id'>) {
  const [row] = await query<{ grade: number }>(
    'SELECT grade FROM tb_user WHERE user_id = $1',
    [user.user_id],
  );
  return row.grade;
}

/** The profile fields a member edits on the profile page, as stored now. */
export async function profileOf(user: Pick<User, 'user_id'>) {
  const [row] = await query<Record<string, unknown>>(
    `SELECT username, nickname, aaa_no, col_no, major, email, mobile,
            introduction, grade, level, profile_path, profile_url
       FROM tb_user WHERE user_id = $1`,
    [user.user_id],
  );
  return row;
}

/** Removes the user's row, as if the account were gone for good. */
export async function deleteUser(user: Pick<User, 'user_id'>) {
  await query('DELETE FROM tb_user WHERE user_id = $1', [user.user_id]);
}

/** When the user left (`deleted_at`), or null; undefined when the row is gone. */
export async function deletedAtOf(user: Pick<User, 'user_id'>) {
  const [row] = await query<{ deleted_at: Date | null }>(
    'SELECT deleted_at FROM tb_user WHERE user_id = $1',
    [user.user_id],
  );
  return row?.deleted_at;
}

/**
 * The user's last login (`login_at`), their row's `updated_at`, and the
 * logins recorded in `tb_stats_login`, oldest first.
 */
export async function loginHistoryOf(user: Pick<User, 'user_id'>) {
  const [row] = await query<{ login_at: Date | null; updated_at: Date }>(
    'SELECT login_at, updated_at FROM tb_user WHERE user_id = $1',
    [user.user_id],
  );
  const stats = await query<{ login_at: Date }>(
    'SELECT login_at FROM tb_stats_login WHERE user_id = $1 ORDER BY login_at',
    [user.user_id],
  );
  return { ...row, stats: stats.map((stat) => stat.login_at) };
}

/** The (not deleted) users with the login id, without their password. */
export async function usersWithLoginId(id: string) {
  return query<Record<string, unknown>>(
    `SELECT user_id, user_uuid, id, username, nickname, aaa_no, col_no, major,
            email, mobile, introduction, grade, level, profile_path,
            profile_url, login_at, created_at, updated_at, deleted_at,
            password IS NOT NULL AS has_password
       FROM tb_user WHERE id = $1 AND deleted_at IS NULL ORDER BY user_id`,
    [id],
  );
}

/** Soft-deletes the user, like leaving the club (`DELETE /api/userinfo`). */
export async function softDeleteUser(user: Pick<User, 'user_id'>) {
  await query('UPDATE tb_user SET deleted_at = now() WHERE user_id = $1', [
    user.user_id,
  ]);
}

/** Counts `tb_content` rows matching every given column, deleted ones included. */
export async function countContents(where: {
  board_id?: string;
  type?: string;
  parent_id?: number;
}) {
  const conditions = Object.keys(where).map((c, i) => `"${c}" = $${i + 1}`);
  const [row] = await query<{ count: string }>(
    'SELECT count(*) FROM tb_content' +
      (conditions.length ? ` WHERE ${conditions.join(' AND ')}` : ''),
    Object.values(where),
  );
  return Number(row.count);
}

/**
 * Runs `fn` while the table is renamed, so any query on it fails the way a
 * broken DB would, whatever ORM runs it. The name is restored afterwards.
 */
export async function withTableMissing<T>(
  table: string,
  fn: () => PromiseLike<T>,
) {
  await query(`ALTER TABLE public.${table} RENAME TO ${table}_missing`);
  try {
    return await fn();
  } finally {
    await query(`ALTER TABLE public.${table}_missing RENAME TO ${table}`);
  }
}

/** The content's stored counters, or undefined when the row is gone. */
export async function contentCounters(contentId: number) {
  const [row] = await query<{ comment_num: number; like_num: number }>(
    'SELECT comment_num, like_num FROM tb_content WHERE content_id = $1',
    [contentId],
  );
  return row;
}

/** The content's stored row, or undefined when it is gone for good. */
export async function contentState(contentId: number) {
  const [row] = await query<{
    type: string;
    author_id: number;
    board_id: string;
    category_id: string | null;
    title: string | null;
    text: string | null;
    view_num: number;
    comment_num: number;
    like_num: number;
    updated_at: Date;
    deleted_at: Date | null;
  }>(
    `SELECT type, author_id, board_id, category_id, title, text, view_num,
            comment_num, like_num, updated_at, deleted_at
       FROM tb_content WHERE content_id = $1`,
    [contentId],
  );
  return row;
}

/** Whether the content has its `tb_post` detail row. */
export async function hasPostRow(contentId: number) {
  const rows = await query('SELECT 1 FROM tb_post WHERE content_id = $1', [
    contentId,
  ]);
  return rows.length > 0;
}

/** The content's `tb_document` row, or undefined when there is none. */
export async function documentRow(contentId: number) {
  const [row] = await query<{ generation: number | null }>(
    'SELECT generation FROM tb_document WHERE content_id = $1',
    [contentId],
  );
  return row;
}

/** The content's `tb_album` row, or undefined when there is none. */
export async function albumRow(contentId: number) {
  const [row] = await query<{
    is_private: boolean | null;
    tn_photo_id: number | null;
  }>('SELECT is_private, tn_photo_id FROM tb_album WHERE content_id = $1', [
    contentId,
  ]);
  return row;
}

/** The content's `tb_photo` row, or undefined when there is none. */
export async function photoRow(contentId: number) {
  const [row] = await query(
    `SELECT img_url, thumbnail_url, location, camera, lens, exposure_time,
            focal_length, f_stop, iso, date
       FROM tb_photo WHERE content_id = $1`,
    [contentId],
  );
  return row;
}

/** The content's `tb_exhibition` row, or undefined when there is none. */
export async function exhibitionRow(contentId: number) {
  const [row] = await query(
    `SELECT exhibition_no, slogan, date_start, date_end, place, poster_path,
            poster_thumbnail_path, poster_url, poster_thumbnail_url
       FROM tb_exhibition WHERE content_id = $1`,
    [contentId],
  );
  return row;
}

/** The content's `tb_exhibit_photo` row, or undefined when there is none. */
export async function exhibitPhotoRow(contentId: number) {
  const [row] = await query(
    `SELECT exhibition_id, "order", photographer_id, photographer_alt,
            file_path, thumbnail_path, img_url, thumbnail_url, location,
            camera, lens, exposure_time, focal_length, f_stop, iso, date
       FROM tb_exhibit_photo WHERE content_id = $1`,
    [contentId],
  );
  return row;
}

/** The files attached to the content, by id, deleted ones included. */
export async function attachedFileRows(contentId: number) {
  return query<{
    file_id: number;
    original_name: string | null;
    file_path: string | null;
    file_url: string | null;
    file_type: string | null;
    download_count: number | null;
    deleted_at: Date | null;
  }>(
    `SELECT file_id, original_name, file_path, file_url, file_type,
            download_count, deleted_at
       FROM tb_file WHERE parent_id = $1 ORDER BY file_id`,
    [contentId],
  );
}

/** The equipment's row, deleted or not, or undefined when there is none. */
export async function equipmentRow(id: number) {
  const [row] = await query(
    `SELECT id, category_id, name, nickname, description, location, maker,
            status, rent_status, img_path, created_at, updated_at, deleted_at
       FROM tb_equipment WHERE id = $1`,
    [id],
  );
  return row;
}

/** Every equipment row, by id, deleted ones included. */
export async function equipmentRows() {
  return query(
    `SELECT id, category_id, name, nickname, description, location, maker,
            status, rent_status, img_path, deleted_at
       FROM tb_equipment ORDER BY id`,
  );
}

/** Every rent of the equipment, oldest first, with its return (or nulls). */
export async function rentsOf(equipmentId: number) {
  return query<{
    id: number;
    user_id: number;
    start_date: Date;
    end_date: Date | null;
    returned: boolean;
    photo_path: string | null;
    return_date: Date | null;
    penalty_status: string | null;
  }>(
    `SELECT r.id, r.user_id, r.start_date, r.end_date, r.returned,
            rr.photo_path, rr.return_date, rr.penalty_status
       FROM tb_rent r LEFT JOIN tb_rent_return rr ON rr.rent_id = r.id
      WHERE r.equipment_id = $1 ORDER BY r.id`,
    [equipmentId],
  );
}

/** The rent's penalty status, or undefined when it has no return. */
export async function penaltyStatusOf(rentId: number) {
  const [row] = await query<{ penalty_status: string }>(
    'SELECT penalty_status FROM tb_rent_return WHERE rent_id = $1',
    [rentId],
  );
  return row?.penalty_status;
}

/** Every equipment category row, by id, deleted ones included. */
export async function equipmentCategoryRows() {
  return query<{ id: number; name: string; deleted_at: Date | null }>(
    'SELECT id, name, deleted_at FROM tb_equipment_category ORDER BY id',
  );
}

/** The board's contents, oldest first, deleted ones included. */
export async function boardContents(boardId: string) {
  return query<{
    content_id: number;
    content_uuid: string | null;
    type: string;
    author_id: number;
    title: string | null;
    text: string | null;
    category_id: string | null;
    deleted_at: Date | null;
  }>(
    `SELECT content_id, content_uuid, type, author_id, title, text,
            category_id, deleted_at
       FROM tb_content WHERE board_id = $1 ORDER BY content_id`,
    [boardId],
  );
}

/** The contents of the type in the parent, oldest first, deleted ones included. */
export async function childContents(parentId: number, type: string) {
  return query<{
    content_id: number;
    content_uuid: string | null;
    author_id: number;
    board_id: string;
    category_id: string | null;
    title: string | null;
    text: string | null;
    deleted_at: Date | null;
  }>(
    `SELECT content_id, content_uuid, author_id, board_id, category_id,
            title, text, deleted_at
       FROM tb_content WHERE type = $1 AND parent_id = $2
      ORDER BY content_id`,
    [type, parentId],
  );
}

/** The ids of the tags on the content, sorted. */
export async function contentTagIds(contentId: number) {
  const rows = await query<{ tag_id: string }>(
    'SELECT tag_id FROM tb_content_tag WHERE content_id = $1 ORDER BY tag_id',
    [contentId],
  );
  return rows.map((row) => row.tag_id);
}

/** The photo contents in the album, oldest first, deleted ones included. */
export async function photosInAlbum(albumId: number) {
  return query<{
    content_id: number;
    content_uuid: string | null;
    author_id: number;
    board_id: string;
    category_id: string | null;
    title: string | null;
    text: string | null;
    deleted_at: Date | null;
  }>(
    `SELECT content_id, content_uuid, author_id, board_id, category_id,
            title, text, deleted_at
       FROM tb_content WHERE type = 'PH' AND parent_id = $1
      ORDER BY content_id`,
    [albumId],
  );
}

/** The comment's text and whether it is soft-deleted. */
export async function commentState(commentId: number) {
  const [row] = await query<{ text: string; deleted_at: Date | null }>(
    'SELECT text, deleted_at FROM tb_comment WHERE comment_id = $1',
    [commentId],
  );
  return row && { text: row.text, deleted: row.deleted_at !== null };
}

/** Counts the content's comments, soft-deleted ones included. */
export async function countComments(contentId: number) {
  const [row] = await query<{ count: string }>(
    'SELECT count(*) FROM tb_comment WHERE parent_id = $1',
    [contentId],
  );
  return Number(row.count);
}

/** Whether a `tb_content_like` row exists for the pair. */
export async function hasContentLike(
  user: Pick<User, 'user_id'>,
  contentId: number,
) {
  const rows = await query(
    'SELECT 1 FROM tb_content_like WHERE content_id = $1 AND user_id = $2',
    [contentId, user.user_id],
  );
  return rows.length > 0;
}

/** Whether a `tb_comment_like` row exists for the pair. */
export async function hasCommentLike(
  user: Pick<User, 'user_id'>,
  commentId: number,
) {
  const rows = await query(
    'SELECT 1 FROM tb_comment_like WHERE comment_id = $1 AND user_id = $2',
    [commentId, user.user_id],
  );
  return rows.length > 0;
}

/**
 * Runs `fn` while every `operation` on the table raises an error, through a
 * trigger, so a request that writes there fails halfway, whatever ORM runs
 * it. Tests use it to check that the earlier writes of the request are rolled
 * back. The trigger is dropped afterwards.
 */
export async function withFailingWrites<T>(
  table: string,
  operation: 'INSERT' | 'UPDATE' | 'DELETE',
  fn: () => PromiseLike<T>,
) {
  await query(`
    CREATE OR REPLACE FUNCTION test_fail_write() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'write to % blocked by the test', TG_TABLE_NAME;
    END;
    $$ LANGUAGE plpgsql
  `);
  await query(
    `CREATE TRIGGER test_fail_write BEFORE ${operation} ON public.${table} ` +
      'FOR EACH ROW EXECUTE FUNCTION test_fail_write()',
  );
  try {
    return await fn();
  } finally {
    await query(`DROP TRIGGER test_fail_write ON public.${table}`);
  }
}

/**
 * Runs `fn` while another connection holds `SELECT ... FOR UPDATE` on the
 * rows matching `where`, as a slow concurrent request would. The lock is
 * released afterwards.
 */
export async function withRowsLocked<T>(
  table: string,
  where: Record<string, unknown>,
  fn: () => PromiseLike<T>,
) {
  const client = await pool.connect();
  const conditions = Object.keys(where).map(
    (column, index) => `"${column}" = $${index + 1}`,
  );
  try {
    await client.query('BEGIN');
    await client.query(
      `SELECT 1 FROM public.${table} WHERE ${conditions.join(' AND ')} ` +
        'FOR UPDATE',
      Object.values(where),
    );
    return await fn();
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

/**
 * Changes the user's grade in a transaction that stays open while `fn`
 * starts, and commits it a moment later, like a demotion that lands while
 * another request is deciding on the old grade. Answers what `fn` answers.
 */
export async function withGradeChangedDuring<T>(
  user: Pick<User, 'user_id'>,
  grade: number,
  fn: () => PromiseLike<T>,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE tb_user SET grade = $1 WHERE user_id = $2', [
      grade,
      user.user_id,
    ]);
    const result = Promise.resolve(fn());
    // Long enough for the request to reach the row, well within the lock
    // timeout.
    await new Promise((resolve) => setTimeout(resolve, 150));
    await client.query('COMMIT');
    return await result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/** The grade changes logged for the user, oldest first. */
export async function gradeLogsOf(user: Pick<User, 'user_id'>) {
  return query<{
    changed_by: number | null;
    from_grade: number | null;
    to_grade: number;
    reason: string;
    batch_id: string | null;
  }>(
    `SELECT changed_by, from_grade, to_grade, reason, batch_id
       FROM tb_grade_log WHERE user_id = $1 ORDER BY id`,
    [user.user_id],
  );
}

/** How many grade changes are logged in all. */
export async function countGradeLogs() {
  const [row] = await query<{ count: string }>(
    'SELECT count(*) FROM tb_grade_log',
  );
  return Number(row.count);
}

/**
 * The user's contact details as stored: the mobile number (encrypted, or
 * legacy plain text), the email (the same) and its hash, and when they agreed to share them.
 */
export async function storedContactOf(user: Pick<User, 'user_id'>) {
  const [row] = await query<{
    mobile: string | null;
    email: string | null;
    email_hash: string | null;
    privacy_agreed_at: Date | null;
  }>(
    `SELECT mobile, email, email_hash, privacy_agreed_at
       FROM tb_user WHERE user_id = $1`,
    [user.user_id],
  );
  return row;
}

/** Who read the member's mobile number (`tb_contact_view_log`), oldest first. */
export async function contactViewsOf(user: Pick<User, 'user_id'>) {
  return query<{ viewed_by: number | null; created_at: Date }>(
    `SELECT viewed_by, created_at FROM tb_contact_view_log
      WHERE user_id = $1 ORDER BY id`,
    [user.user_id],
  );
}

/** The (not deleted) member with the login id, as the freshman signup stored them. */
export async function signedUpMember(loginId: string) {
  const [row] = await query<Record<string, unknown>>(
    `SELECT username, nickname, aaa_no, col_no, major, email, mobile,
            grade, level, privacy_agreed_at
       FROM tb_user WHERE id = $1 AND deleted_at IS NULL`,
    [loginId],
  );
  return row;
}

/** How many members (left ones included) there are. */
export async function countUsers() {
  const [row] = await query<{ count: string }>('SELECT count(*) FROM tb_user');
  return Number(row.count);
}

/** Forgets the email's hash, as in a row stored before emails were hashed. */
export async function clearEmailHash(user: Pick<User, 'user_id'>) {
  await query('UPDATE tb_user SET email_hash = NULL WHERE user_id = $1', [
    user.user_id,
  ]);
}

/** Moves every mailed code back in time, as if it was sent earlier. */
export async function ageEmailCodes(minutes: number) {
  await query(
    `UPDATE tb_email_verification
        SET created_at = created_at - $1 * interval '1 minute'`,
    [minutes],
  );
}

/** Every mailed code's row (`tb_email_verification`), oldest first. */
export async function emailCodeRows() {
  return query('SELECT * FROM tb_email_verification ORDER BY id');
}
