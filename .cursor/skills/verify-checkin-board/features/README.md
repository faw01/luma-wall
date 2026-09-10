# Check-in wall verification map

Baseline: `bun run test` is green from the repo root, the wall is running from `apps/wall`, and doctor passed.

- Login: `/login` answers 200, `/` redirects there, `/api/board` answers 401 without the cookie.
- Stage: after login, `?scene=<id>` pins a composition; every bot stays whole and clear of the title and counter.
- Arrivals: a roster change on Luma, or a signed webhook, ends in a `.welcome` card and a counter change on `/`.
- Credits: `verify:blob` proves one code per email under concurrent delivery; `verify:email` proves exactly one receipt per assignment.
