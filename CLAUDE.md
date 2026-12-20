# CLAUDE.md

`mediateka-api`: REST API where each user keeps a private list of books, movies,
series and games. No frontend. Learning project; all data is fictional.

Stack: Node 24 (runs `.ts` directly), Express 5, Prisma 7 + SQLite, Zod 4,
pino, Vitest + supertest. Scripts live in `package.json`; setup steps live in
`README.md`.

## Docs

- `PRD.md`: read before changing product behavior, business rules or the list
  of endpoints, and before answering "should X work like Y". It also holds the
  open questions the owner has not decided yet.
- `ROADMAP.md`: read when picking the next task or asked what is planned.
  Each line starts with a status. Statuses go `todo` -> `in progress` (set it
  when you take the task) -> `done` (set it after the task is finished).
- `docs/specs/`: one spec per feature. Read the feature's spec before changing
  or extending that feature, and add a spec there for a new feature.
- `docs/openapi.yaml` (OpenAPI 3.1, English): written by hand and served at
  `/docs` (Swagger UI) and `/docs/openapi.yaml` by `src/docs/docs.router.ts`.
  Change it in the same commit as any endpoint, schema, status code or
  business rule. `src/docs/docs.test.ts` fails when a route and the file
  disagree.

## Checks

Run all four before finishing a change:

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
```

`format:check` currently fails on six vendored skill files under
`.agents/skills/writing-for-agents` and `.claude/skills/writing-for-agents`;
no source file is flagged. Treat any other path in its output as yours to fix.

## Reuse, do not rewrite

Each feature folder splits into `*.router.ts`, `*.controller.ts`,
`*.service.ts`, `*.schema.ts`; tests sit next to the code.

- Validation: `validate({ body, query, params })` in
  `src/middleware/validate.ts`. Parsed query and params land in
  `res.locals.query` and `res.locals.params`, not on `req`.
- Schemas: auth in `src/auth/auth.schema.ts` (`registerSchema`, `loginSchema`);
  media in `src/media/media.schema.ts` (`createMediaSchema`,
  `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema`,
  `ratingSchema`, `mediaTypeSchema`, `mediaStatusSchema`). Extend these;
  body schemas use `z.strictObject`.
- Status, rating and `completedAt` change only through `applyCompletionRule`
  in `src/media/completion-rule.ts`.
- Responses: reuse `mediaSelect` in `src/media/media.service.ts`; it omits
  `userId`.
- Current user: `getAuthUser(res)` from `src/middleware/authenticate.ts`.
  Cookie helpers (`setSessionCookie`, `clearSessionCookie`,
  `readSessionToken`) live there too.
- Errors: throw `createError(status, message)` from `http-errors`, or a
  `ZodError`; `src/middleware/error-handler.ts` shapes the response
  (`{ message }`, and for 400 `{ message, errors: { field: [messages] } }`).
- Token hashing: `hashToken` in `src/helpers/hash-token.ts`.

## Traps

- Scope every media query by `userId`. Another user's item returns 404, never
  403 (see `getById`, `update`, `remove` in `src/media/media.service.ts`).
- Relative imports carry the `.ts` extension. `erasableSyntaxOnly` is on: no
  `enum`, `namespace` or parameter properties; use `import type` for types.
- `generated/prisma` is git-ignored and produced by `prisma generate`. After
  editing `prisma/schema.prisma`, create a migration with
  `npx prisma migrate dev --name <name>`.
- `.env`, `*.db` and `generated/` stay unread and uncommitted; use
  `.env.example`.
- Session token is random, sent in an `httpOnly` cookie named `session`; only
  its SHA-256 hash is stored. Keep tokens and password hashes out of logs and
  responses.
- `POST /auth/logout` is not behind `authenticate` and returns 204 without a
  session (`src/auth/auth.router.ts:11`).
- `listMediaQuerySchema` is a plain `z.object`, so unknown query keys are
  dropped silently.
- Tests run on a real SQLite `test.db` that `vitest.global-setup.ts` deletes
  and recreates, so a test run rewrites files. Each test starts with
  `prisma.user.deleteMany()`; use `request.agent(app)` to keep the cookie.
- Every new endpoint, rule or error case gets a test, including the "another
  user's item" case for anything that reads or writes media.
- Add dependencies only for a clear need.
- Style is Prettier's (double quotes, semicolons, 80 columns, LF).
