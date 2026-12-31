import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import { honoApp } from '../../src/hono/app';
import { api } from '../helpers/request';
import { bearer } from '../helpers/factories';
import { testEnv } from '../env';

/**
 * Every endpoint that needs a token. Path params are dummy values: the token
 * check runs before anything reads them.
 *
 * When you add an endpoint, add it here or to PUBLIC_ENDPOINTS. When routes
 * move to another framework, keep this list: it is the contract.
 */
const PROTECTED_ENDPOINTS = [
  'GET /api/auth/check',
  'GET /api/userinfo',
  'PATCH /api/userinfo/password',
  'DELETE /api/userinfo',
  'GET /api/userinfo/all',
  'GET /api/userinfo/:user_uuid',
  'GET /api/userinfo/search/mini',
  'PATCH /api/user',
  'PATCH /api/user/:user_uuid/grade',
  'GET /api/user/list',
  'GET /api/user/grade-logs',
  'GET /api/user/:user_uuid/contact',
  'PATCH /api/user/grade',
  'PATCH /api/user/:user_uuid/aaa-no',
  'GET /api/board',
  'GET /api/board/:board_id',
  'POST /api/board/:board_id/post',
  'POST /api/board/:board_id/document',
  'GET /api/board/:board_id/exhibitions',
  'POST /api/board/:board_id/exhibition',
  'GET /api/photoboard/:board_id/albums',
  'POST /api/photoboard/:board_id/album',
  'GET /api/post/list',
  'GET /api/post/:post_id',
  'PATCH /api/post/:post_id',
  'DELETE /api/post/:post_id',
  'GET /api/album/:album_id',
  'PATCH /api/album/:album_id',
  'PATCH /api/album/:album_id/thumbnail',
  'DELETE /api/album/:album_id',
  'GET /api/album/:album_id/photos',
  'GET /api/photo/list',
  'GET /api/photo/:photo_id',
  'POST /api/photo',
  'PATCH /api/photo/:photo_id',
  'DELETE /api/photo/:photo_id',
  'GET /api/document',
  'GET /api/document/:doc_id',
  'PATCH /api/document/:doc_id',
  'DELETE /api/document/:doc_id',
  'GET /api/home/soundbox',
  'GET /api/home/posts',
  'GET /api/home/posts/all',
  'GET /api/home/memory',
  'GET /api/home/astrophoto',
  'GET /api/home/riseset',
  'GET /api/content/:content_id/comments',
  'POST /api/content/:content_id/file',
  'POST /api/content/:content_id/comment',
  'POST /api/content/:content_id/like',
  'GET /api/comment/list',
  'PATCH /api/comment/:comment_id',
  'DELETE /api/comment/:comment_id',
  'POST /api/comment/:comment_id/like',
  'GET /api/exhibition/:exhibition_id',
  'PATCH /api/exhibition/:exhibition_id',
  'DELETE /api/exhibition/:exhibition_id',
  'GET /api/exhibition/:exhibition_id/exhibitPhotos',
  'POST /api/exhibition/:exhibition_id/exhibitPhoto',
  'GET /api/exhibitPhoto/:exhibitPhoto_id',
  'PATCH /api/exhibitPhoto/:exhibitPhoto_id',
  'DELETE /api/exhibitPhoto/:exhibitPhoto_id',
  'DELETE /api/file/:file_id',
  'GET /api/equipment',
  'GET /api/equipment/category',
  'POST /api/equipment',
  'PATCH /api/equipment',
  'DELETE /api/equipment/:id',
  'POST /api/equipment/category',
  'PATCH /api/equipment/category',
  'DELETE /api/equipment/category/:categoryId',
  'POST /api/equipment/rent',
  'POST /api/equipment/rent/:rentId/return',
  'GET /api/equipment/rent/me',
  'GET /api/equipment/rent/records',
  'PATCH /api/equipment/rent/:rentId/penalty',
  'GET /api/equipment/:id/rents',
  'POST /api/upload/image',
  'GET /api/officers',
  'POST /api/officers/handover',
  'PUT /api/officers/:generation',
  'DELETE /api/officers/:generation',
  'GET /api/server-costs',
  'POST /api/server-costs/settlements',
  'POST /api/server-costs/settlements/:id/confirm',
  'DELETE /api/server-costs/settlements/:id',
];

/** Endpoints that are public on purpose. */
const PUBLIC_ENDPOINTS = [
  'POST /api/auth/login',
  'POST /api/auth/signup',
  'POST /api/auth/signup/dupcheck',
  'POST /api/auth/signup/freshman',
  'POST /api/auth/signup/email/code',
  'POST /api/auth/signup/email/verify',
  'POST /api/userinfo/find/id',
  'POST /api/userinfo/find/pw',
  // Photos of a public photo board are shown before login.
  // File downloads are plain links, so they can't send the header.
  'GET /api/content/:content_id/file/:file_id',
];

function toRequest(endpoint: string) {
  const [method, path] = endpoint.split(' ');
  return {
    method: method.toLowerCase() as 'get' | 'post' | 'patch' | 'delete',
    // Numeric ids work for every param, including uuids (never reached).
    url: path.replace(/:\w+/g, '1'),
  };
}

describe.each(PROTECTED_ENDPOINTS)('%s', (endpoint) => {
  const { method, url } = toRequest(endpoint);

  it('rejects a request without a token', async () => {
    const res = await api()[method](url);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      error: 'UNAUTHENTICATED',
      message: 'Authorization does not exist.',
    });
  });

  it('rejects an expired token', async () => {
    const expired = jwt.sign(
      { _id: 1, grade: 1, level: 0, autoLogin: false },
      testEnv.JWT_SECRET,
      { expiresIn: -10 },
    );

    const authorization = `Bearer ${expired}`;
    const res = await api()[method](url).set('Authorization', authorization);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      error: 'UNAUTHENTICATED',
      message: 'Token is not valid.',
    });
  });

  it('rejects a token of the guest login that is gone', async () => {
    const authorization = bearer({ user_id: -1, grade: 10, level: 0 });
    const res = await api()[method](url).set('Authorization', authorization);

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      error: 'UNAUTHENTICATED',
      message: 'Token is not valid.',
    });
  });
});

/**
 * Keeps the lists above in sync with the Hono routes (#158). Each must be in
 * one of the lists; the 401 tests above then check the protected ones.
 */
it('lists every Hono endpoint above', () => {
  const endpoints = honoApp.routes
    .filter((route) => route.method !== 'ALL') // middleware
    .map((route) => `${route.method} ${route.path}`);

  expect(endpoints.length).toBeGreaterThan(0);
  expect(
    endpoints.filter(
      (endpoint) =>
        !PROTECTED_ENDPOINTS.includes(endpoint) &&
        !PUBLIC_ENDPOINTS.includes(endpoint),
    ),
  ).toEqual([]);
});
