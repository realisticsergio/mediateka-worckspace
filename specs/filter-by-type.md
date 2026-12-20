# Spec: filter the media list by type

ROADMAP task 3. Decisions below come from the owner's answers.

## Goal

Let a client read `GET /media` limited to one media type (`book`, `movie`,
`series` or `game`), in the same way `status` already limits the list.

## Scope

- One new optional query parameter on `GET /media`: `type`.
- `docs/openapi.yaml`, tests, `PRD.md` and `ROADMAP.md` change with the feature.

## Out of scope

Filtering by several types at once (`type=book,movie` or a repeated `type`),
any other filter, any change to the response shape, to sorting, or to other
endpoints. Changing the type of an item through `PATCH` already works and does
not change.

## Query parameter

| Name   | Values                            | Default                 |
| ------ | --------------------------------- | ----------------------- |
| `type` | `book`, `movie`, `series`, `game` | not set: no type filter |

- One value only, the same form as `status`.
- Values are case-sensitive and match the media types. The schema reuses
  `mediaTypeSchema`.
- An invalid value, including an empty `type=`, is a 400 `ValidationError`
  with the message under `errors.type`. An empty string is not treated as
  "not set".
- Unknown query keys are still dropped silently.

## Behavior rules

1. No `type`: the list is unchanged.
2. `type=<value>`: only items of that type are returned.
3. `type` works together with `status`, `sort`, `order`, `page` and `perPage`.
   Filters combine with logical AND. Sorting and the page window are applied
   to the filtered result.
4. `totalItems` and `totalPages` count the filtered items, so the totals match
   the list.
5. No match is not an error: the response is 200 with `items: []`,
   `totalItems: 0` and `totalPages: 0`.
6. The list stays scoped to the current user. Another user's items never
   appear and never affect the totals.

## Done when

- [ ] `GET /media?type=book` returns only books; the same holds for `movie`,
      `series` and `game`.
- [ ] Without `type`, items of every type are returned.
- [ ] `type` combines with `status`: only items that match both are returned.
- [ ] `type` combines with `sort=rating`: the filtered items keep the rating
      order, with unrated items last.
- [ ] `type` combines with `page` and `perPage`: `totalItems` and `totalPages`
      count the filtered items, and pages have no repeats or gaps.
- [ ] A type with no items returns 200, `items: []`, `totalItems: 0`,
      `totalPages: 0`.
- [ ] An invalid or empty `type` returns 400 with `errors.type`.
- [ ] Another user's items of the same type never appear and are not counted
      in `totalItems`.
- [ ] `docs/openapi.yaml` describes `type` with its values, says that filters
      combine and that the totals count the filtered items, and has an example
      with `type`.
- [ ] `PRD.md` lists filtering by type in the list view.
- [ ] `ROADMAP.md` marks the task `done`.

## Edge cases

- **Empty value** (`type=`): not a valid value, so 400 with `errors.type`.
- **Invalid value** (`type=music`, or wrong case such as `type=Book`): 400 with
  `errors.type`.
- **No match** (the user has no items of that type, or none that also match
  `status`): 200 with `items: []`, `totalItems: 0`, `totalPages: 0`.
- **With `status`:** both conditions must hold (AND). `type=book&status=completed`
  returns completed books only.
- **With `sort` and `order`:** the filter is applied first, then the order.
  `type=game&sort=rating&order=asc` returns games only, lowest rating first,
  unrated last. `order` without `sort` is still ignored.
- **With pagination:** `page` and `perPage` slice the filtered list. A page
  past the end returns 200 with `items: []`, and the totals still count the
  filtered items.
- **Repeated `type`** (`type=book&type=movie`) or a comma list
  (`type=book,movie`): not supported; the value is not a single valid type, so
  400 with `errors.type`.
- **Unknown query keys** next to `type` (for example `types=book`): dropped
  silently, so no type filter is applied.
