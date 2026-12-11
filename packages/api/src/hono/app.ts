import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { AppError } from '../errors';
import { onError } from './errors';
import { albumRoutes } from './routes/album';
import { contentFileRoutes, fileRoutes } from './routes/attachedFile';
import { authRoutes } from './routes/auth';
import { boardRoutes } from './routes/board';
import { commentRoutes, contentCommentRoutes } from './routes/comment';
import { documentRoutes } from './routes/document';
import { equipmentRoutes } from './routes/equipment';
import { exhibitionRoutes } from './routes/exhibition';
import { exhibitPhotoRoutes } from './routes/exhibitPhoto';
import { homeRoutes } from './routes/home';
import { officerRoutes } from './routes/officer';
import { photoRoutes } from './routes/photo';
import { photoboardRoutes } from './routes/photoboard';
import { postRoutes } from './routes/post';
import { publicUploadRoutes, uploadRoutes } from './routes/upload';
import { userRoutes } from './routes/user';
import { userinfoReminderRoutes, userinfoRoutes } from './routes/userinfo';

/**
 * The largest request body read, the default limit of Express's
 * `bodyParser.json()` that the API had before (#158).
 */
const MAXIMUM_BODY_BYTES = 100 * 1024;

/**
 * The largest multipart body (an exhibition poster or an exhibit photo).
 * Express's multer had no limit; this matches the 100MB the web lets one
 * photo upload batch reach.
 */
const MAXIMUM_UPLOAD_BYTES = 100 * 1024 * 1024;

function limitBody(maxSize: number) {
  return bodyLimit({
    maxSize,
    // The status and message body-parser's limit answered in Express.
    onError: () => {
      throw new AppError(413, 'BAD_REQUEST', 'request entity too large');
    },
  });
}

const jsonBodyLimit = limitBody(MAXIMUM_BODY_BYTES);
const uploadBodyLimit = limitBody(MAXIMUM_UPLOAD_BYTES);

/** Multipart uploads get the larger limit, every other body the JSON one. */
const limitRequestBody: MiddlewareHandler = (context, next) =>
  context.req.header('content-type')?.startsWith('multipart/form-data')
    ? uploadBodyLimit(context, next)
    : jsonBodyLimit(context, next);

/**
 * Every endpoint of the API, under `/api`. `app.ts` serves it with the
 * security headers, CORS and the access log.
 *
 * Every route here requires a token unless its router says otherwise; list
 * new ones in `test/contract/auth-required.test.ts`.
 */
// `strict: false` ignores a trailing slash, as Express did.
export const honoApp = new Hono({ strict: false })
  .basePath('/api')
  .use(limitRequestBody)
  .route('/album', albumRoutes)
  .route('/auth', authRoutes)
  .route('/board', boardRoutes)
  .route('/comment', commentRoutes)
  // Before the comment routes, whose token check covers all of `/content`,
  // so the public file download answers first.
  .route('/content', contentFileRoutes)
  .route('/content', contentCommentRoutes)
  .route('/document', documentRoutes)
  .route('/equipment', equipmentRoutes)
  .route('/exhibition', exhibitionRoutes)
  .route('/exhibitPhoto', exhibitPhotoRoutes)
  .route('/file', fileRoutes)
  .route('/home', homeRoutes)
  .route('/officers', officerRoutes)
  .route('/photo', photoRoutes)
  .route('/photoboard', photoboardRoutes)
  .route('/post', postRoutes)
  // Before the upload routes, whose token check covers all of `/upload`.
  .route('/upload', publicUploadRoutes)
  .route('/upload', uploadRoutes)
  .route('/user', userRoutes)
  // Before the member routes, whose token check covers all of `/userinfo`,
  // so the reminders on the login page answer first.
  .route('/userinfo', userinfoReminderRoutes)
  .route('/userinfo', userinfoRoutes);

honoApp.onError(onError);
