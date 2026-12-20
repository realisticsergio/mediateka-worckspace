# Spec: API documentation (OpenAPI + Swagger UI)

ROADMAP task 1. Decisions below come from the owner's answers.

## Goal

Describe every endpoint in `docs/openapi.yaml` and serve a Swagger UI page, so
the API can be read and tried in a browser. The description and the code change
together.

## Scope

- `docs/openapi.yaml`: hand-written OpenAPI **3.1**, in **English**, parsed with
  the `yaml` package.
- Two public routes (no session), reachable before the "route not found"
  handler:
  - `GET /docs`: Swagger UI.
  - `GET /docs/openapi.yaml`: the raw file.
- A check that keeps the description and the code in step.
- A project rule: any change to an endpoint, schema, status code or business
  rule updates `docs/openapi.yaml` in the same change.
- `/docs` and `/docs/openapi.yaml` are listed among the endpoints in `PRD.md`.

## Out of scope

- Generating the description from Zod schemas.
- Authentication for `/docs`.
- Any change to existing endpoint behavior.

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

Request bodies set `additionalProperties: false`: unknown fields are rejected.

### Responses

Every status code the API returns is described, with shared definitions in
`components.responses`:

- 400 `ValidationError`: bad body, query or id; unknown body fields; empty
  `PATCH` body; malformed JSON (`errors.body`).
- 401 `Error` (`Unauthorized`): missing, invalid or expired session on a
  protected endpoint.
- 401 `Error` (`Invalid email or password`): `POST /auth/login` with wrong
  credentials. The example uses this message verbatim.
- 404 `Error`: item not found or belongs to another user.
- 409 `Error`: `POST /auth/register` with an email that already exists.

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

## Done when

- [ ] `docs/openapi.yaml` parses and declares `openapi: 3.1.x`.
- [ ] The set of (method, path) pairs in the YAML equals the set of routes in
      the Express app (excluding `/docs*`); a route missing from the YAML, or a
      YAML operation without a route, fails the automated check.
- [ ] `GET /docs/openapi.yaml` without a session returns 200, content type
      `application/yaml`, and exactly the content of `docs/openapi.yaml`.
- [ ] `GET /docs/` without a session returns 200 HTML that contains the Swagger
      UI page.
- [ ] An unknown path outside `/docs` (for example `GET /nope`) still returns
      404 `{ "message": "Route not found" }`.
- [ ] All nine endpoints in the table above are described, each with at least
      one request example and one response example.
- [ ] Every status code listed under "Responses" appears in the operations that
      can return it.
- [ ] `sessionCookie` is declared and applied to `GET /auth/me` and all
      `/media` operations, and to no other operation.
- [ ] The failed-login example shows `Invalid email or password`.
- [ ] `PRD.md` lists `/docs` and `/docs/openapi.yaml` among the endpoints.
- [ ] The rule about updating `docs/openapi.yaml` together with the code is
      written in the project instructions.

## Edge cases

- **Protected endpoint tried in Swagger UI without logging in:** the request
  returns 401 `{ "message": "Unauthorized" }`. The description in
  `info.description` tells the reader to call `POST /auth/login` or
  `POST /auth/register` first.
- **Expired session (older than 7 days) in Swagger UI:** the same 401; the
  reader logs in again.
- **Logout without a session:** `POST /auth/logout` still returns 204.
- **Wrong credentials in `POST /auth/login`:** 401
  `{ "message": "Invalid email or password" }`, never revealing whether the
  email exists.
- **`/docs` without a trailing slash:** redirects (301) to `/docs/`.
- **Unknown path under `/docs`** (for example `/docs/unknown` or
  `/docs/openapi.json`): the Swagger UI page is served with 200, not a 404. The
  only raw file route is `/docs/openapi.yaml`.
- **Unknown path outside `/docs`:** 404 `{ "message": "Route not found" }`
  (unchanged).
- **A new or changed endpoint without an update to `docs/openapi.yaml`:** the
  automated check fails.
- **Try-it-out for an item of another user:** 404, the same as for a missing
  item.
