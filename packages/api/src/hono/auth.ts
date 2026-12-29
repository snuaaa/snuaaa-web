import { createMiddleware } from 'hono/factory';
import jwt from 'jsonwebtoken';
import * as Sentry from '@sentry/node';
import { AuthenticationError } from '../errors';
import { getJwtSecret, type JWTPayload } from '../utils/token';

export type AuthEnvironment = { Variables: { actor: JWTPayload } };

/**
 * The Hono counterpart of `verifyTokenMiddleware`: reads
 * `Authorization: Bearer <token>`, answers 401 with the same messages, and
 * sets `context.get('actor')` to the decoded token.
 */
export const requireAuth = createMiddleware<AuthEnvironment>(
  async (context, next) => {
    const header = context.req.header('Authorization');
    if (!header) {
      throw new AuthenticationError('Authorization does not exist.');
    }

    const [type, token] = header.split(' ');
    if (type !== 'Bearer') {
      throw new AuthenticationError('Token Type Error.');
    }
    if (!token) {
      throw new AuthenticationError('Token does not exist.');
    }

    // Outside the try, so a missing secret is a 500, not a 401 for everyone.
    const secret = getJwtSecret();
    let verified: string | jwt.JwtPayload;
    try {
      verified = jwt.verify(token, secret);
    } catch {
      throw new AuthenticationError('Token is not valid.');
    }
    // createToken always signs an object, so a string payload is not ours.
    if (typeof verified === 'string') {
      throw new AuthenticationError('Token is not valid.');
    }
    const decoded = verified as JWTPayload;
    // The guest login is gone, but a token it gave out (`_id` -1) stays
    // signed for a day. Only members have an account.
    if (!(decoded._id > 0)) {
      throw new AuthenticationError('Token is not valid.');
    }

    context.set('actor', decoded);
    Sentry.setUser({ id: decoded._id });
    await next();
  },
);
