# Spec: sort the media list by rating

ROADMAP task 2. Decisions below come from the owner's answers.

## Goal

Let a client read `GET /media` ordered by rating, best or worst first, without
changing the default order for existing clients.

## Scope

- Two new optional query parameters on `GET /media`: `sort` and `order`.
- `listMediaQuerySchema` in `src/media/media.schema.ts` accepts them.
- `list` in `src/media/media.service.ts` builds `orderBy` from them.
- `docs/openapi.yaml`, tests, `PRD.md` and `ROADMAP.md` change with the code.

Out of scope: sorting by other fields (`title`, `createdAt`, `completedAt`),
filtering by type (a separate ROADMAP task), any change to the response shape,
to the rating rules or to other endpoints.

## Query parameters

| Name    | Values        | Default                                 |
| ------- | ------------- | --------------------------------------- |
| `sort`  | `rating`      | not set: order stays as it is today     |
| `order` | `asc`, `desc` | `desc` (used only when `sort` is given) |

- `sort=rating` without `order` behaves as `order=desc`: highest rating first.
- `order` without `sort` is accepted and ignored (no error).
- An invalid `sort` or `order` value is a 400 `ValidationError` with the
  message under `errors.sort` or `errors.order`. Both use `z.enum`.
- Unknown query keys are still dropped silently
  (`listMediaQuerySchema` stays a plain `z.object`).
- Parsed values reach the controller through `res.locals.query`, as today.

## Ordering rules

1. No `sort`: `createdAt desc, id desc`. Identical to current behavior.
2. `sort=rating`: order by `rating` in the requested direction, then by
   `createdAt desc, id desc` as the tie-breaker. The tie-breaker keeps pages
   stable.
3. Items with `rating = null` (every `planned` and `in_progress` item, and
   `completed` items without a rating) always come last, for both `asc` and
   `desc`. Prisma needs `nulls: "last"` explicitly, because SQLite sorts NULL
   first on `asc` by default.
4. Sorting combines with `status` and pagination. The filter and the page
   window are applied to the sorted result. `totalItems` and `totalPages` do
   not depend on `sort` or `order`.
5. The query stays scoped by `userId`. Nothing about privacy changes.

Example: ratings 3, null, 5, 1, null, 5 sorted by `rating` desc give 5, 5, 3, 1,
null, null; equal ratings and the nulls keep newest first. With `order=asc`:
1, 3, 5, 5, null, null.

## Code changes

- `src/media/media.schema.ts`: add `sort: z.enum(["rating"]).optional()` and
  `order: z.enum(["asc", "desc"]).optional()` to `listMediaQuerySchema`. The
  `desc` default for `order` is applied in the service, so the schema does not
  turn "not given" into a value that looks like a choice.
- `src/media/media.service.ts`: extend `ListParams` with `sort` and `order`;
  build `orderBy` as rule 1 or 2 above. Keep `mediaSelect` and the `count`
  query unchanged.
- The controller passes `res.locals.query` through; change it only if it picks
  fields one by one.
- `docs/openapi.yaml`: add `sort` and `order` to the `GET /media` parameters
  with their values and defaults, and add a note on null ratings coming last
  and on the tie-breaker. Add one request example with `sort=rating`. Update
  the existing "newest first" sentence to say it is the order when `sort` is
  not given.

## Tests

Add to `src/media/media.router.test.ts` (`request.agent(app)` keeps the cookie;
each test starts from an empty database):

1. `sort=rating` without `order` returns highest rating first.
2. `sort=rating&order=desc` equals the default direction.
3. `sort=rating&order=asc` returns lowest rating first.
4. Items without a rating come last for both `asc` and `desc`.
5. Equal ratings (and the null group) are ordered newest first.
6. No `sort`: the order is unchanged, newest first.
7. `order=asc` without `sort` returns the default order and 200.
8. `sort=title` and `order=up` each return 400 with `errors.sort` or
   `errors.order`.
9. `sort=rating` works together with `status=completed` and with `page` and
   `perPage`: pages follow one global order, with no repeats or gaps, and
   `totalItems` is the same as without `sort`.
10. Another user's items never appear in a sorted list, and their ratings do
    not change the order.

`src/docs/docs.test.ts` keeps passing: no route is added or removed.

## Docs changes

- `PRD.md`, "List view": add "sort by rating (`sort`, `order`)", with the
  null-last rule. In "Business rules taken from code", add the schema and
  service lines for the new parameters. Update the pagination note: newest
  first is the order when `sort` is not given.
- `ROADMAP.md`: mark "sort the media list by rating" as `done` when finished.
- `CLAUDE.md`: no change expected. The `listMediaQuerySchema` trap still holds.

## Commits (straight to `main`)

1. This spec.
2. Implementation: schema, service, OpenAPI, tests, `PRD.md` and `ROADMAP.md`.

## Checks

`npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`.
`format:check` may list only the six known vendored skill files.

## Open points for implementation

- Confirm that Prisma 7 with SQLite supports `{ rating: { sort, nulls: "last" } }`
  in `orderBy`. If it does not, fall back to `$queryRaw` or an in-memory sort
  for the page, and tell the owner before choosing.
- Check whether the controller forwards the whole `res.locals.query` or picks
  fields.
