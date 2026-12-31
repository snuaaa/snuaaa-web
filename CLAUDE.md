# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A pnpm-workspace monorepo for the SNUAAA (Seoul National University Amateur Astronomy Association) community website (https://our.snuaaa.net/). It has three packages:

- `packages/community` (`@snuaaa/community-web`) is the React 18 + Vite SPA.
- `packages/api` (`@snuaaa/api`) is the Hono + Drizzle (PostgreSQL) REST API, moved from Express + Sequelize (#158).
- `packages/home` (`@snuaaa/home-web`) is the club intro site (https://www.snuaaa.net/), moved from the `snuaaa-home` repo. It is one React 18 + Vite page styled with `@emotion/css`, and `build` prerenders it to static HTML (`vite build`, then `vite build --ssr src/entry-server.tsx`, then `scripts/prerender.js` fills `<!--app-head-->`/`<!--app-html-->` in `build/index.html`) so crawlers that don't run JS see the content. Keep `window`/`document` access inside effects, because the page is rendered in Node at build time. CI runs its `lint`, `typecheck` and `build` (see below), and `deploy-home.yml` deploys `build/` to the Cloudflare Pages project `snuaaa-home` (see Branching & Deployment).

Use pnpm (not yarn or npm) for installing and running scripts.

## Commands

From the repo root:

```bash
pnpm install
pnpm dev      # community web dev server on http://localhost:3000
pnpm build    # community web production build -> packages/community/build
```

Per package, run with `pnpm --filter <name> <script>`, or run the script from inside the package directory:

| Package | Scripts |
| --- | --- |
| `@snuaaa/community-web` | `dev`, `build`, `lint`, `lint:fix`, `typecheck`, `test:e2e` |
| `@snuaaa/api` | `dev` (nodemon + ts-node on `src/main.ts`), `build` (tsc -> `dist`), `serve`, `lint`, `lint:fix`, `format`, `format:check`, `db:generate`, `db:migrate`, `db:seed` (local DB only), `typecheck`, `test`, `test:watch` |
| `@snuaaa/home-web` | `dev` (http://localhost:3001), `build` (prerendered -> `packages/home/build`), `preview`, `lint`, `lint:fix`, `typecheck` |

Verify changes with `lint` and `build`. The web build does not run `tsc`, so also run `typecheck` for the web. PRs to `main` run the same checks in `.github/workflows/ci.yml` (web: `lint`, `typecheck`, `build`, `test:e2e`; home: `lint`, `typecheck`, `build`, plus a check that the prerendered `#root` is not empty; api: `lint`, `format:check`, `typecheck`, `build`, `test`). Each job runs only when its package changed (`dorny/paths-filter` in the `changes` job); `test:e2e` runs when either `packages/community` or `packages/api` changed, and every job runs when a shared file changes (`package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.prettierrc`, `ci.yml`). Skipped jobs count as passed for required checks.

The API has HTTP-level tests in `packages/api/test/` (vitest + supertest, `test`). They call the app from `src/app.ts` (the server as a Node request listener) without starting a server (`main.ts` only runs migrations and listens), and assert status codes, response bodies and headers, so they kept working while the routes moved from Express to Hono (#158). Each run recreates a Postgres database from the migrations in `drizzle/` and truncates every table before each test. The tests read `TEST_POSTGRESQL_DATABASE` (default `snuaaa_test`, must end with `_test`), `TEST_POSTGRESQL_USERNAME`, `TEST_POSTGRESQL_PASSWORD` (both default `postgres`) and `TEST_DB_HOST` (default `localhost`), never the `POSTGRESQL_*` vars from `.env`. S3 and SES are mocked with `aws-sdk-client-mock` (`test/helpers/aws.ts`), and `test/helpers/factories.ts` creates users, boards, posts and `Authorization` headers. Test helpers write and check data with SQL through `test/helpers/sql.ts`, and sign tokens with `jsonwebtoken` directly. Keep SQL in `test/helpers/` (`factories.ts` for creating rows, `db.ts` for other reads and changes such as `countContents`, `gradeOf` or `withTableMissing`); `*.test.ts` files call those helpers instead. Test files also don't import models, controllers, services, repositories or utils from `src/` (only `src/app`, plus `src/hono/app` for the route list in `auth-required.test.ts`; `globalSetup.ts` runs `src/db/migrate`), so the tests don't depend on how the API is built. ESLint (`no-restricted-imports` for `test/**/*.test.ts`) enforces both rules. Build's `tsc` covers only `src/`, so `typecheck` also checks `test/`. Before rewriting an endpoint, add tests for its current behavior first, including quirks the web relies on. `test/contract/` holds the cross-cutting rules every endpoint must keep (401 without a valid token, 403 by grade and authorship, the error response format, the security and CORS headers). When you add an endpoint, list it in `PROTECTED_ENDPOINTS` or `PUBLIC_ENDPOINTS` in `test/contract/auth-required.test.ts`; a test fails otherwise.

The web has Playwright E2E tests in `packages/community/e2e/` (`test:e2e`). Playwright starts the Vite dev server itself, and the API is never called: `e2e/fixtures.ts` answers every request with `page.route` and records the calls in the `api` fixture. That fixture also fails a test on a render loop (`Maximum update depth`) or the router's error screen, unless the test sets `test.use({ allowRouteError: true })`. Locally, install the browser once with `pnpm --filter @snuaaa/community-web exec playwright install chromium`. Add a test there when changing auth or routing behavior. Non-draft PRs from this repository also get an automatic Claude review (`.github/workflows/claude-review.yml`, authenticated with the `CLAUDE_CODE_OAUTH_TOKEN` secret from `claude setup-token`).

Each package has its own ESLint flat config (`eslint.config.*`) with Prettier (single quotes). The root `.eslintrc.js` is legacy.

## Environment

- **Web:** `packages/community/.env` needs `REACT_APP_SERVER_URL` with a trailing slash (e.g. `http://localhost:8080/`), because the axios base URL is `${SERVER_URL}api/`. Vite exposes only `REACT_APP_`-prefixed vars (`envPrefix`), and code reads them through `src/constants/env.ts`.
- **API:** `packages/api/.env` needs these variables:
  - `POSTGRESQL_DATABASE`, `POSTGRESQL_USERNAME`, `POSTGRESQL_PASSWORD`, `DB_HOST`
  - `JWT_SECRET`, `PORT` (default 8080), `NODE_ENV`
  - `PII_ENCRYPTION_KEY`: 32 random bytes in base64 (`openssl rand -base64 32`) that encrypt members' mobile numbers and emails, and key the hash an email is looked up by. The server refuses to start without it, and losing it loses every stored value, so keep a copy outside the server.
  - `FRESHMAN_SIGNUP_CODE` (optional): the 신입생 가입 code. 신입생 가입 is closed while it is empty. Change it in the server's `.env` and restart. The fee and the club account are written in the web (`packages/community/src/constants/signup.ts`).
  - `AWS_ACCOUNT_ID` (optional): the 12-digit AWS account whose monthly bill is registered as 서버 비용. The sync is off while it is empty. The AWS key needs the `invoicing:ListInvoiceSummaries` permission.
  - `SERVER_COST_ACCOUNT` (optional): the bank account the 서버 비용 screen shows to pay the costs back to. Keep it out of the repository.
  - `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`

  `NODE_ENV=develop` switches the CORS allow-list to the dev origins, which include localhost:3000.

  Optional DB timeouts, in milliseconds (`DATABASE_TIMEOUTS` in `db/timeouts.ts`, used by the pool in `db/client.ts`): `DATABASE_LOCK_TIMEOUT_MILLISECONDS` (default 5000), `DATABASE_STATEMENT_TIMEOUT_MILLISECONDS` (30000), `DATABASE_POOL_ACQUIRE_TIMEOUT_MILLISECONDS` (10000), and `DATABASE_IDLE_IN_TRANSACTION_TIMEOUT_MILLISECONDS` (off by default, because PostgreSQL before 9.6 refuses connections that set it). They make a stuck query or transaction fail with a 500 instead of hanging. Migrations (`db/migrate.ts`) use their own connection without them.
- **Sentry (optional):** error monitoring is off unless a DSN is set.
  - Web: `REACT_APP_SENTRY_DSN`, `REACT_APP_SENTRY_ENVIRONMENT`. Source maps are uploaded at build time only when `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` are set (see `deploy-web.yml`).
  - API: `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE`. `src/instrument.ts` must stay the first import in `main.ts`. Only unexpected (500) errors are reported, from `hono/errors.ts`.

## Architecture

### Web (`packages/community/src`)

- **Routing:** TanStack Router with file-based routes in `src/routes/`. The Vite plugin generates `src/routeTree.gen.ts`, so never edit that file by hand. Route files are thin: most render a component from `src/pages/`, which composes feature components from `src/components/<Feature>/`.
- **Root layout:** `index.jsx` wraps the router in `QueryClientProvider`. `routes/__root.tsx` wires `ViewportSizeProvider` and `components/Layout/AppShell` (desktop top nav, mobile bottom tab bar). Pages not yet redesigned render inside the legacy white column; `AppShell`'s `REDESIGNED_PATHS` lists the ones that draw their own layout. It also renders the photo and exhibit-photo detail modals, which are driven by the global `?photo=<id>` / `?exhibitPhoto=<id>` search params. To open a photo from anywhere, set that search param instead of navigating to a route.
- **Data layer, in three steps:**
  1. `src/services/index.ts` defines the shared axios instance and `API` wrapper. An interceptor attaches `Bearer <token>` from the cookie (`utils/token`).
  2. `src/services/*Service.ts` holds the endpoint functions, and `services/types.ts` holds the response types.
  3. `src/hooks/queries/use*Queries.ts` wraps those functions in TanStack Query hooks, each file with a `xxxKeys` query-key factory. New server calls should follow the same service → query-hook pattern, and mutations should invalidate through the key factories.
- **Auth:** the session (`/auth/check` result, or `null` when logged out) is a TanStack Query cache entry (`hooks/queries/useAuthQueries.ts`), revalidated at most every 5 minutes. The root route's `beforeLoad` loads it through `loadSession()` (`lib/auth.ts`) and redirects to `/auth/login?redirect=...` unless the page is public (`PUBLIC_PATHS`). It runs before any loader, so guard pages there, not with `<Navigate>` in components. Only a 401 logs the user out. `useAuth()` (`hooks/useAuth.ts`) exposes `authInfo`, plus `authLogin`/`authLogout`, which update the session cache directly, so navigating right after `authLogin` passes the guard. Pass a `redirect` value through `getSafeRedirect()` before navigating to it.
- **Styling:** Tailwind v4 via `@tailwindcss/vite`. The legacy SCSS (`src/sass/`, `App.scss`) is gone; the only hand-written CSS is in `src/index.css` (tokens, base rules, and unlayered CKEditor overrides such as `.sa-ck` and `.post-composer-editor`).
  - Design tokens live in the `@theme` block of `src/index.css` (see `docs/design.md`). Tailwind's default palette is cleared, so only token colors exist (`bg-primary`, `text-fg-muted`, `border-border`, `bg-navy-500`, ...). Prefer semantic tokens over raw palette steps, and don't add hex values in class names.
  - Shared UI primitives (Button, Field/Input, Tag, Avatar, Sheet, Dialog, NavDrawer, Tabs, Pagination, ...) live in `src/components/ui/` and are imported from `~/components/ui`. Merge classes with `cn()` from `~/lib/utils`, and use lucide-react for new icons.
- **Design system:** Read `docs/design.md` before any UI work. It holds the tokens, the motion rules, the component list, the screen decisions and the planned work. The redesign epic that built it has merged into `main`; screens it hasn't moved yet still render in the legacy column.
- **Motion:** elements appear by brightening and coming into focus (`animate-light-in` / `animate-light-out`, `ease-night`, `--duration-*` in `index.css`), not by sliding or scaling. Route changes get a view transition from `router.tsx` only when the path changes. Pair every animation or transition with `motion-reduce:`.
- **Rich text:** CKEditor 5 v38, bundled via `@ckeditor/vite-plugin-ckeditor5`.
- **Imports:** the `~/` alias maps to `src/`.

### API (`packages/api/src`)

- **Entry:** `main.ts` runs the migrations and listens with Node's `http` server. `app.ts` builds the server: a Hono app with the security headers (`secureHeaders`, matching what helmet sent), the access log (`hono/accessLog.ts`, rotating files in `log/`, off in tests), CORS (the dev origins when `NODE_ENV=develop`), the legacy `/static` files from `upload/`, a JSON 404, and the API itself, `hono/app.ts` (`basePath('/api')`, `strict: false` so a trailing slash still matches). Its default export is the Node request listener the tests and `main.ts` use.
- **Routes:** each domain has a Hono router in `hono/routes/`, mounted in `hono/app.ts`. Request bodies are validated with zod (`@hono/zod-validator`, with `validationHook` from `hono/errors.ts` so failures are a 400 in the shared error format). When a token check (`requireAuth`) is set with `.use()` on a router, it covers every path under that router's prefix, including unknown ones, so mount a public router for the same prefix before it (as `/content` and `/userinfo` do).
- **Member endpoints:** `/api/userinfo` is deprecated. Add new member endpoints under `/api/user` (`hono/routes/user.ts`), and move the `/userinfo` ones there (the login-page reminders `/userinfo/find/*` to `/auth`) once the web stops calling them. Member management (`/user/list`, `/user/grade`, `/user/:user_uuid/aaa-no`, `/user/grade-logs`) is for grade 1–6 except 전 회장 (4), read from the DB rather than the token (`canChangeGrades` in `services/user.service.ts`). Every grade change writes a `tb_grade_log` row in the same transaction (`repositories/gradeLog.repository.ts`), so a new place that changes grades must log too. Lists never include contact details: a member's mobile number is shown only one member at a time by `GET /user/:user_uuid/contact`.
- **서버 비용:** the monthly AWS bills and their 정산 (`/api/server-costs`, `services/serverCost.service.ts`; tables `tb_server_cost` and `tb_server_cost_settlement`). Costs are never typed in: `services/serverCostSync.service.ts` runs on startup and once a day (`main.ts`) and saves the won amount of every missing bill since 2021-12, read with the AWS Invoicing API (`utils/invoice.ts`). The latest three months are read again while unsettled, in case AWS issues another invoice. The API answers one month per request and has a low rate limit shared by every server on the account, so requests are spaced out, and a throttled run stops and goes on 10 minutes later. A cost without a settlement is unsettled. 임원진 (6 and above, except 4) see the costs and send a 확인 요청, which puts every unsettled cost in one settlement and mails the club's mailbox; 운영진 (3 and above) confirm it. Grades are read from the DB.
- **회원가입:** the login page's 회원가입 opens a choice (`/auth/signup`, `pages/SignUpChoice.tsx`) between two signups. Both go 가입 안내와 개인정보 동의 → 계정 → 회원 정보, and 신입생 가입 adds a 회비 step. They share their shell (`components/Auth/SignupFlow.tsx`: the header with the progress, the done screen), the guide and consent step and the account step (`SignupSteps.tsx`), and signing in afterwards (`hooks/useSignUp.ts`). To keep signing up short, they ask only what the account needs: no profile photo or 자기소개. The done screen points a signed-in member to 프로필 (`/mypage/profile`) to add them. The two signups:
  - 신입생 가입 (`/auth/signup/freshman`, the QR code in the club room; `pages/SignUpFreshman.tsx`). `POST /api/auth/signup/freshman` (`services/freshmanSignup.service.ts`) creates the account only when the code matches `FRESHMAN_SIGNUP_CODE` (checked on the server only), as 해왕성 (8) with the next club number of the year in Korea (`26AAA-001`). The number is taken under the club number lock (`lockClubNumbers`) from the largest given so far, members who left included, so abandoned signups skip no number. One account per email. Wrong codes are not limited yet: a limit per client waits for #154, because a limit over all clients would let one person block every freshman. Error codes 2001–2004 tell the web what went wrong.
  - Both signups verify the email first (`components/Auth/EmailVerification.tsx`, `services/emailVerification.service.ts`): `POST /api/auth/signup/email/code` mails a 6-digit code, `POST /api/auth/signup/email/verify` answers a one-time `emailToken` (24 hours), and the signup uses it up in its transaction. Only hashes are stored (`tb_email_verification`). Whether a member has the email is told only after the right code. Limits are per email (a code a minute, 5 an hour, 5 wrong answers a code); a limit per client waits for #154. Codes 2004–2008. Changing the email in 프로필 (`PATCH /api/user`) needs an `emailToken` too, from the same two endpoints; an unchanged email doesn't.
  - 기존 회원 가입 for members and OB who already have a club number (`/auth/signup/member`, `pages/SignUpMember.tsx`, `POST /api/auth/signup`), typing their own number.
- **Personal data:** `tb_user.mobile` and `tb_user.email` are stored encrypted with AES-256-GCM (`utils/encryption.ts`, `v1:<iv>:<tag>:<ciphertext>`), so they can't be searched or compared in SQL. An email is looked up by `email_hash` (`hashEmail`, a keyed hash ignoring case): write both together, and take a new email with `claimVerifiedEmail`, which locks it and checks that it is free and verified. The column isn't unique, because members from before the check may share an email. Encrypt them on every write (`encrypt`) and decrypt them only where they are shown (`decrypt`, which passes legacy plain text through). On startup, `db/encryptContacts.ts` encrypts values still stored as plain text. Leaving (`softDelete`) clears the mobile number, the email and its hash. `privacy_agreed_at` records the signup consent (`agreePrivacy`).
- **Layering:** routes, services, then data access:
  - Routes handle HTTP only: read the request, call a service, send the response.
  - `services/*.service.ts` holds permission checks, business rules and transactions. A service takes the signed-in user as an `Actor` (`services/types.ts`) plus plain values, never a request or context object, so it doesn't depend on the framework. Shared rules such as who may edit (`assertCanEdit`) and who may read or write a board (`assertBoardAccess`) live in `services/permissions.ts`.
  - `repositories/*.repository.ts` holds the Drizzle queries. Each function takes an optional `Executor` last (`db/client.ts`: the pool or a transaction). Tables are defined in `db/schema.ts`, which mirrors the SQL migrations but doesn't generate them, and doesn't apply soft deletes for you: filter `deleted_at IS NULL` yourself.
- **Transactions:** a service that writes more than once wraps the writes in `withTransaction(async (transaction) => ...)` from `db/transaction.ts` (a Drizzle transaction) and passes `transaction` to every query, including the reads it decides on. A query without `transaction` runs outside the transaction. Lock rows (`.for('update')`) when two requests deciding on the same row could race, and do slow work (image resizing, S3 uploads) before opening the transaction. Tests check rollback with `withFailingWrites` and lock waits with `withRowsLocked` (`test/helpers/db.ts`).
- **Auth:** each route opts in to the token check with `requireAuth` (`hono/auth.ts`), which reads the `Authorization: Bearer` header, answers 401 otherwise, and sets `context.get('actor')` to the decoded token.
- **Errors:** expected failures are `AppError` subclasses from `src/errors` (`BadRequestError` 400, `AuthenticationError` 401, `AuthorizationError` 403, `NotFoundError` 404, `ConflictError` 409). Services throw them, and `hono/errors.ts` answers `{ success: false, error, message, code? }`. Any other error becomes a 500 and goes to Sentry. `code` is a legacy numeric code that the web still reads in some places (e.g. 1011–1014 for password changes).
- **Permissions:** permissions depend on the user's `grade`, where a lower number means more privilege. Boards filter visibility by comparing their read level against the actor's `grade`.
- **Content model:** `Content` is the polymorphic base row (`type` is one of `PO`/`DO`/`AL`/`PH`/`EH`/`EP`; see `enums/contentTypeEnum.ts`). It has a one-to-one detail table (`Post`, `Document`, `Album`, `Photo`, `Exhibition`, `ExhibitPhoto`) keyed by `content_id`. Likes, comments, tags and attached files all hang off `Content`.
- **Schema changes:** the schema is managed by hand-written SQL migrations in `packages/api/drizzle/`, applied with the drizzle-orm migrator by `src/db/migrate.ts` when the API starts (before it listens). Changing `db/schema.ts` does not change the DB. Add a migration with `pnpm db:generate --name <name>` and update the table in `db/schema.ts` to match. Never edit a deployed migration. See `packages/api/drizzle/README.md`.
- **Rise/set info:** `/api/home/riseset` computes sunrise/sunset, moonrise/moonset, astronomical twilight and moon age for Seoul locally with `astronomy-engine` (`utils/riseset.ts`). No external API or service key is needed.
- **Images and files:** uploads go to S3 through `utils/upload.ts` (`uploadImageToS3`, with resource types in `S3_RESOURCE_TYPES`). Images are resized with sharp. Legacy local-disk paths (`profile_path`, etc.) are deprecated in favor of `*_url` fields (e.g. `User.profile_url`). When displaying images, prefer `profile_url` and fall back to the legacy path.

## Branching & Deployment

- PRs target `main` (the default branch), not `develop`, unless the work belongs to an epic.
- **Epic branches (`epic/<name>`):** large efforts that span many PRs and should not reach production half-done live on a long-lived branch cut from `main`.
  - Work branches are cut from the epic and their PRs target the epic. They are squash-merged like any other PR, and CI runs on PRs targeting `epic/**`.
  - Merge `main` into the epic periodically to stay current. Do not rebase an epic, since others build on it.
  - When the epic is finished, merge it into `main` with a merge commit, not a squash, so the per-PR history survives.
  - Each epic has a draft PR from `epic/<name>` to `main` that tracks its progress. Its body lists every PR that belongs to the epic, including the ones that target `main`, and the follow-up work to do after the epic ships.
  - API changes go to `main`, not the epic. The epic preview uses the dev API, which only deploys from `main`, and `main` can be released at any time. So an API change must stay backward compatible with the web currently in production:
    - Add new fields, params or endpoints instead of changing existing behavior (expand). The epic's web uses the new behavior.
    - Remove the old behavior only after the epic ships to production (contract), and add that cleanup to the epic PR's list.
    - Write `Epic: #<epic PR number>` in the PR body, so it shows up in the epic PR's timeline.
  - `<name>` must not be `develop` or `main`, because it becomes the preview alias.
  - Each epic keeps its plan under `docs/` on the epic branch (e.g. `docs/<name>.md` on `epic/<name>`). Read it before working on that epic.
- Branch names follow `<type>/<short-description>` (e.g. `fix/profile-path`, `feat/late-fee-management`), where `<type>` is `feat`, `fix`, `chore` or `refactor`. Commit messages and PR titles use `[feat]`, `[fix]`, `[refactor]`, `[chore]` prefixes, often written in Korean.
- **Merging:** comment `/merge` on the PR instead of using the merge button. `.github/workflows/merge-command.yml` picks the method from the branches and titles the commit `<PR title> (#<PR number>)`:

  | base ← head | method |
  | --- | --- |
  | `main` ← `epic/*` | merge commit |
  | `main` ← `<type>/*` | squash |
  | `epic/*` ← `<type>/*` | squash |
  | `epic/*` ← `sync/*` (manual sync) | merge commit |

  To bring `main` into an epic, comment `/sync` on the epic → `main` PR (drafts included). The bot merges `main` into the epic with a merge commit, like the Update branch button, which is blocked for `epic/*`.

  When `/sync` fails (usually a conflict with `main`), update the epic by hand through a `sync/*` branch:

  ```bash
  git fetch origin
  git switch -c sync/<epic>-<yyyymmdd> origin/epic/<epic>
  git merge origin/main   # resolve conflicts here, then commit
  git push -u origin sync/<epic>-<yyyymmdd>
  ```

  Then open a PR from `sync/<epic>-<yyyymmdd>` to `epic/<epic>` and `/merge` it after CI passes. The bot merges `sync/*` with a merge commit. Never squash `main` into an epic, and never open the PR from `main` itself (the conflict can't be resolved there); a squash duplicates main's commits and breaks the later epic → `main` merge. `Closes #N` only closes issues when the PR merges into `main`, so list an epic's issues on its epic → `main` PR.
- **Stacked PRs:** when a branch is built on top of another open PR's branch, and that parent PR is squash-merged, the child branch still carries the parent's original commits, so it conflicts with the squash commit. Don't resolve this with a merge commit. Replay only the child's own commits onto the new base with `git rebase --onto`:

  ```bash
  git fetch origin
  # <parent-tip>: the parent PR's last commit that the child was built on
  # (the parent PR's head SHA, `origin/<parent-branch>` if it still exists,
  #  or `git merge-base <child-branch> origin/<parent-branch>`)
  git rebase --onto origin/main <parent-tip> <child-branch>   # use origin/epic/<name> if the parent merged into an epic
  git push --force-with-lease origin <child-branch>
  ```

  Open the child PR against the parent's branch as a draft. `/merge` has no rule for `<type>/*` ← `<type>/*`, so it can't land in the parent by mistake. When the parent merges, its head branch is deleted automatically and GitHub retargets the child PR to the parent's base. Rebase the child as above, mark it ready, and `/merge` it after CI passes. Rebase only your own work branches this way, never an `epic/*` or `sync/*` branch.
- **`main` is always releasable.** A fix for production goes to `main` like any other PR and ships with the next release tag, and anything that isn't ready for production goes to an epic instead.
- **Push to `main`:** deploys the web to the Cloudflare Pages preview (`develop` branch) and the API Docker image to the dev Lightsail server.
- **Push to `epic/<name>`:** deploys the web to the Cloudflare Pages `<name>` alias (`https://<name>.snuaaa-web.pages.dev`), pointed at the dev API. The API is not deployed from epic branches.
- **Home (`packages/home`):** a push to `main` or `epic/<name>` that changes `packages/home` (or the lockfile) deploys it to the `develop` or `<name>` alias of the Cloudflare Pages project `snuaaa-home` (`https://develop.snuaaa-home.pages.dev`). A release tagged `HOME-*` deploys it to production (www.snuaaa.net, a custom domain on that project). See `deploy-home.yml`.
- **Release tagged `WEB-*`:** deploys the web to production Cloudflare Pages.
- **Release tagged `API-*`:** deploys the API to the production Lightsail server. The image is built from `packages/api/Dockerfile` with `pnpm deploy`.
- **Release notes:** don't use GitHub's "Generate release notes" button, because it lists every PR in the range, whatever package it touched. Publish the release with an empty body, or with your own summary only. `.github/workflows/release-notes.yml` then fills in the PRs that touched the tag's package (`WEB-*` → `packages/community`, `API-*` → `packages/api`, `HOME-*` → `packages/home`), compared with the previous tag of the same prefix (`.github/scripts/release-notes.sh`). The list goes between `<!-- release-notes:start/end -->` markers, below any text you wrote. To regenerate it, run the workflow manually with the tag.
