import { afterEach, vi } from 'vitest';

/** Answers the API's request for the Google Sheet with `body`. */
export function mockSheet(
  body: string,
  { status = 200, type = 'text/csv; charset=utf-8' } = {},
) {
  const fetchMock = vi.fn<typeof fetch>(
    async () =>
      new Response(body, { status, headers: { 'content-type': type } }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});
