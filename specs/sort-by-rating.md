# Spec: sort the media list by rating

ROADMAP task 2. Decisions below come from the owner's answers.

## Goal

Let a client read `GET /media` ordered by rating, best or worst first, without
changing the default order for existing clients.

## Scope

- Two new optional query parameters on `GET /media`: `sort` and `order`.
- `docs/openapi.yaml`, tests, `PRD.md` and `ROADMAP.md` change with the feature.

## Out of scope

Sorting by other fields (`title`, `createdAt`, `completedAt`), filtering by type
(a separate ROADMAP task), any change to the response shape, to the rating rules
or to other endpoints.

## Query parameters

| Name    | Values        | Default                                 |
| ------- | ------------- | --------------------------------------- |
| `sort`  | `rating`      | not set: order stays as it is today     |
| `order` | `asc`, `desc` | `desc` (used only when `sort` is given) |

- `sort=rating` without `order` behaves as `order=desc`: highest rating first.
- `order` without `sort` is accepted and ignored (no error).
- An invalid `sort` or `order` value is a 400 `ValidationError` with the
  message under `errors.sort` or `errors.order`.
- Unknown query keys are still dropped silently.

## Ordering rules

1. No `sort`: newest first (`createdAt desc, id desc`). Identical to the
   behavior before this feature.
2. `sort=rating`: order by `rating` in the requested direction, then newest
   first (`createdAt desc, id desc`) as the tie-breaker. The tie-breaker keeps
   pages stable.
3. Items with no rating (every `planned` and `in_progress` item, and
   `completed` items without a rating) always come last, for both `asc` and
   `desc`.
4. Sorting combines with `status` and pagination. The filter and the page
   window are applied to the sorted result. `totalItems` and `totalPages` do
   not depend on `sort` or `order`.
5. The list stays scoped to the current user. Nothing about privacy changes.

Example: ratings 3, null, 5, 1, null, 5 sorted by `rating` desc give 5, 5, 3, 1,
null, null; equal ratings and the nulls keep newest first. With `order=asc`:
1, 3, 5, 5, null, null.

## Done when

- [ ] `GET /media?sort=rating` returns the highest rating first, the same as
      `sort=rating&order=desc`.
- [ ] `GET /media?sort=rating&order=asc` returns the lowest rating first.
- [ ] Items without a rating come last for both `asc` and `desc`.
- [ ] Items with equal ratings, and the group without a rating, are ordered
      newest first.
- [ ] Without `sort` the order is unchanged: newest first.
- [ ] `sort=rating` works together with `status` and with `page` and
      `perPage`: pages follow one global order, with no repeats or gaps, and
      `totalItems` is the same as without `sort`.
- [ ] Another user's items never appear in a sorted list, and their ratings do
      not change the order.
- [ ] Invalid `sort` or `order` values return 400 with `errors.sort` or
      `errors.order`.
- [ ] `docs/openapi.yaml` describes `sort` and `order` with their values and
      defaults, the null-last rule and the tie-breaker, and has an example with
      `sort=rating`. The "newest first" note says it applies when `sort` is not
      given.
- [ ] `PRD.md` lists sorting by rating in the list view and the pagination note
      says newest first is the order when `sort` is not given.
- [ ] `ROADMAP.md` marks the task `done`.

## Edge cases

- **Items without a rating:** `rating = null` always comes last, for `asc` and
  for `desc`. Example with `asc`: 1, 3, 5, null (not null, 1, 3, 5).
- **Equal ratings:** items with the same rating are ordered newest first, in
  both directions. The same holds inside the group without a rating.
- **`sort` is not `rating`** (for example `sort=title`): 400 with `errors.sort`.
- **`order` is not `asc` or `desc`** (for example `order=up`): 400 with
  `errors.order`.
- **Empty value** (`sort=` or `order=`): not a valid value, so 400 with
  `errors.sort` or `errors.order`.
- **`order` without `sort`:** 200 with the default order (newest first); `order`
  is ignored, even `order=asc`.
- **`order=up` without `sort`:** still 400, because `order` is validated
  whether or not `sort` is given.
- **Empty list** (no items, or none match `status`): 200 with `items: []`,
  `totalItems: 0`, `totalPages: 0`, with or without `sort`.
- **Page past the end** with `sort=rating`: 200 with `items: []`; the totals
  stay as they are without `sort`.
- **All items without a rating:** the order is newest first, for `asc` and
  `desc`.
- **Unknown query keys** next to `sort` (for example `sortBy=rating`): dropped
  silently, so the default order applies.
