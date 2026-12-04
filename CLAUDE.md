# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Family Cookbook

An online family cookbook. The site owner's mother-in-law is the **only editor**: she adds and edits recipes. Invited family members sign in to browse, rate (1–5 stars), comment, and mark recipes as favorite / want to try. The goal is to collect her recipes plus the family's feedback, so she can later pick the most popular ones for a printed cookbook.

## How we work (important)
- This is a **learning project**. The developer wants to fully understand every line, and we **take turns** writing code.
- When Claude writes code: keep changes small, and explain what each part does and why.
- When a step is marked as the developer's turn: **don't write it for them**. Give the goal, hints and relevant docs, then review their code and explain any issues.
- The developer is new to SQL migrations (learned RLS `using` vs `with check` in milestone 2). Explain new concepts with concrete examples before asking them to write them.
- Code style (developer's preference): **4-space indentation and semicolons** in TS/TSX/CSS (see `.editorconfig`). There's no formatter yet, so match it by hand. `src/lib/database.types.ts` is generated, so leave its formatting alone. Applied migrations keep their original 2-space style. JSON/MD/TOML/YAML use 2 spaces. Line endings are LF (`.gitattributes` normalizes them; the developer is on Windows, so git's "CRLF will be replaced" warnings are expected).
- **Whitespace nits: just fix them** (developer's permission, 2026-11-13): trailing spaces, whitespace-only lines, stray or doubled blank lines, a missing final newline, and the spacing inside comments, even in the developer's own files. Mention briefly what was tidied, but don't make it a review item or ask first. Anything beyond whitespace (quotes, `){`, naming, wording) still goes to the developer as a review note. `.editorconfig` trims trailing whitespace on save if their editor has EditorConfig support.
- oxlint enforces `react/rules-of-hooks` and `react/only-export-components`. The second one is why hooks/contexts live in separate files from components (e.g. `authContext.ts` vs `AuthProvider.tsx`).
- **User-facing text uses British spelling** (developer's request, 2026-11-14): "Favourite", "colour", etc. Code, identifiers and database values stay American (`favorite` in the `reactions.kind` check constraint), so only change what users see.
- Prefer plain, readable code over clever abstractions. Don't add libraries without discussing it first.
- Commit at the end of each milestone, with conventional-commit messages (`feat:`, `fix:`, `chore:`).
- The developer is using this project to build a SWE portfolio. At the end of each milestone, update `LEARNING.md`: add the skills practiced (marking honestly what they wrote vs. what Claude wrote), any good interview story (bugs caught, design decisions), and a log row.

## Stack
- React 19 + TypeScript + Vite 8, oxlint for linting
- `react-router` (v7) for pages, set up in `src/main.tsx` (`BrowserRouter`) and `src/App.tsx` (`Routes`)
- Supabase via `@supabase/supabase-js`: Postgres with Row Level Security, magic-link auth (invite-only, public sign-ups off), Storage bucket `recipe-photos`
- Hosted on Netlify (`netlify.toml`). The only server code is the keep-alive scheduled function; there's no other backend.
- Data fetching calls supabase-js directly inside `useEffect`, with no extra state library

## Commands
- First run: `npm install`, then `cp .env.example .env.local` and fill in the Supabase URL + publishable key
- `npm run dev`: dev server at http://localhost:5173 (also `.claude/launch.json` → "dev")
- `npm run build`: type-check (`tsc -b`) + production build. Must pass before committing.
- `npm run lint`: oxlint. Must be clean.
- `npm run preview`: serve the built `dist/` locally
- No test runner yet. RLS is verified by hand: sign in, then run queries with the dev-only `window.supabase` in the F12 console.
- `npx supabase db push`: apply new files in `supabase/migrations/` to the linked project (the developer has run `login` + `link`). The Supabase CLI is a devDependency, so `npx supabase` and `gen:types` use the project's pinned copy; no global install needed.
- `npm run gen:types`: regenerate `src/lib/database.types.ts` after any schema change
- **Deploy = push to `main`.** Netlify builds from GitHub only, so unpushed commits don't exist for it. `VITE_*` values are baked in at build time from Netlify's environment variables, so changing one needs a new build.

## Structure (built + planned)
Routes are all in `src/App.tsx`. Pages and components fetch inside their own `useEffect` (no custom hooks extracted yet).
```
supabase/migrations/*.sql   schema + RLS policies (source of truth for the database)
src/lib/supabase.ts         Supabase client from VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY
src/lib/database.types.ts   generated: npm run gen:types
src/lib/photos.ts           resizeToJpeg, uploadRecipePhoto, deleteRecipePhoto, getPhotoUrl (signed URLs)
src/auth/authContext.ts     AuthContext + useAuth() hook + Profile type
src/auth/AuthProvider.tsx   session + profile state (kept apart from the hook so fast refresh works)
src/auth/RequireAuth.tsx    layout-route guard: <Route element={<RequireAuth />}> wraps signed-in pages
src/auth/RequireEditor.tsx  layout-route guard nested inside RequireAuth: non-editors → /
src/pages/                  LoginPage, RecipeListPage (/), RecipeDetailPage (/recipes/:id),
                            RecipeEditPage (/recipes/new, /recipes/:id/edit), StatsPage (/stats, editor-only)
src/components/             StarRating, ReviewForm, ReviewList, ReactionButtons (all on RecipeDetailPage); RecipeCard (planned)
netlify.toml                build settings, Node 22, SPA fallback (/* → /index.html, status 200)
netlify/functions/keep-alive.mts  daily scheduled function that calls keep_alive() (type-checked via tsconfig.node.json)
```

### How the recipe detail page fits together (milestone 6)
- `StarRating`: controlled, `value` + optional `onChange`; no `onChange` = display-only spans. Its buttons are `type="button"`, which matters because it sits inside ReviewForm's `<form>`.
- `ReviewForm`: loads the user's review with `maybeSingle`, tracks one `status` union (`loading | idle | saving | saved | error`), and saves with `upsert(…, { onConflict: 'recipe_id,user_id' })` sending `user_id` explicitly. Calls the optional `onSaved` prop after a save.
- `ReviewList`: joins `profiles(display_name)` through the `reviews.user_id` foreign key, newest first. The page holds a `reviewsVersion` counter: ReviewForm's `onSaved` bumps it, and ReviewList has it as `refreshKey` in its effect deps.
- `ReactionButtons`: insert = on, delete = off; the screen changes only after the database agrees. Labels live in one `LABELS` map.

## How auth fits together
- `main.tsx` nests `BrowserRouter > AuthProvider > App`, so any component can call `useAuth()` → `{ session, profile, loading, signOut }`.
- `AuthProvider` has two effects: (1) `onAuthStateChange` sets the session. Keep this callback synchronous, because awaiting supabase calls inside it can deadlock. (2) When the user id changes, fetch their `profiles` row, with an `ignore` flag for stale responses.
- `loading` stays true until the session is known and, if signed in, the profile fetch is done. Guards must wait for it, or signed-in users get bounced to `/login` on reload.
- Signing out needs no redirect code: the session becomes null, so `RequireAuth` re-renders into `<Navigate to="/login">`.
- Route guards are only for user experience. **RLS is the real security boundary**, so every access rule must be enforced in a migration, not just in the UI.
- The magic link uses the **implicit** flow (auth-js 2.118): tokens come back in the URL hash and supabase-js picks them up on load.

## Data model
- `profiles`: id (= auth user id), display_name, role (`editor` | `family`)
- `recipes`: title, description, story, category, servings, prep/cook minutes, `ingredients text[]`, `steps text[]`, photo_path, created_by, timestamps
- `reviews`: recipe_id, user_id, rating 1–5, comment. Unique per (recipe_id, user_id), so updates use upsert.
- `reactions`: user_id, recipe_id, kind (`favorite` | `want_to_try`). PK is all three. No update policy: the app only inserts (click on) and deletes (click off).
- Storage bucket `recipe-photos` (migration `20261030120000`): **private** (decided 2026-10-30, because photos are family-only), so the app shows photos through short-lived signed URLs. It accepts only `image/jpeg` up to 5 MB, because the app resizes every photo to a ~1600px JPEG in the browser (canvas) before uploading. That also strips GPS/EXIF data, and HEIC that the browser can't decode gets a friendly error. Paths look like `<recipeId>/<random>.jpg`. Policies: signed-in users read; the editor inserts and deletes; there's no update policy (a replaced photo is a new file, and the old one is deleted).
- View `recipe_stats` (migration `20261115120000`): avg rating plus review/favorite/want-to-try counts per recipe. `security_invoker = true`, so the caller's RLS applies; readable by all signed-in users.
- Keep-alive (migration `20261118120000`): table `heartbeat` (one row, `check (id = 1)`, RLS on with **no policies**) and `keep_alive()`, a `security definer` function that sets `last_ping = now()` and returns it. `anon` may execute it; it's the only thing the publishable key can do without signing in. The app never reads this table.

### Database-side mechanics (in the migrations, easy to miss from the frontend)
- Trigger `on_auth_user_created` → `handle_new_user()` inserts the `profiles` row on first sign-in (display_name from invite metadata, else the email prefix). There is no insert policy on `profiles`.
- New users default to `role = 'family'`. The editor role is set by hand in the dashboard SQL editor, never from the app.
- `profiles` has a column grant: `authenticated` may update only `display_name`, so users can't promote themselves. RLS limits rows; grants limit columns.
- Policies call `public.is_editor()` (`security definer`, `search_path = ''`) and use `(select auth.uid())` rather than bare `auth.uid()`. Follow both patterns in new migrations.
- `set_updated_at()` trigger keeps `updated_at` current on `recipes` and `reviews`.
- A new `VITE_*` env var must also be declared in `src/env.d.ts` and `.env.example`.

## Security rules
- **Every table has RLS enabled.** Signed-in users can read. Only `role = 'editor'` can write recipes or upload photos. Users can write only their own reviews and reactions.
- Only the **publishable** key (`sb_publishable_…`, formerly "anon") goes in the frontend. The **secret** key (`sb_secret_…`, formerly `service_role`) never goes in the repo or the browser.
- Secrets live in `.env.local` (gitignored by `*.local`). `.env.example` documents the variables.
- Any schema change goes in a new migration file, never in the dashboard alone.

## Milestones
0. ✅ Clean slate + git
1. ✅ Supabase project setup (developer)
2. ✅ Schema: Claude wrote profiles + recipes + RLS; developer wrote reviews + reactions + RLS
3. ✅ Auth: Claude wrote the client, auth context and route guard; developer wrote LoginPage + the header and ran the RLS tests
4. ✅ Recipe list + detail (developer wrote both pages; Claude reviewed)
5. ✅ Editor form (Claude: form + photo upload; developer: ingredient/step list editing)
6. ✅ Reviews + reactions (developer: StarRating + ReviewForm; Claude: ReviewList + ReactionButtons)
7. ✅ Statistics page (Claude: `recipe_stats` view + `StatsPage`; developer: column-header sorting with nulls last in both directions, and header arrows). Decisions (developer, 2026-11-15): the page is called **"Statistics"** (`/stats`, `StatsPage`), because "Popularity" felt tacky. It's **editor-only**: a route inside `RequireEditor`, and a header link only she sees. She sorts it by **clicking column headers** (she likes looking at different stats); that sorting is the developer's part. The `recipe_stats` view itself stays readable by all signed-in users, so "top rated" sorting works on the family's recipe list too; that leaks nothing, because they can already read every review and reaction.
   - `recipe_stats` aggregates reviews and reactions in separate subqueries before joining (avoids join fan-out). Generated view types mark every column nullable, so `StatsPage` handles `null` everywhere; in real data only `avg_rating` can be null (the counts are `coalesce`d to 0).
   - `StatsPage` sorting: `sortedRows` and the header arrow (`displayColumnInfo`) are derived on each render, not state. In the compare function, the null checks return early **before** the direction flip, so unrated recipes stay at the bottom both ways. Don't reorder those lines.
8. ✅ Deploy to Netlify (2026-11-18; Claude wrote it, developer did the dashboards and the smoke test). The live site's URL is in Supabase's Redirect URLs next to localhost. **Free-tier pause:** the developer chose a free keep-alive over the paid plan. Supabase pauses free projects after ~7 days without "user database activity" (a site visit or login can't count: a static site never reaches Postgres, and a robot can't click a magic link), so a Netlify scheduled function calls `keep_alive()` daily. Supabase emails a warning ~1 week before pausing, and a paused project can be restored from the dashboard **within 90 days** (per Supabase's warning email, 2026-12-01; after that, only a data download).
   - **2026-12-01: the keep-alive alone wasn't enough.** After a week with no other activity (developer on holiday), Supabase sent a "scheduled to be paused" warning, even though the keep-alive ran every day (confirmed: `last_ping` and the Netlify log match). Supabase doesn't publish the threshold; one small write per day evidently doesn't count as "sufficient". Normal activity (local dev uses the same project; family use after launch) keeps it awake, so the risk is quiet weeks. Netlify's function logs keep only ~1 day and show times in local time (the developer is on UTC+13, so the 00:01 UTC run shows as ~1:01 PM).
9. ✅ Design pass (developer, 2026-11-13 → 2026-12-04). The developer restyled the whole site from their own Figma designs. Statistics stays a plain table for now (cards are on the milestone 10 list). New components still get a class name and their rules in the matching numbered section of `index.css`.
   - Decisions so far (developer, 2026-11-19): designs are drawn in **Figma** first (developer is learning it; keep to frames, auto layout, colour/text styles), then the developer writes the CSS with Claude's hints and review. **Every page gets a phone layout, editor-only pages included** (she may add recipes or photos from her phone). The edit page also gets a desktop layout, because she'll usually type recipes on a computer. Other pages get a desktop layout only where it actually differs.
   - Phone list page designed in Figma (developer, 2026-11-19). These become `:root` custom properties and classes when the CSS is written:
     - Colours (Figma variables, named by role): `page-bg` linen `#F7F3EC`, `card-bg` white, `accent` olive `#606C38` (buttons, links, header line; white text on it ≈ 5.7:1), `placeholder-bg` pale sage `#DDE2D0`, `text` near-black, `text-muted` mid grey (~`#666666`). Taken from Coolors' "Olive Garden Feast", simplified to neutrals + one accent. The burnt orange fails contrast with white text, so it's not used for text.
     - Fonts: a serif (Playfair Display) for titles, Inter for body text. Body ≥ 16 px for older readers. How the web font gets onto the site (Google Fonts link vs self-hosting) is still to discuss.
     - Header: the site title only, centred, with a 2 px olive bottom line; the same for everyone. **The site name is "Dean-licious"** (chosen 2026-12-04): the header says "Dean-licious Recipes" (`App.tsx`), the browser tab "Dean-licious" (`index.html` `<title>`).
     - Editor tools row (editor only, at the top of the list): "+ Add Recipe" as a filled primary button and "Statistics" as an outlined secondary button (`.button` + a new `.button-secondary`). Statistics moved out of the header.
     - Footer (new `<footer>`): "Signed in as …" and Sign out, moved out of the header because family members rarely sign out.
     - Recipe card (Figma component): photo on top (fixed height; a sage placeholder when there's no photo), then title, category, description (optional). White card, rounded corners, soft shadow, one card per row on phones.
     - Desktop list: the same card in **one grid container** (not row wrappers, because `recipes.map` outputs one flat list), 3 columns at desktop width. `main` and the footer have a **max width of 1200 px, centred** (`max-width` + `margin: 0 auto`); the header's bottom line spans the full width. Plan for the CSS: a grid that fits as many columns as there's room for, so no separate tablet design is needed for this page.
   - Phone recipe detail page designed in Figma (developer, 2026-11-22). The order came from the three moments of a visit (deciding → cooking → afterwards), so the ingredients appear within the first phone screen:
     - **Top:** title, quick facts (category · serves · prep · cook), description as a one-line intro, Edit recipe (editor), photo, Favourite / Want to try (outlined buttons).
     - **Ingredients**, then **Steps** (16 px body text, clear spacing between steps: `li + li` margin).
     - **Story:** heading "The Story Behind The Recipe" + italic text in a white card (her voice, set apart from the method).
     - **Reviews:** heading, "+ Add Review" (filled primary, the family's main call to action), then everyone's reviews as small white cards, **always visible**. Only the form is hidden until the button is tapped (progressive disclosure: `useState` or `<details>`, to decide when coding).
     - Structure: `main` holds one `<section>` per block, with a bigger gap between sections (24–32) than inside them (8). The Top/Middle/Bottom "moments" were for ordering only, not boxes.
     - **Alignment rule for every page:** headings centred; buttons and content aligned to the left edge.
     - Because the edit form mirrors this page, its field order changes to match (description near the top, story after the steps).
     - **Review form, open state** (developer, 2026-11-24): it opens under the "Reviews" heading, above everyone's reviews. Contents: a "Your Review" label (Body, not the serif, so it isn't a second heading), olive outline stars, a white comment box (1 px grey border, radius 8, padding 12, grey placeholder "What did you think?"), then **Save Review** (filled primary) + **Cancel** (outlined secondary, olive, never red: Cancel only closes the form). "Save Review" is used for both new and edited reviews. Stars are olive everywhere, including the small ones on review cards.
     - Review section structure (maps to HTML): `Reviews` (gap 24) → heading, `review-form` (gap 8–12), `review-list` (gap 8–12). Nesting the form and the list is what allows a bigger gap between them than inside them. Buttons ~44–48 px tall, sized by padding, not fixed height.
     - The closed button stays "+ Add Review" even for someone who has already reviewed (developer, 2026-11-24): only change it if testers find it confusing.
   - Desktop recipe detail page designed in Figma (developer, 2026-11-25; **done**, phone and desktop). Same 1200 px centred `main` and full-width header line as the list page:
     - **Two-column top** (`recipe-top`): `recipe-photo` on the **left** (fixed width ≈ 427, big on purpose; the developer tried it on the right and didn't like it), `recipe-info` on the right (Fill). `recipe-info` (gap 16–24) → `recipe-heading` (title in Playfair ≈ 36–44 + quick facts, gap 4–8), description, `recipe-actions` (Edit Recipe row, then Favourite / Want to Try, gap 8–12). Content top-aligned beside the photo.
     - **Method** (`method`): Ingredients and Steps side by side, so ingredients stay visible while cooking. Ingredients is **the same fixed width as the photo** and both rows use the **same gap**, so one column line runs top to bottom (Steps starts exactly under the title). Steps is Fill. Both top-aligned. CSS plan: `grid-template-columns: <photo width> 1fr` for both rows (or one shared grid).
     - **Section headings are left-aligned on desktop**, starting on their content's edge. The phone's "headings centred" rule is for the single column only.
     - Quick facts have no separators on either layout (the developer's design: plain spacing).
     - Lessons from this page: edges lining up matters more than being centred; the split doesn't need to be 50/50.
     - **Story:** its own section after the method, the same order as the phone, so the HTML order is the same for both layouts and the media query only changes widths/columns. A narrower white italic card with its heading on the card's left edge. Most recipes won't have a story (`story` is nullable), so its placement matters less.
       - **Settled (2026-12-04): the story card goes in the middle**, its own section after the method. The developer tried a `70ch` card (its edge lined up with nothing) and the Steps column (left a big gap under Ingredients), then chose to stop there because of the deadline. Don't re-open before launch. Parked idea for later: the story as a third child of `recipe-method`, in the left column under Ingredients, with Steps spanning both rows (same trick as the photo in `recipe-top`).
       - Tried and parked (2026-11-26): the story in `recipe-info` under the Favourite / Want to Try buttons on desktop. The developer liked it, but it needs the story to move between layouts (e.g. `grid-template-areas`), so it's for later if there's time before Christmas.
     - **Reviews:** heading and "+ Add Review" left-aligned; reviews in a **3-column grid** (Figma grid flow, gap 10 both ways, cards set to Fill → CSS `display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px`), the same idea as the list page. The open form is left-aligned at **the left column's width** (same as photo and Ingredients), comment box ~100–120 tall. Same structure as the phone: heading, `review-form`, `review-list`, gap 24.
     - Still undecided (the developer's call, not blocking): whether Edit Recipe stays a filled primary button on desktop (it's editor-only and the loudest thing in the info column). Check the footer uses the same width/edges as `main` (it looked a few px inset).
     - Open notes for the developer: rename generic Figma layers (they become class names; e.g. the Save Review text layer is still called "Edit Recipe", and buttons are "Frame 1"/"Frame 3").

10. Pre-launch features (scoped 2026-12-04). **Calendar:** build Dec 4–12, launch prep + full walk-through Dec 13–17, **code freeze Dec 18** (bug fixes only after), buffer to Dec 24. Triage questions: needed on day one? changes the database? fits the window?
   - **Before launch, in order:** (0) login page styling (the last M9 styling: first thing every family member sees); (1) **delete recipes** (no DB work: editor delete policy exists, reviews/reactions `on delete cascade`; the code must delete the photo file via `deleteRecipePhoto`); (2) **search** (client-side filter of the already-loaded list); (3) **set your own name**, as a **one-time welcome screen after the first sign-in** ("Welcome! What should we call you?"), decided 2026-12-04. Not on the login page: nobody is signed in there, and letting it set names would let anyone rename anyone by typing their email. How to detect "first visit" is still to plan. (No DB work: update policy + `display_name` column grant exist; matters because the editor's account is shared with her husband and email prefixes are poor names); (4) **group the list by category** (migration: fill nulls, then `not null`). Category input = a **dropdown of the distinct categories recipes already use + "+ New category…"** that shows a text box (developer's idea); trim and match case-insensitively against the existing list before saving, so "desserts " doesn't become a second heading; (5) **tab + home-screen icon** (icon files, `manifest.webmanifest`, `<link>` tags); (6) **Statistics as cards** instead of the table, if time (developer prefers cards; sorting logic stays, headers become a sort control).
   - **After launch:** filter/sort beyond category; linked recipes (e.g. Afghans → icing; stopgap: mention it in the steps, search finds it; remember `RecipeDetailPage` doesn't reset state when `id` changes); in-app invites (Edge Function + secret key; dashboard invites until then); tags for people ("Aaron's favourite", new table + RLS).
   - **The gift (2026-12-04):** on Christmas Day she unwraps a **QR code to the login page**, so the login page is the first screen of the present. Login page design (developer): "Welcome", one email field, a button that says what happens (suggested "Email me a sign-in link"), and the form is replaced by a message confirming the address once it's sent.
   - **Netlify credits (2026-12-04):** Free plan = 300 credits/month, and each **production deploy (push to `main`) costs 15**, so about 20 pushes a month; deploy previews are free. Cycle runs 17th → 16th; 10 deploys were used by Dec 4. Running out pauses the site until the next cycle. Decided: **stay on Netlify, push once per finished feature** (test locally first; a branch/PR preview is free, but its URL must be in Supabase's Redirect URLs, e.g. a `https://*--reliable-chebakia-00c6e4.netlify.app/**` wildcard). Moving to Vercel = maybe post-launch. Make the QR code last, once the URL is final.
   - **Netlify visitor access is ON (found 2026-12-04):** the live site redirects to an `app.netlify.com/edge-access` gate. It must be **off before the launch walk-through (by Dec 13)**, or family members hit a Netlify sign-in. Safe to turn off: invite-only sign-in + RLS are the real protection. Check in a private window afterwards.
   - **Launch prep (not features):** test the **whole QR journey on a phone** (scan → login → email → tap the link → signed in; email apps sometimes open links in their own browser); keep-alive plan for Christmas week + `npx supabase db dump` backup; clear test data (keep Afghans, real photo); decide when and how invites go out.

**Deferred until after launch** (from milestone 5):
- The "unsaved changes" warning on the edit page. react-router's `useBlocker` needs a *data router* (`createBrowserRouter`), and we use `<BrowserRouter>`.

Later: "Read more" on long reviews (line-clamp + per-card state; desktop review cards stretch to the row's tallest card, decided 2026-12-04, so only do this if long reviews turn out common), print/PDF cookbook export, in-app family invites (Edge Function), recipe versions, small inline fixes on the recipe page.

Update the milestone checklist above as milestones are completed.

## Where we left off (2026-12-04)
**Start here (next session): search** (milestone 10, item 2). **Delete recipes is done** (pushed 2026-12-04): Delete button on the edit page (red `.button-danger`, hidden on "New recipe"), a confirm box that names the recipe and what goes with it ("Delete recipe" / "Keep recipe"), `deleteStatus: 'closed' | 'confirming' | 'deleting' | 'error'`. The developer planned it and wrote `handleDelete`: delete the row with `.select('id').single()` (catches a silent RLS block) → `await deleteRecipePhoto(photoPath)` (only logs a failure) → `navigate('/', { replace: true })`. Order reasoning: navigating first hides errors and lets the list load before the delete; photo-first could leave a recipe with a broken image. Review caught `photoFile` (a newly picked file) used instead of `photoPath` (the saved photo), a `/recipes` route that doesn't exist, and a missing `await`. Claude wrote the JSX/CSS scaffold at the developer's request; on desktop the heading row and confirm box share the form's 640px width (3-column grid), so Delete lines up with the inputs. Still to do: a bin icon next to "Delete". The developer works on **localhost** (signed out on the live site after renaming the Netlify address; Supabase Site URL / Redirect URLs need the new address before the next live sign-in).

**Milestone 9 is done** (closed and pushed 2026-12-04): every page is styled, phone and desktop, including the login page, redesigned as the first screen of the QR-code gift. **Next: milestone 10, starting with delete recipes** (the developer plans it first: what happens when she clicks Delete, and what could go wrong). Order, calendar and the after-launch list are under milestone 10. History of the design pass:

**2026-11-19:** the developer learned Figma from scratch and designed the list page for phone and desktop (decisions under milestone 9). **2026-11-22:** designed most of the phone recipe detail page. **2026-11-24:** designed its open review form, so the phone detail page is done. **2026-11-25:** designed the desktop detail page, so the detail page is done for phone and desktop.

**2026-12-01: CSS started** (the developer writes it; Claude reads Figma panels → CSS with them). Because of the Christmas deadline, the developer chose to finish styling before the backup/keep-alive work. Suggested (not yet decided): skip Figma for the edit, login and statistics pages and style them straight from the existing pieces.
- Done: dark mode removed (light only, may come back as a later patch); Google Fonts `<link>` in `index.html` (Inter + Playfair Display, all weights for now: trim later); `:root` variables renamed to the Figma names (`--page-bg`, `--card-bg`, `--accent`, `--placeholder`, `--text`, `--text-muted`, plus `--border` grey for inputs/table lines); `main` and `.app-footer` max-width 1200 centred.
- Header: title only, centred, 2 px olive bottom line, Playfair **700** (developer's choice over Figma's Regular: more presence), 25 px → 45 px at the breakpoint. **Breakpoint is 768px**; use the same one everywhere, media queries at the end of `index.css`.
- Footer: `<footer className="app-footer">` in `App.tsx`, only when `profile`; "Signed in as" muted + Sign Out as a `<button>` styled like an underlined olive link (`.signout-button`). Statistics moved from the header to the list page's `.editor-actions` row (`button button-secondary`).
- List page: `<ul className="recipe-grid">` = `repeat(auto-fill, minmax(min(300px, 100%), 1fr))` (3 columns max at 1200, 1 on phones); each card is a whole-card `<Link className="recipe-card">` (flex column, gap 8, padding 12, radius 8, `height: 100%` so a row's cards match) with `recipe-card-photo` (sage placeholder `<div>`; becomes an `<img>` with `width: 100%; object-fit: cover` later), `recipe-card-title` (`<h2>`), `recipe-card-category`, `recipe-card-description` (both behind `&&`).
- **2026-12-02: list page done.** `RecipeCard` component (developer wrote it from their own plan) fetches its own signed URL; one `photoUrl: string | null` state, sage `recipe-card-placeholder` unless there's a URL; the `<li key>` stays in the list page. `recipe-card-heading` groups title + category (gap 4). `.button` has a 1px border in its own colour so `.button-secondary` (transparent, olive outline) is the same size. `.editor-actions .button` is taller (padding 16/20) and weight 400, only in that row. Hover rules live in `@media (hover: hover)` (no sticky hover on phones); `:active` rules come **after** that block so the press beats the lift. `--accent-hover` `#4B552C`. Cards crop photos (`object-fit: cover`); the detail page doesn't crop landscape photos. Still undecided: whether to keep the "Recipes" `<h1>`.
- **2026-12-02: detail page, phone layout mostly done.** Structure: `<div className="container recipe-page">` (flex column, gap 30) → `<section>`s `recipe-top`, `recipe-method` (`recipe-ingredients` + `recipe-steps`), `recipe-story` (only if a story), `recipe-reviews`, then the back link. Conditions go on the wrappers so no empty divs exist. `recipe-top`'s children are siblings in **phone order** (`recipe-heading`, `recipe-description`, `recipe-edit`, photo, `recipe-reactions`) because the developer chose **`grid-template-areas`** for desktop (photo left, spanning the info rows) to keep the exact phone order. Photo: `width: 100%; max-height: 250px; object-fit: cover`; `recipe-photo-placeholder` is `display: none` on phones and becomes the desktop left column. One margin reset for `h1, h2, p, ul, ol` inside `.recipe-page`; `.recipe-page h2` centred (desktop flips it left). Reaction buttons stay pills (developer's choice). Edit Recipe has a white pen icon (`public/edit-pen.svg`, served at `/edit-pen.svg`). Review form: `RecipeDetailPage` owns `isReviewFormOpen`; "+ Add Review" opens it, `onSaved` bumps `reviewsVersion` and closes it, new `onCancel` closes it; a 200ms keyframe fade/slide (`review-appear`) plays when either appears, off for `prefers-reduced-motion`.
- **2026-12-03: review cards done, desktop `recipe-top` done.** Review cards: `.review-card` white card; `review-heading` groups `review-information` (name left, muted date right, `space-between`) + small stars (`.review-card .star-rating` 14px; the form's stars stay 32px). The three card shadows share `--card-shadow`. `index.css` is now in **numbered sections (11 since 2026-12-04, when 4. Login page was added)** with a contents list at the top (search `===== 5` to jump); order-sensitive spots are commented (`.button-secondary` after `.button`, `:active` after the hover block, breakpoints last). Desktop `recipe-top` (in the 768px media query): `grid-template-columns: 427px 1fr`, rows `auto auto auto auto 1fr`, areas `photo` × 5 rows beside `heading / description / edit / reactions / .`; the blank `.` row with the `1fr` size takes the photo's spare height so the info rows don't stretch (the developer worked this out from their Figma). Gap 25; heading and description left-aligned. **Photo heights are fixed** (`height`, not `max-height`): 250px on phones, 500px on desktop for both photo and placeholder, so the space is reserved before the image downloads. This changes the earlier "detail page doesn't crop landscape photos": with `object-fit: cover`, landscape photos now lose their sides (developer's call, 2026-12-03).
- **Next:**
  - **2026-12-04: desktop detail page done.** `recipe-top` uses `row-gap: 0` + `margin-top: 25px` on description/edit/reactions, so a missing item adds no space (the developer worked out the 0px row + two gaps; `.recipe-page .recipe-description` was needed to beat the `.recipe-page p` reset). `recipe-method` is a `427px 1fr` grid with `column-gap: 25px` and 20px list padding (desktop only). Story: centred section, `max-width: 70ch` (Claude wrote it at the developer's request). Reviews: heading/button left, form at 427px, cards in `repeat(3, 1fr)` with `grid-auto-rows: 1fr`, so every card matches the tallest (developer's choice).
  - **Edit page lists (2026-12-04):** testers found the per-item inputs with ×/Move up/Move down cluttered, and pasting a recipe meant typing items one by one. Replaced with **one textarea per list, one item per line** (developer planned and wrote it): `RecipeForm.ingredients/steps` are strings; `toForm` does `join('\n')`; `toRow` → `saveStringList` does split → map(trim) → filter(blank), trimming first so space-only lines count as blank. Labels say "(one per line)". The database is unchanged (`text[]`). Possible extra: strip a leading "1." / "•" from pasted lines (Claude's part if wanted).
  - **Next: style the edit page** (no Figma; phone + desktop). Also add the photo tip under the photo field (draft: "Tip: keep the food in the middle of the photo. The edges may be cut off on some screens.") and decide how the list textareas resize.
  - Phone photo loading state: the page still jumps on phones while the signed URL loads, because the placeholder is `display: none` there. Fixing it needs "still loading" vs "no photo" told apart (today both are `photoUrl === null`) in `RecipeDetailPage`. Developer's turn, plan first.
  - Photo guidance on the edit page: visible muted hint text under the photo field (not a tooltip: no hover on phones). Wording to decide: "portrait" suits the detail page, but list cards are wide and crop top/bottom, so "keep the food in the middle" may suit both.
  - Later idea: show cook time as "3 hrs 30 mins". Claude can't open the Figma file, so the developer shares screenshots (including the Layers panel when structure matters).

Open items:
- **Pre-launch check: large text (2026-12-04).** The editor uses scaled-up text on her phone. Her phone is **Android**; the developer's is an **iPhone**. The Safari aA-zoom pass was done (2026-12-04); the borrowed-Android check is **skipped** (developer's call: no chance to borrow one), so watch for large-text feedback after launch. Original plan: walk the list, detail and edit pages, looking for cut-off or overlapping text (fixed `height`s holding text, e.g. `.review-comment-field`; side-by-side rows: facts, reaction pills, Save/Cancel). Fix with `min-height`/wrapping. Android Chrome scales page text from the system setting (mostly px or rem alike); iOS Dynamic Type mostly doesn't reach web pages (Safari's aA control zooms instead). **Done 2026-12-04 (Claude, at the developer's request):** `:root` font is `100%` (was `16px`, which ignored the reader's browser text size) and every `font-size` is in `rem` (16px = 1rem); spacing stays in px. The method lists' indent is `1.5rem` on phones too (the 40px default squeezed the text at large sizes), and `.editor-actions` wraps with `nowrap` buttons (they turned into tall squares). Checked at 2× zoom on a 375px phone: no sideways overflow on the detail page.
- Keep-alive confirmed running daily (2026-12-01; Netlify → Cloud compute → Functions → keep-alive). Still to decide: how to stay safe through quiet weeks, especially Christmas week (e.g. a ping history so every run is visible, a stronger or more frequent keep-alive, using the site regularly), and take a database backup (`npx supabase db dump`) before launch.
- `StatsPage` style notes for the developer (not whitespace): `): string{` and `){` need a space; `""` → `''`.
- The database has test recipes (Pot Roast, Lemon Bars, a deliberately bare Pancakes, plus others from testing the form) and their test photos. Delete them all before real use, **except Afghans** (developer, 2026-12-03): it's one of her real recipes, kept as an example of how to use the app. Its current photo is a test photo, so swap it for a real one, and clear its test reviews/reactions.
- "Review Saved!" was removed (2026-12-04): saving closes the form, so it was never seen. The `'saved'` status value is still set. If `profile` were ever null, ReviewForm would sit on "Loading…" (unreachable today, because the guards wait for the profile).
- `RecipeDetailPage` doesn't reset `error`/`recipe`/`loadingDone` when `id` changes. Unreachable today, because navigation always goes through the list, which unmounts the page; it matters once recipes link to each other.
- The developer's files have minor style drift (double-quote imports, a few spaces inside `<h1>`/`<h3>`). That's a review note for them, not a whitespace fix.

## Product decisions (don't re-open)
- **Edit UX (2026-10-30):** a separate edit page, not inline editing. The form mirrors the detail page's layout and order, with labelled real inputs, a big obvious Edit button, and Save returning to the recipe page. The same form serves new and edit. Inline editing was rejected because she'd have to discover it, a stray tap could change a recipe, there's no single Cancel, and a new recipe still needs a form.
- **No `aria-label`s on the list-row inputs (2026-10-30).** Screen-reader support isn't a need for these stakeholders, so don't push it again. The main form fields keep their visible `<label>`s.

## How to teach
History behind these rules (what failed, what worked, and when) is in `TEACHING-NOTES.md`.

**The developer's main gap is recognition vs. building.** They read and explain code fine; the gap is *decomposing a problem into steps* by themselves. They struggle with coding assessments in job interviews today, so practising this is what gets them hired.

**How to run planning** (the developer's own request, 2026-11-14: "Like most juniors I just want to get in and start coding"):
1. **Make sure they plan, and think it through themselves.** Every developer turn starts with a plan in plain-English comments, not code, even when they push to skip ahead. Don't plan for them.
2. **Discuss first.** Before giving any template, ask open questions and let them talk it through: "What does this component need to know?", "What could go wrong when it loads?", "What happens the first time vs. the second time?" They should spot the issues and solutions themselves.
3. **The comment-plan structure** (PROPS / STATE / LOAD / SAVE / EVENTS / PREDICTION) comes *after* that discussion: as a way to write down what they worked out, or as a fallback when they're stuck. If they're stuck on structure, a skeleton with headings and blanks works. Don't hand over the whole format up front.
4. Keep each review round to the few things that block coding, so planning doesn't drag into many rounds (milestone 6 took four and got frustrating).

**Other habits that work:**
- The checklist for any state change: (1) what is the state now? (2) what should it be after? (3) which tool makes the new value without mutating (`map` = change one, `filter` = remove, `[...a, x]` = add, copy + swap = reorder)? (4) wrap it in `setForm((prev) => ...)`.
- Rebuild from memory: e.g. the steps list was built without looking at the ingredient code, plan first. Keep doing this, and point out real evidence of building when it happens (e.g. moveDown), so they can see progress.
- Walkthroughs of existing code: temporary `console.log`s, a prediction before each run, one piece at a time. Long written tables don't land.
- Demos need **exact steps with the expected screen at each step**, and name what "wrong" looks like up front. Everyday analogies help (a `Blob` is a sealed parcel with a label; index keys are coats on numbered chairs).
- **One question at a time when they're lost** (milestone 7 sorting): three questions in one message left them lost for an hour. What got them moving: a concrete number example of the rule, one small question, and, when they were stuck on turning a plan into code, a code skeleton with blanks that map line by line to their plan.
- They learn well from hints plus "how would you test that" (hovering links, Slow 3G throttling).

**What they know well now** (build on it, don't re-teach): the three ways RLS says no (`42501` on insert; no error + `[]` on update/delete; `42501` permission denied from a column grant), `23505` unique violations, "prove the row exists before testing that it's blocked", the `useEffect` fetch pattern with `ignore` and full deps arrays, `null` vs `[]` state, code after `.then` running before the response, one-variable checks for TypeScript narrowing, `.maybeSingle()`, upsert with `onConflict`, `( )` vs `{ }` arrow bodies, template literals in JSX, the `0 &&` trap, and `File`/`Blob` basics from the photo walkthrough.

## Testing by hand
**Accounts:** two in Supabase, one editor (`0a92e20e…`) and one family (`e73676e7…`).

**Console-testing tips:** don't sign out to switch accounts (the built-in email sender allows only a few per hour); keep the editor and family in separate browsers. The console shows only the last result of a multi-line paste, so save each result in a variable and `console.log` them, or run lines one at a time. Firefox won't let you redeclare a `const`, so use new names. Double-check which window you're in (the header shows the name). Harmless noise: Firefox rejects Cloudflare's `__cf_bm` cookie on the signed photo URLs.

### The magic-link debugging checklist (if sign-in bounces back to /login)
If clicking the link lands back on `/login`, check in order:
1. Hover or copy the email link: what's the `redirect_to=` value? It should be the origin you signed in from (`http://localhost:5173` locally, the `netlify.app` URL live), and that origin must be in Supabase's Redirect URLs. If the dev server ran on another port (e.g. 5174), Supabase falls back to the Site URL. Add it under Auth → URL Configuration → Redirect URLs if needed.
2. After clicking, look at the address bar or F12 console for error params like `#error=access_denied&error_code=otp_expired`. Links are one-use and expire, and email scanners sometimes "click" them first.
3. (Only if we ever switch to the PKCE flow: did the link open in the **same browser** that requested it? The code verifier lives in that browser's storage. With today's implicit flow, this is not a cause.)
4. F12 → Application → Local Storage: is there an `sb-…-auth-token` key after clicking?

Teach this as a debugging exercise: the developer drives, and Claude guides.
