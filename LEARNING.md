# Learning Log

What I've practiced building **Family Cookbook**: a real app for a real user (my mother-in-law), built alongside Claude Code. It's kept honest on purpose: each skill notes whether **I wrote it** or **Claude wrote it and I reviewed it**, so I can talk about it confidently in interviews.

---

## 1. Skills practiced so far

### Databases & SQL (Postgres via Supabase)
| Skill | Where in the repo | Who |
|---|---|---|
| Designing tables with types, defaults and `not null` | `supabase/migrations/*.sql` | Claude (profiles, recipes); **me** (reviews, reactions) |
| Foreign keys and choosing `on delete cascade` | `reviews.recipe_id`, `reactions.user_id` | **me** |
| `check` constraints to reject bad data at the database level | `rating between 1 and 5`, `kind in (...)` | **me** |
| Unique and **composite primary keys** | `unique (recipe_id, user_id)`, `primary key (user_id, recipe_id, kind)` | **me** |
| Triggers (auto-set `updated_at`, auto-create a profile on sign-up) | both migrations | Claude wrote it; **I reused the trigger function** |
| Migrations as version-controlled schema changes | `supabase/migrations/` | **me** (ran `db push`, fixed failures) |
| A **SQL view** with aggregation (`avg`, `count(*) filter (where …)`, `coalesce`), aggregating each table in its own subquery *before* joining to avoid join fan-out | `recipe_stats` (migration `20261115120000`) | Claude wrote it; **I hand-checked** the numbers, including a fan-out case |
| `security_invoker = true`, so a view runs with the caller's RLS instead of the view owner's | `recipe_stats` | Claude wrote it; I can explain why it matters |

### Security: Row Level Security (RLS) and authorization
| Skill | Notes |
|---|---|
| Enabling RLS and writing policies per command (select / insert / update / delete) | **I wrote** 7 policies for reviews and reactions |
| `using` (which existing rows you may touch) vs `with check` (is the new row valid) | Learned why update needs **both**: otherwise a user can reassign their row to someone else |
| Least privilege: no update policy on reactions, since they're only added or removed | **My design decision** |
| Column-level privileges: users can rename themselves but not change their own `role` | Claude wrote it; I can explain why RLS alone isn't enough |
| Keeping secrets out of the repo: `.env.local` gitignored, publishable vs secret keys | Set up together |
| Verifying security with tests, not assumptions: probing the API as an anonymous user | Claude ran the probes; I can explain each result |
| **Testing RLS as real users** (editor vs family, two browsers, F12 console) | **I ran** all 13 tests and predicted each result first; Claude wrote most of the queries |
| Reading *how* a request was blocked: insert → `42501`; update/delete → no error + `[]`; duplicate → `23505`; missing column grant → `42501` permission denied | **me** (learned by predicting, then comparing) |
| Auth guards are for the user experience; the database (RLS) is the real gate | Can explain why bypassing `RequireAuth` in the browser still returns nothing |

### Frontend tooling
- Scaffolding a **React 19 + TypeScript + Vite** app; what `index.html` → `main.tsx` → `App.tsx` does
- Client-side routing with **React Router**, including a **layout route** as a sign-in guard (`RequireAuth`, Claude wrote it)
- **React Context + a custom hook** (`AuthProvider`, `useAuth()`): Claude wrote it; **I used it** in the header and can explain why a context change re-renders every component that reads it
- **`useEffect` with subscriptions:** the effect runs once and registers a listener; the *listener* fires on every sign-in/out; cleanup runs only on unmount
- **Magic-link auth flow** (Supabase, invite-only): **I wrote** the login form (controlled input, `idle | sending | sent | error` status, disabled button while sending, error logging)
- **Conditional rendering:** **I wrote** the "Signed in as … / Sign out" header, and chose to render on `profile` instead of `session` to avoid a blank-name flash
- **Generating TypeScript types from the database schema** (`npm run gen:types`), so the frontend and database can't drift apart silently
- Linting (oxlint) and type-checking as a gate before every commit

