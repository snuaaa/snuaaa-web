import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { requireAuth, type AuthEnvironment } from '../auth';
import { validationHook } from '../errors';
import {
  changeClubNumber,
  changeGrade,
  changeGrades,
  listGradeLogs,
  listMembersForStaff,
  retrieveContact,
  updateMyProfile,
} from '../../services/user.service';
import { pageSize } from './query';

/** A text column: missing stays, null clears, and a number is read as text. */
const column = (maxLength: number) =>
  z.preprocess(
    (value) => (typeof value === 'number' ? String(value) : value),
    z.string().max(maxLength).nullish(),
  );

const profileBody = z.object({
  username: column(16),
  aaa_no: column(16),
  col_no: column(8),
  major: column(32),
  email: column(64),
  /** The token `/auth/signup/email/verify` answered for a new email. */
  emailToken: z.string().max(64).optional(),
  mobile: column(16),
  introduction: z.string().nullish(),
  profile_path: column(256),
  profile_url: column(256),
});

// Anything that isn't a number fails the grade check in the service.
const gradeBody = z.object({ grade: z.unknown().optional() });

const bulkGradeBody = z.object({
  user_uuids: z.array(z.string()),
  grade: z.unknown().optional(),
});

const clubNumberBody = z.object({ aaa_no: z.string().max(16).nullable() });

// Like `pageNumber`, but 0 is a valid offset.
const offset = z
  .string()
  .optional()
  .transform((value) => {
    const number = Math.floor(Number(value));
    return number > 0 ? Math.min(number, 2_147_483_647) : 0;
  });

const staffListQuery = z.object({
  sort: z.string().optional(),
  order: z.string().optional(),
  limit: pageSize(20),
  offset,
  /** Comma-separated grades, e.g. `8,9`. */
  grade: z
    .string()
    .regex(/^\d+(,\d+)*$/, 'grade is a comma-separated list of grades')
    .transform((value) => value.split(',').map(Number))
    .optional(),
  /** The two digits of the generation, e.g. `26`. */
  generation: z
    .string()
    .regex(/^\d{2}$/, 'generation is two digits')
    .optional(),
  hasAaaNo: z.enum(['true', 'false']).optional(),
  q: z.string().trim().max(32).optional(),
});

const gradeLogQuery = z.object({
  user_uuid: z.string().optional(),
  limit: pageSize(20),
  offset,
});

/**
 * `/api/user/...`: a member's own profile, and member management for grade
 * 1–6 but 4 (the member list, a member's contact, grades, club numbers and
 * the grade log). New member
 * endpoints go here; `/api/userinfo` is deprecated.
 */
export const userRoutes = new Hono<AuthEnvironment>()
  .use(requireAuth)
  .get(
    '/list',
    zValidator('query', staffListQuery, validationHook),
    async (context) => {
      const query = context.req.valid('query');
      return context.json({
        success: true,
        ...(await listMembersForStaff(context.get('actor'), {
          sort: query.sort,
          order: query.order,
          limit: query.limit,
          offset: query.offset,
          grades: query.grade,
          generation: query.generation,
          hasAaaNo:
            query.hasAaaNo === undefined
              ? undefined
              : query.hasAaaNo === 'true',
          text: query.q || undefined,
        })),
      });
    },
  )
  .get(
    '/grade-logs',
    zValidator('query', gradeLogQuery, validationHook),
    async (context) => {
      const query = context.req.valid('query');
      return context.json({
        success: true,
        ...(await listGradeLogs(context.get('actor'), {
          userUuid: query.user_uuid,
          limit: query.limit,
          offset: query.offset,
        })),
      });
    },
  )
  .get('/:user_uuid/contact', async (context) =>
    context.json({
      success: true,
      contact: await retrieveContact(
        context.get('actor'),
        context.req.param('user_uuid'),
      ),
    }),
  )
  .patch(
    '/grade',
    zValidator('json', bulkGradeBody, validationHook),
    async (context) => {
      const { user_uuids, grade } = context.req.valid('json');
      const changed = await changeGrades(
        context.get('actor'),
        user_uuids,
        Number(grade),
      );
      return context.json({ success: true, changed });
    },
  )
  .patch(
    '/:user_uuid/aaa-no',
    zValidator('json', clubNumberBody, validationHook),
    async (context) => {
      await changeClubNumber(
        context.get('actor'),
        context.req.param('user_uuid'),
        context.req.valid('json').aaa_no,
      );
      return context.json({ success: true });
    },
  )
  .patch(
    '/',
    zValidator('json', profileBody, validationHook),
    async (context) => {
      const { emailToken, ...profile } = context.req.valid('json');
      await updateMyProfile(context.get('actor'), profile, emailToken);
      return context.json({ success: true });
    },
  )
  .patch(
    '/:user_uuid/grade',
    zValidator('json', gradeBody, validationHook),
    async (context) => {
      await changeGrade(
        context.get('actor'),
        context.req.param('user_uuid'),
        Number(context.req.valid('json').grade),
      );
      return context.json({ success: true });
    },
  );
