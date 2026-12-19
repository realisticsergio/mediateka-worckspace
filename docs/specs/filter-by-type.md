# Spec: filter the media list by type

ROADMAP task 3. Decisions below come from the owner's answers.

## Goal

Let a client read `GET /media` limited to one media type (`book`, `movie`,
`series` or `game`), in the same way `status` already limits the list.

## Scope

- One new optional query parameter on `GET /media`: `type`.
- `listMediaQuerySchema` in `src/media/media.schema.ts` accepts it.
- The controller and `list` in `src/media/media.service.ts` pass it into the
  query.
- `docs/openapi.yaml`, tests, `PRD.md` and `ROADMAP.md` change with the code.

Out of scope: filtering by several types at once (`type=book,movie` or a
repeated `type`), any other filter, any change to the response shape, to
sorting, or to other endpoints. Changing the type of an item through `PATCH`
already works and does not change.

## Query parameter

| Name   | Values                            | Default                 |
| ------ | --------------------------------- | ----------------------- |
| `type` | `book`, `movie`, `series`, `game` | not set: no type filter |

- One value only, the same form as `status`.
- Values are case-sensitive and match `MediaType`. The schema reuses
  `mediaTypeSchema`.
- An invalid value, including an empty `type=`, is a 400 `ValidationError`
  with the message under `errors.type`.
- Unknown query keys are still dropped silently (`listMediaQuerySchema` stays
  a plain `z.object`).
- Parsed values reach the controller through `res.locals.query`, as today.

## Behavior rules

1. No `type`: the list is unchanged.
2. `type=<value>`: only items of that type are returned. The filter is added
   to the `where` clause next to `userId` and `status`.
3. `type` works together with `status`, `sort`, `order`, `page` and `perPage`.
   Filters combine with logical AND. Sorting and the page window are applied
   to the filtered result.
4. `totalItems` and `totalPages` count the filtered items. The `count` query
   uses the same `where` as `findMany`, so the totals match the list.
5. No match is not an error: the response is 200 with `items: []`,
   `totalItems: 0` and `totalPages: 0`.
6. The query stays scoped by `userId`. Another user's items never appear and
   never affect the totals.

## Code changes

- `src/media/media.schema.ts`: add `type: mediaTypeSchema.optional()` to
  `listMediaQuerySchema`.
- `src/media/media.service.ts`: add `type?` to `ListParams` (use the inferred
  `MediaType` value, as `MediaStatusValue` is used for `status`) and set
  `where = { userId, status, type }`. Keep `mediaSelect`, `orderBy` and the
  `count` query otherwise unchanged.
- `src/media/media.controller.ts`: it picks query fields one by one, so
  destructure `type` from `res.locals.query` and pass it to the service.
- `docs/openapi.yaml`: add a `type` parameter to `GET /media` that refers to
  `#/components/schemas/MediaType`, with a short description. Mention in the
  operation description that filters combine and that the totals count the
  filtered items. Add one example request with `type`.

## Tests

Add to `src/media/media.router.test.ts` inside `describe("GET /media")`
(`request.agent(app)` keeps the cookie; each test starts from an empty
database):

1. `type=book` returns only books, and the same for one other type, so that
   the filter is not hard-wired to a single value.
2. Without `type`, items of every type are returned.
3. `type` combines with `status`: only items that match both.
4. `type` combines with `sort=rating`: the filtered items keep the rating
   order, with unrated items last.
5. `type` with `page` and `perPage`: `totalItems` and `totalPages` count the
   filtered items, and pages have no repeats or gaps.
6. A type with no items returns 200, `items: []`, `totalItems: 0`,
   `totalPages: 0`.
7. `type=music` returns 400 with `errors.type`.
8. An empty `type=` returns 400 with `errors.type`.
9. Another user's items of the same type never appear in the list and are not
   counted in `totalItems`. Put this next to the existing "another user's
   items" tests.

`src/docs/docs.test.ts` keeps passing: no route is added or removed.

## Docs changes

- `PRD.md`, "List view": add "filter by type (`type`)". In "Business rules
  taken from code", add the schema and service lines for the new parameter and
  recheck every line reference in that section, because the code shifts.
- `ROADMAP.md`: mark "filter the media list by type" as `done` when finished.
- `CLAUDE.md`: no change expected. The `listMediaQuerySchema` trap still holds.

## Commits (straight to `main`)

1. This spec.
2. Implementation: schema, controller, service, OpenAPI, tests, `PRD.md` and
   `ROADMAP.md`.

## Checks

`npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`.
`format:check` may list only the six known vendored skill files.

## Open points for implementation

- Check that the empty `type=` really fails `z.enum` (Express 5 gives the
  empty string, not `undefined`). If it is dropped instead, add an explicit
  rule and tell the owner.
- Choose the type name for the service parameter: reuse an existing exported
  type from `media.schema.ts` if there is one, otherwise add
  `MediaTypeValue = z.infer<typeof mediaTypeSchema>`.