### Frontend: fetching and showing data (milestone 4, **I wrote both pages**)
| Skill | Where in the repo | Notes |
|---|---|---|
| Fetching in `useEffect` with an `ignore` flag so a late, stale response can't overwrite newer data | `RecipeListPage`, `RecipeDetailPage` | Can explain why StrictMode fires every request twice in dev |
| Modelling loading / error / empty / data states, with `null` meaning "not loaded" and `[]` meaning "loaded, nothing there" | `RecipeListPage` | |
| Async timing: code after `.then(...)` runs *before* the response; only code inside the callback runs after | `RecipeDetailPage` | Learned from a bug (see stories) |
| TypeScript narrowing: each early `return` should check one variable, so the compiler can prove a value isn't null | `RecipeDetailPage` | |
| Choosing a state type: compared hand-written, `Pick<Tables<…>>`, full row and `QueryData`; picked `Pick` | `RecipeListPage` | Full row for the detail page, where I select `*` |
| URL params with `useParams` and a `[id]` dependency, so the effect re-runs when the URL changes | `RecipeDetailPage` | |
| `.single()` vs `.maybeSingle()`: "not found" as an error vs as `data: null` | `RecipeDetailPage` | Chose `maybeSingle` to show a friendly "not found" |
| Rendering lists: `.map` with `( )` for an implicit return vs `{ }` needing `return`; `key` props; when an index key is safe | both pages | Index keys are fine for read-only lists, not for the editable ones in milestone 5 |
| JSX details: template literals need backticks **and** `{ }`; `0 && …` renders a literal `0`, so check `!== null` | both pages | |

### Frontend: forms, editable lists and photo upload (milestone 5)
| Skill | Where in the repo | Who |
|---|---|---|
| One form for both "new" and "edit": converting a database row to form state and back (`toForm` / `toRow`) | `RecipeEditPage` | Claude wrote it; **I added** the blank-title check and the error message split |
| A second route guard nested inside the first (`RequireEditor` inside `RequireAuth`) | `src/auth/RequireEditor.tsx` | Claude wrote it; **I tested** every case |
| Editing arrays in state without mutating them: `map` to change one item, `filter` to remove, `[...a, x]` to add, copy + swap to reorder | `RecipeEditPage` list editor | **me**. Claude wrote `setIngredient` as a worked example; I wrote add, remove and both moves (moveDown without looking) |
| Stable `key`s for editable lists (`{ id, text }` rows) instead of index keys | `RecipeEditPage` | **me** |
| Generalizing two copies of code into shared functions with a parameter (`list: 'ingredients' \| 'steps'`, `prev[list]`) | `RecipeEditPage` | **me**, the steps list built from a plan without looking at the ingredient code |
| Cleaning input on save: trim and drop blank rows | `listItemToStringArr` | **me** |
| Resizing images in the browser with a canvas, so every upload is a small JPEG (also strips GPS data) | `src/lib/photos.ts` | Claude wrote it; **I traced it** with `console.log`s (see below) |
| `File` / `Blob`: bytes plus a MIME `type`; `toBlob(cb, 'image/jpeg')` sets the type the bucket checks | `photos.ts` | Claude wrote it; **I verified** each value in the console |
| A private Storage bucket with RLS, MIME and size limits, shown through short-lived signed URLs | migration `20261030120000`, `getPhotoUrl` | Claude wrote it; **I ran** all the Storage RLS tests |
| Ordering steps so a failure always leaves a safe state (upload new → point to it → delete old) | `RecipeEditPage` save | Claude wrote it; **I can explain** why the delete comes last |

