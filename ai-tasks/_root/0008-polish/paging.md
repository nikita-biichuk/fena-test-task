# 0008 part 8. One pagination component

**Parent**: [spec.md](spec.md)

Added after the engineer asked for a page size choice and a jump to the last page on every list.

## Acceptance criteria

- **AC-30**: every paged list in the web app (every admin list, my orders, my payments, my refunds) uses one pagination component from `shared/ui`: a shadcn Select labelled "Rows per page" with 10, 20 and 50 (default 20), and First, Previous, Next and Last buttons with accessible names that say the list (for example "Last page of orders"). First and Previous are disabled on the first page, Next and Last on the last page. The page size is kept in the URL (`?limit=`), so Back and reload keep it; changing it goes back to the first page. The shop catalog stays unpaged. (`test`)
- **AC-31**: Last is served by the keyset paging, with no totals, no `OFFSET` and no `count(*)`. A list request can ask for its last page with the reserved cursor `last`, which carries no boundary row and is always read against the list, sort, direction and filters of the request it comes with (amended after review: binding a value that holds no position protects nothing, and a server issued last cursor would touch every list service); the server reads the sort backwards and answers the final `limit` rows in normal order, with `nextCursor: null` and a working `prevCursor`. The last page may overlap the page before it when the row count is not a multiple of the page size. A damaged copy of `last` is 400 `INVALID_CURSOR`. Walking back from the last page ends on the real first page, never on a short page that only looks like the first. The API limit bounds (1 to 100) stay. (`test`: the cursor paging integration test walks every list from Last back to First, and the plan test shows an `Index Cond` on a last page)
- **AC-30a**: Rows per page and the four buttons sit on one line at every width. When the list is narrow, the buttons show only their icons and keep their accessible names; the status line goes above them. (`verify`)
- **AC-32**: no page numbers and no "x of y" totals anywhere; a status line may say what is shown (for example "Showing 20 orders"). (`review`)

## Left to the builder

The reserved cursor's shape, the component's layout on small screens, and the status line wording.
