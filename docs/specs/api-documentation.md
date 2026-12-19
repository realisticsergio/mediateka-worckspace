# Spec: API documentation (OpenAPI + Swagger UI)

ROADMAP task 1. Decisions below come from the owner's answers.

## Goal

Describe every endpoint in `docs/openapi.yaml` and serve a Swagger UI page, so
the API can be read and tried in a browser. The description and the code change
together.

## Scope

- `docs/openapi.yaml`: hand-written OpenAPI **3.1**, in **English**.
- Two routes, public (no session), mounted in `src/app.ts` before `notFound`:
  - `GET /docs`: Swagger UI.
  - `GET /docs/openapi.yaml`: the raw file.
- New dependencies: `swagger-ui-express` and a YAML parser (`yaml` or
  `js-yaml`), plus their `@types/*` packages if needed. No others.
- A test that keeps the description and the code in step.
- A rule in `CLAUDE.md`, and `/docs` added to the endpoint list in `PRD.md`.

Out of scope: generating the description from Zod schemas, authentication for
`/docs`, any change to existing endpoint behavior.

## Document contents

### Security

`components.securitySchemes.sessionCookie`: `type: apiKey`, `in: cookie`,
`name: session`. All `/media` routes and `GET /auth/me` use it. The top-level
`info.description` explains how to try it: Swagger UI cannot set the cookie
itself, so call `POST /auth/login` (or `/auth/register`) first; the browser
stores the `httpOnly` cookie and sends it with later requests from the same
origin. A session lasts 7 days.

### Endpoints

| Method | Path             | Auth | Success               |
| ------ | ---------------- | ---- | --------------------- |
| POST   | `/auth/register` | no   | 201 user, sets cookie |
| POST   | `/auth/login`    | no   | 200 user, sets cookie |
| POST   | `/auth/logout`   | no   | 204, clears cookie    |
| GET    | `/auth/me`       | yes  | 200 user              |
| GET    | `/media`         | yes  | 200 page of items     |
| POST   | `/media`         | yes  | 201 item              |
| GET    | `/media/{id}`    | yes  | 200 item              |
| PATCH  | `/media/{id}`    | yes  | 200 item              |
| DELETE | `/media/{id}`    | yes  | 204                   |

`/docs` and `/docs/openapi.yaml` are not described in the YAML (they serve it).

### Schemas (`components.schemas`)

- `User`: `id` (integer), `email`.
- `MediaType`: `book | movie | series | game`.
- `MediaStatus`: `planned | in_progress | completed`.
- `MediaItem`: `id`, `title`, `type`, `status`, `rating` (integer 1-5 or null),
  `completedAt` (date-time or null), `createdAt`, `updatedAt`. No `userId`.
- `MediaPage`: `items`, `page`, `perPage`, `totalItems`, `totalPages`.
- `RegisterRequest`: `email` (email, stored lower case), `password` (min 8).
- `LoginRequest`: `email`, `password` (min 1).
- `CreateMediaRequest`: `title` (1-100 after trimming), `type`, `status`
  (default `planned`), `rating` (optional, 1-5).
- `UpdateMediaRequest`: the same fields, all optional, at least one required.
- `Error`: `{ message }`.
- `ValidationError`: `{ message, errors: { <field>: [messages] } }`.

Request bodies set `additionalProperties: false` (the code uses
`z.strictObject`).

### Responses

Describe every code the code returns, reuse `components.responses`:

- 400 `ValidationError`: bad body, query or id; unknown body fields; empty
  `PATCH` body; malformed JSON (`errors.body`).
- 401 `Error`: missing, invalid or expired session.
- 404 `Error`: item not found or belongs to another user.
- 409 `Error`: `POST /auth/register` with an email that already exists.
- 401 on `POST /auth/login` for wrong credentials: check the message in
  `auth.service.ts` and use it verbatim in the example.

Each operation has at least one request example and one response example.

### Behavior notes (in operation or field descriptions)

- `POST /auth/logout` is not behind authentication and returns 204 even with no
  session.
- `GET /media`: `status` filters; `page` default 1; `perPage` 1-100, default
  20; newest first. Unknown query keys are dropped silently (not an error).
- Another user's item gives 404, never 403, on get, update and delete.
- Business rules from PRD.md in the field descriptions:
  - `rating` exists only on `completed` items; a rating on a non-completed
    item is a 400.
  - Becoming `completed` sets `completedAt`; staying `completed` keeps it.
  - Leaving `completed` clears `rating` and `completedAt`.
  - `completedAt` is set by the server and cannot be sent.
  - The rating cannot be removed from a `completed` item.
  - Deletion is permanent.
  - Duplicate title and type are allowed.
- `{id}` is an integer from 1 to 2147483647.

## Tests

New file `src/docs/docs.test.ts` (tests sit next to the code):

1. `docs/openapi.yaml` parses and declares `openapi: 3.1.x`.
2. The set of (method, path) pairs in the YAML equals the set of routes in the
   Express app (read from the router stacks, with `:id` mapped to `{id}`),
   excluding `/docs*`. A route missing from the YAML, or a YAML operation
   without a route, fails the test.
3. `GET /docs/openapi.yaml` returns 200 and the file content without a session.
4. `GET /docs/` returns 200 HTML without a session.
5. Existing behavior is unchanged: an unknown path still returns 404
   `Route not found`.

The "another user's item" case does not apply: no media is read or written.

## Rule for CLAUDE.md

Add under "Traps" or a new short section: any change to an endpoint, schema,
status code or business rule updates `docs/openapi.yaml` in the same change;
the docs test fails otherwise. Also add `docs/openapi.yaml` and the `/docs`
routes to "Reuse" if useful.

## PRD.md change

Add `/docs` (Swagger UI) and `/docs/openapi.yaml` to the list of endpoints in
"Core features". Mark ROADMAP task 1 as done when finished.

## Commits (straight to `main`)

1. This spec.
2. Implementation: dependencies, YAML, routes, test, CLAUDE.md and PRD.md
   edits.

## Checks

`npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`.
Prettier must accept `docs/openapi.yaml` and the new test file.

## Open points for implementation

- Choose `yaml` or `js-yaml` (prefer the one with built-in types).
- Confirm the exact 401 message for failed login in `auth.service.ts`.
- Mounting order: `/docs` must come before `notFound`.
