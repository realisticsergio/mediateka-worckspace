# PRD: mediateka-api

## Product

A REST API for one person's private list of books, movies, series and games.
Each user keeps their own list and never sees anyone else's. There is no
frontend, and the project runs locally only (no deployment).

## Core features

- Accounts: register, log in, log out, read the current user (`/auth/*`).
- Media list: create, read, update and delete items, each with a title, type
  (`book`, `movie`, `series`, `game`), status (`planned`, `in_progress`,
  `completed`), optional rating and completion date (`/media`).
- List view: filter by status and by type (`status`, `type`; one value each,
  combined with AND), sort by rating (`sort=rating`, `order=asc|desc`,
  default `desc`; items without a rating come last), paginate (`page`,
  `perPage`).
- API docs: Swagger UI at `/docs` and the raw OpenAPI file at
  `/docs/openapi.yaml`, both public.

## Business rules

1. Lists are private. Another user's item returns 404 and is never changed.
2. A rating is an integer from 1 to 5.
3. A rating exists only on `completed` items.
4. Becoming `completed` sets the completion date; staying `completed` keeps it.
5. Leaving `completed` clears the rating and the completion date.
6. A title is 1 to 100 characters after trimming. New items default to
   `planned`.
7. A session lasts 7 days.
8. An email is unique and compared in lower case. A password has at least 8
   characters.

## Open questions

The owner has not decided these. Current behavior is listed; do not change it
without an answer.

- Removing a rating from a `completed` item: not supported today; the rating
  goes away only when the item leaves `completed`.
- Setting `completedAt` by hand (for example for a book read long ago): not
  supported; the server sets it.
- Duplicates: two items with the same title and type are allowed.
- Deletion: permanent today; soft delete is undecided.
- Next task: to be set after this document.

Also unresolved: the owner said there are no tests, but the repository has
three test files (`src/auth/auth.router.test.ts`,
`src/media/media.router.test.ts`, `src/media/completion-rule.test.ts`).

## Business rules taken from code

- Rule 1: `src/media/media.service.ts:76-85` (`getById`, `where: { id, userId }`,
  404), `:105-127` (`update`), `:129-136` (`remove`).
- Rule 2: `src/media/media.schema.ts:9`.
- Rule 3: `src/media/completion-rule.ts:22-31` (rating on a non-completed item
  raises a `ZodError`, shown as 400).
- Rule 4: `src/media/completion-rule.ts:35-41` (stay completed) and `:43`
  (`completedAt: now`).
- Rule 5: `src/media/completion-rule.ts:32`.
- Rule 6: `src/media/media.schema.ts:7` and `:14`.
- Rule 7: `src/auth/auth.service.ts:9`.
- Rule 8: `src/auth/auth.schema.ts:3` and `:7`; a duplicate email gives 409 at
  `src/auth/auth.service.ts:48-53`.
- Pagination: `src/media/media.schema.ts:36-37` (`perPage` 1 to 100, default
  20).
- List filters: `status` and `type` (`src/media/media.schema.ts:32-33`) go into
  one `where` with `userId` (`src/media/media.service.ts:50`), so they combine
  with AND and the totals count only the filtered items. An unknown or empty
  value is a 400.
- List order: newest first when `sort` is not given
  (`src/media/media.service.ts:51,56`). `sort=rating` and `order`
  (`src/media/media.schema.ts:34-35`) order by rating, `desc` by default, with
  `nulls: "last"`, then newest first (`src/media/media.service.ts:53-56`).
- Every `/media` route requires a session: `src/media/media.router.ts:14`.