### Frontend: reviews and reactions (milestone 6)
| Skill | Where in the repo | Who |
|---|---|---|
| A **controlled component**: no state of its own, `value` + optional `onChange` props, display-only when `onChange` is missing | `StarRating` | **me**, from my own plan |
| Planning a component in plain-English comments before coding (props, state, load, save, events) | `ReviewForm.tsx` in commit `064e063` (removed once built) | **me** for most of it; Claude filled the gaps (`onConflict`, an `idle` status, the effect's deps) |
| One `status` union (`'loading' \| 'idle' \| 'saving' \| 'saved' \| 'error'`) instead of separate booleans that can contradict each other | `ReviewForm` | **me** |
| **Upsert** with `onConflict` on a unique pair: insert the first time, update every time after | `ReviewForm` save | **me** (Claude gave the skeleton for the save function); I predicted one row and a changing `updated_at`, and checked it in the database |
| A form with `onSubmit` + `preventDefault()`, a disabled button while saving, and a validation message | `ReviewForm` | **me**. Using a `<form>` was my idea |
| `useEffect` dependency arrays: every outside value the effect reads goes in the array | `ReviewForm` load | **me**, after a refresher |
| A **join** in a select (`profiles(display_name)`) that follows a foreign key and nests the related row | `ReviewList` | Claude wrote it; I can explain it |
| Refreshing a sibling component: the parent holds a counter, one child bumps it (`onSaved`), the other has it in its deps | `RecipeDetailPage` | Claude wrote it; I can explain it |
| Toggles as insert/delete only (no update), updating the screen only after the database agrees | `ReactionButtons` | Claude wrote it, on top of my no-update-policy design from milestone 2 |

### Frontend: the Statistics page and column sorting (milestone 7)
| Skill | Where in the repo | Who |
|---|---|---|
| An editor-only page: a route inside `RequireEditor`, and a header link only she sees | `StatsPage`, `App.tsx` | Claude wrote it |
| Sort state as a column + direction, with a click handler: same column flips, a new column picks a sensible start (numbers highest first, titles A–Z) | `setColumn` | **me**, from my own plan. I caught that a new column always reset to ascending by comparing the code with my plan |
| **Compare functions** for `toSorted`: negative = `a` first, positive = `b` first, 0 = equal; `localeCompare` for text, subtraction for numbers | `sortedRows` | **me**. Claude explained the rule with examples and gave a skeleton with blanks for the null checks; I worked out the null table and wrote the rest |
| Keeping rows with no rating at the bottom in **both** directions: the null checks return early, *before* the direction flip | `sortedRows` | **me**. I predicted that flipping the whole result would move them to the top, then designed around it |
| **Derived values instead of state:** the sorted list and the header arrow are worked out on each render from `rows`, `sortColumn` and `isAscending`, so nothing has to be kept in sync | `sortedRows`, `displayColumnInfo` | **me**. I nearly used five booleans for the arrows, then saw `sortColumn` already held the answer |
| `typeof` narrowing, so TypeScript knows a value is a string or a number before using it | `sortedRows` | **me**, after researching how `localeCompare` works |
| Reading lint warnings as bug reports: `no-unused-expressions` flagged a ternary whose result I never saved | `sortedRows` | **me** (see stories) |

### Deployment and operations (milestone 8)
| Skill | Where in the repo | Who |
|---|---|---|
| Deploying a static Vite app to Netlify from GitHub, with production environment variables | Netlify dashboard, `netlify.toml` | **me** (dashboard, env vars, Supabase redirect URLs, live smoke test); Claude wrote `netlify.toml` |
| **SPA fallback:** a 200 rewrite to `index.html`, so refreshing on `/recipes/abc` reaches React Router instead of a 404 | `netlify.toml` | Claude wrote it; **I tested** it with F5 on the live site |
| Build-time vs run-time config: `VITE_*` values are baked into the bundle, so changing one means rebuilding | Netlify env vars | Learned from my first deploy, which ran before I'd added them |
| Working out what a keep-alive must do: reach Postgres itself, not just the website | design discussion | **me**, with guided questions (see stories) |
| `security definer` as a narrow "vending machine": one fixed action that bypasses RLS, with no input to steer it | `keep_alive()`, migration `20261118120000` | Claude wrote it; **I can explain** why it fails silently without it |
| Least privilege for a **public** key: `anon` can only press one button that rewrites one timestamp | `grant execute … to anon` | Claude wrote it; I worked out the table design (id + `last_ping`, insert the row first) |
| A scheduled serverless function calling a database function over REST | `netlify/functions/keep-alive.mts` | Claude wrote it |

### Design and CSS (milestone 9)
| Skill | Where in the repo | Who |
|---|---|---|
| Designing in **Figma** from scratch: frames, auto layout, colour and text styles, phone and desktop versions of each page | Figma (list page, recipe page, review form) | **me** |
| Turning a design into CSS: custom properties named by role (`--accent`, `--card-bg`), Google Fonts, a single 768px breakpoint, one centred 1200px column | `index.css` sections 1–2 | **me**, with Claude reading my Figma panels and reviewing |
| **CSS Grid** for page layout: `auto-fill` + `minmax(min(300px, 100%), 1fr)` cards that need no tablet design; `grid-template-areas` so the photo spans rows on desktop while the HTML keeps phone order | `.recipe-grid`, `.recipe-top`, `.recipe-method` | **me** (worked out the blank `1fr` row from my own Figma) |
| Debugging layout with the **DevTools grid overlay**: an empty `auto` row is 0px but keeps a gap on each side, so a missing description doubled the space | `.recipe-top` | **me** (explained it from the overlay; chose margins over row gaps as the fix) |
| **Specificity:** `.recipe-page p` (class + element) beat my `.recipe-description` (class) even though mine came later; found it struck through in the Styles panel | `.recipe-page .recipe-description` | **me**, after Claude explained the rule |
| Flex vs grid sizing: a `width` in a flex row is only a starting size because of `flex-shrink`; a grid column of `427px` is exact | `.recipe-method` | **me** (switched to grid) |
| Selector details: a space means "inside", `p.class` means "a `p` with that class", a comma separates whole selectors (`.a ol, ul` styled every `ul`) | various | **me**, fixed after review |
| Inheritance: `font: inherit` made inputs copy their label's serif font; override after the shorthand | `.recipe-form input` | **me**, after Claude explained why |
| Styling browser-built parts with pseudo-elements (`::file-selector-button`) and attribute selectors (`input[type='file']`) | edit page | **me** |
| Hover only where it exists (`@media (hover: hover)`), `:active` after it so a press beats the lift, a keyframe fade for mounted elements, off for `prefers-reduced-motion` | sections 6, 10 | **me** (Claude explained the ordering) |
| **Text that follows the reader's settings:** `:root` font at `100%` (a `16px` root ignored her browser setting) and every font size in `rem` | `index.css` | Claude wrote it at my request, after I tested with Safari's text zoom and told Claude the editor uses large text |
| **Replacing a UI after tester feedback:** the ingredient/step editors (inputs + ×/Move up/Move down) became one text box per list, one item per line: `join('\n')` on load, `split → map(trim) → filter` on save | `RecipeEditPage` (`toForm`, `saveStringList`) | **me**, planned first (state as a string, not converted per keystroke; trim before filter); Claude removed the leftovers |
| Per-state UI planning: one `status` drives every screen (idle / sending / sent / error); the form disappears once sent; typing clears an error, but only from `'error'` | `LoginPage` | **me** |

### Professional workflow
- **Git:** conventional commits (`feat(db): …`, `chore: …`), one commit per milestone, pushed to GitHub
- **Reading error messages:** used `SQLSTATE 42883` and `At statement: 4` to find a typo
- **Transactions:** a failed migration rolls back completely, so a broken push leaves nothing half-applied
- Writing project docs: `README.md`, `.env.example`, `CLAUDE.md`
- **Code style as a team decision:** I chose 4-space indentation and semicolons. Claude applied it in a separate `chore:` commit (so the feature diff stayed clean) and added `.editorconfig`

### AI-assisted development with Claude Code
This is a skill in itself, and increasingly expected in SWE roles.
- **Planning before coding:** used plan mode to agree on the architecture, data model and milestones first, then changed the plan when the real goal (a shared family cookbook) became clear
- **`CLAUDE.md`:** writing persistent project instructions (stack, security rules, how we work) so every session starts with the right context
- **Owning the code, not just accepting it:** take-turns workflow where I write parts myself and Claude reviews them, like a code review with a senior engineer
- **Verifying AI output:** every milestone ends with a build, lint and real checks against the live system, not "it looks right"
- **Giving precise context:** pasting exact errors and code instead of describing them

---

## 2. Interview stories (STAR-ready)

**"Tell me about a bug you caught."**
My first update policy compared `user_id = (select user_id)`, the column to itself. It didn't error, so it *looked* fine, but it was always true: any user could take over anyone's review. I learned that a silent security bug is worse than a crash, and that policies must compare against the *caller* (`auth.uid()`). Now I verify security by testing what an unauthorized user can do.

**"Tell me about a time a test passed for the wrong reason."**
Testing that the editor can't edit a family member's review, I got `data: []`, which is what a blocked update returns. But I had swapped two user ids, so the review I was "protecting" didn't exist: the query matched nothing, and that also returns `[]`. A second test (impersonating the editor) failed with a duplicate-key error instead of the RLS error I expected, which looked like a pass at a glance. I re-ran everything with a new rule: **before testing that something is blocked, prove it exists** (select it first), and check the exact error code, not just that it failed.

**"Tell me about a bug you couldn't reproduce."**
A magic-link sign-in kept bouncing back to the login page, then worked the next day. Instead of guessing, I wrote a checklist (redirect URL, error params in the address bar, local storage token) and checked which explanations fit. The likely cause was an expired or already-used one-time link. I also ruled out a theory (opening the link in another browser) by checking which auth flow our library version uses.

**"Tell me about a bug caught in code review."**
On the recipe page I added a `loadingDone` flag, but set it on the line *after* the Supabase call instead of inside `.then`. The request hadn't come back yet, so the page briefly said "No recipe found" on every load. In review, Claude asked when that line runs compared with the callback. I moved it inside the callback and confirmed the fix by throttling the network to Slow 3G, which makes the flash easy to see. Lesson: starting a request doesn't wait for it, and slow-network testing exposes timing bugs that a fast connection hides.

**"Tell me about a bug that looked like it worked."**
My recipe links used `'/recipes/${recipe.id}'` in plain quotes, so every link went to the literal text `${recipe.id}`. The build passed, because it's a valid string, and every link went to the same "Page not found" page, so nothing looked broken yet. I found it by hovering a link and reading the URL. The fix needed both backticks and `{ }` in JSX. Now I check the real output, not just that the code compiles.

**"Tell me about a bug that destroyed data."**
I added a filter to drop blank ingredient rows on save, but wrote `=== ''` instead of `!== ''`. That kept *only* the blanks, so saving the test "Pot Roast" wiped all its ingredients and steps. I caught it by checking the saved recipe instead of trusting the form. The fix was one character. The lesson: a filter's condition says what to **keep**, and I test against data I can afford to lose.

**"Tell me about a copy-paste bug."**
When I copied the ingredient list's buttons for the steps list, the steps' "Move down" still checked `form.ingredients.length`. It worked in testing, because both lists happened to be the same length, but it would crash once they differed. I found it reviewing my own code, and it's part of why I then refactored both lists into shared functions with a `list` parameter, so the next fix only has to happen once.

**"Tell me about a design decision (failure handling)."**
When a recipe photo is replaced, the app uploads the new file, points the recipe at it, and only *then* deletes the old one. If the Wi-Fi drops halfway, the recipe still shows the old photo. In the reverse order, it would point at a deleted file and the photo would be lost for good. The worst case in our order is an unused file left in storage, which we only log. I chose harmless clutter over losing her photo.

**"Tell me about a scope decision."**
I wanted a warning when you leave the form with unsaved changes. React Router's `useBlocker` needs a different router setup than ours, so I deferred it until after launch to keep the Christmas deadline. The form still works without it. I also chose a separate edit page over inline editing, because a stray tap on a phone shouldn't change a recipe, and there should be one obvious Cancel.

**"Tell me about a small decision that prevented a bug later."**
When I built the star rating, I gave each star button `type="button"`. A week later the stars went inside a `<form>`, where a button with no type defaults to *submit*. Without that one attribute, every star click would have saved a half-finished review. I didn't know at the time that it would matter; it's why I now set `type` on every button.

**"Tell me about a bug caught before it shipped."**
My review form's `useEffect` had an empty dependency array, so it loaded the review only once. If the page ever switched recipes without unmounting (planned, once recipes link to each other), the form would keep the old recipe's stars and comment, and Save would write them onto the new recipe. The fix was listing every outside value the effect reads (`[recipeId, profile?.id]`). Review also caught that the form stayed on "Loading…" forever for anyone who hadn't reviewed yet, because I only set `idle` inside `if (data)`, and that the `<label>` around the stars made a click on the word "Rating" set 1 star.

**"Tell me about a bug the linter caught."**
To reverse the sort, I wrote `isAscending ? compareValue : -compareValue;` on its own line, then returned `compareValue`. The ternary worked out the flipped value and threw it away, like doing a sum on a calculator and walking off without writing it down, so the sort could never reverse. It compiled fine; oxlint's `no-unused-expressions` warning pointed straight at the line. The fix was to assign it (`compareValue = …`). Now I read lint warnings as possible bugs, not just style.

**"Tell me about a sorting edge case."**
On the statistics page, recipes nobody has rated have no average, and they should sit at the bottom whichever way she sorts. Before writing code, I predicted that the obvious approach (sort, then negate the whole result for descending) would flip the unrated recipes to the *top*. So the compare function handles them first and returns early, and only real values reach the direction flip. I tested both directions to confirm it.

**"Tell me about a design decision."**
Reactions (favorite / want to try) have no update policy. Every column is part of the primary key, so "changing" a reaction is really delete + insert. Removing the update path removed an entire class of bugs and attack surface. I also removed a default value on `kind`: a missing value should fail loudly, not silently become a favorite.

**"Tell me about an operational problem you designed around."**
Supabase's free tier pauses a project after about a week without database activity, and a family recipe site has quiet months. Rather than pay every month, I built a keep-alive. My first idea was that a login would do, but a static site never touches the database, and nothing on a timer can click a magic link. So a scheduled function has to reach Postgres itself. Even then, a plain select as an anonymous user returns `[]`, which looks the same whether the query ran or not. So the robot calls a single `security definer` function that writes a timestamp and returns it: the result proves the write happened. The publishable key is public, so I kept that permission as small as possible. The worst anyone could do with it is rewrite one timestamp.

**"Tell me about a time you removed your own code."**
In milestone 5 I built an ingredient editor: one input per ingredient with ×, Move up and Move down buttons. When people tested it, they said it was cluttered, and pasting a recipe meant typing every item separately. I replaced it with one text box per list, one item per line, and the database didn't change at all. The interesting design choice was where to convert: if I'd split the text into an array on every keystroke, dropping blank lines would have deleted the new line the moment she pressed Enter. So the box holds exactly what she types, and the clean-up (split, trim each line, *then* drop blanks) happens once, on save. About 100 lines became a text box and a `split`. Simpler won.

**"Tell me about a CSS bug."**
On the desktop recipe page, recipes without a description had a big awkward gap under the title. With the DevTools grid overlay I could see two gap stripes stacked together: the description row was empty and 0px tall, but the grid still put a 25px gap on each side of it. A gap belongs to the grid, while a margin belongs to an element, so I set the row gap to 0 and gave each item a top margin instead: a missing item takes its margin with it. My fix then didn't apply to the description at all, and the Styles panel showed why: an older reset rule (`.recipe-page p`) was more specific than mine, so it won despite coming first.

**"Tell me about designing for a specific user."**
The editor is older and uses large text on her phone. I tested the site with Safari's text zoom and found buttons turning into tall squares and lists squeezed by the browser's default indent. Looking into it, my root font size was set in pixels, so the reader's browser text setting couldn't grow anything. Switching the root to `100%` and font sizes to `rem` means the whole site respects her setting. Meanwhile, the gift itself is a QR code to the login page, so I redesigned that page as the first screen of a present: one field, a button that says exactly what happens ("Email me a sign-in link"), and a confirmation that replaces the form.

**"How do you use AI tools?"**
I treat Claude Code like a pair programmer. We plan first, I keep a `CLAUDE.md` with the project's rules, I write the parts I need to learn, and I review and verify everything it writes against the real system. I can explain every line in this repo.

**"Why this project?"**
It has a real user with a real need: a family recipe collection with ratings, so my mother-in-law can choose recipes for a printed cookbook. That shaped decisions like invite-only magic-link sign-in (non-technical relatives) and a single-editor role model.

---

## 3. Draft resume bullets
*Use these once the app is deployed. Keep them true, and update the numbers.*
- Built a full-stack family recipe platform (React, TypeScript, Supabase/Postgres) used by **N** family members to share and rate **N** recipes
- Designed a relational schema with database-enforced authorization (Postgres Row Level Security), so users can only modify their own reviews and only the editor can publish recipes
- Developed with an AI-assisted workflow (Claude Code): planning, project instructions and verified code review, shipping in milestone-based commits

---

## 4. Coming up (skills each milestone will add)
| Milestone | New skills |
|---|---|
| 10. Pre-launch features | Deleting with cleanup (photo files), client-side search, a first-sign-in welcome step, a `not null` migration on live data, a web app manifest and icons |
| Later | Automated tests (Vitest), print CSS / PDF export, serverless functions |

---

## 5. Log
| Date | Milestone | What I did myself | Key lesson |
|---|---|---|---|
| 2026-10-23 | 0–1: setup | Created the Supabase project, configured auth, created the GitHub repo | Publishable vs secret keys; the API URL vs the base URL |
| 2026-10-23 | 2: schema | Wrote the reviews + reactions tables and 7 RLS policies, debugged a failed migration | `using` vs `with check`; transactions roll back failed migrations |
| 2026-10-27 | 3: auth | Wrote the login page and the signed-in header; ran all 13 RLS tests as the editor and a family member, and re-ran two after Claude spotted false passes in my console logs | An empty result can mean "blocked" *or* "nothing there": prove the row exists first |
| 2026-10-28 | 4: list + detail | Wrote `RecipeListPage` and `RecipeDetailPage` (fetching, loading / error / not-found states, `useParams`, list keys) and ran the browser tests. Fixed the bugs Claude found in review: link quotes, `.then` timing, narrowing, the `0` trap | Code after `.then` runs before the response; a passing build doesn't mean the output is right |
| 2026-11-13 | 5: editor form | Wrote the ingredient and steps list editor (add, edit, remove, reorder, shared functions, dropping blank rows), fixed my inverted-filter and copy-paste bugs, ran the Storage RLS tests and the full browser test run, and traced the photo upload with `console.log`s | Plan in plain English before coding; a filter keeps what matches; order steps so a failure leaves a safe state; pixels ≠ bytes (a PNG became a *bigger* JPEG) |
| 2026-11-14 | 6: reviews + reactions | Planned and wrote `StarRating` and `ReviewForm` (load with `maybeSingle`, upsert on save, status union, form submit), fixed the deps-array, stuck-loading and label bugs from review, tested as editor and family, and checked my upsert prediction in the database | Plan first; every outside value an effect reads goes in its deps; set `type="button"` on buttons inside forms |
| 2026-11-17 | 7: statistics + sorting | Hand-checked the `recipe_stats` view's numbers; planned and wrote the column sorting (sort state, click handler, compare function with nulls last in both directions, header arrows) and tested every click against my predictions | Plan first, then compare the code with the plan; derive values instead of storing them; a lint warning can be a real bug |
| 2026-11-18 | 8: deploy | Chose a keep-alive over the paid plan and reasoned out what it must do; set up the Netlify site, env vars and Supabase redirect URLs; smoke-tested sign-in and refresh as editor and family. Claude wrote `netlify.toml`, the migration and the scheduled function | Netlify only sees what's pushed; `VITE_*` values are fixed at build time; RLS filters inside Postgres, so a blocked select still runs |
| 2026-12-04 | 9: design pass | Learned Figma and designed the list and recipe pages (phone + desktop); wrote nearly all the CSS (variables, header/footer, card grid, `RecipeCard`, recipe page grid areas, method columns, review cards and form, edit page, login page); planned and wrote the one-text-box-per-list editor after tester feedback; redesigned the login page for the QR-code gift; tested large text with Safari zoom. Claude wrote the rem conversion, the story centring, the review grid rows and some clean-ups | Edges lining up matters more than centring; a grid gap belongs to the grid, a margin to the element; specificity beats file order; keep text as typed and convert on save |
