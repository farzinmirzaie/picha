# CLAUDE.md — Picha 🐾

Guide for any AI agent (and human) working on this repo. **Keep this file
updated**: whenever you learn something non-obvious, change the stack, add a
convention, or hit a gotcha, edit this file in the same change. Treat drift
between this doc and reality as a bug.

## What this is

A personal website for **Picha**, a cat. Phase 1 (current) is her **profile**:
who she is, her vet/health records, daily care routine, personality, and safety
notes. Later phases add **care tools** (cat body-language guide, food
calculator, etc.) — so the stack is chosen to not box us in.

Live site: <https://farzinmirzaie.github.io/picha>
Repo: <https://github.com/farzinmirzaie/picha> (public)

## Frozen

**Picha died on 27 December 2026.** At the owners' wish the site stands still as it was
that day. Do not add to it, "improve" it or tidy it up unless they ask, and never write
about her death in the playful voice.

- `src/lib/frozen.ts`: `FROZEN_ON` is the one switch. `now()` returns that day (her age,
  countdowns, the care list), so use it instead of `new Date()` for anything about her.
- `src/data/frozen.json` holds every ledger as it was in Supabase (weights, measurements,
  training, care, daily rounds). While frozen nothing is read from or written to Supabase,
  so the site does not need it; entry forms and the Staff room card are hidden.
- The nightly rebuild (deploy.yml) and the reminders (notify.yml) have no schedule any more.
- The frozen state is the release `v0.0.178` (source). The full archive, `Picha-archive.zip`
  (built site, data, source with history), was given to the owners; it is not in this repo.
- To undo: `FROZEN_ON = undefined` and restore the two schedules from git history.

Everything below about live data and reminders describes how it worked before.

## Stack — and why

| Choice | Why |
| --- | --- |
| **[Astro](https://astro.build) 5** (static output) | Content-first, ships zero JS by default → perfect for a fast profile page on GitHub Pages. **Islands** let us drop in React/Svelte/Vue/vanilla for interactive tools later *without a rewrite* — this is the "don't block future tooling" requirement. |
| **Tailwind CSS 4** (via `@tailwindcss/vite`) | CSS-first config in `src/styles/global.css` (`@theme`). Utility classes are easy for an AI to read and edit consistently. |
| **TypeScript (strict)** | Typed data model; catches mistakes at build (`astro check` runs in `pnpm build`). |
| **[three.js](https://threejs.org)** 0.170 (pinned) | Her 3D portrait on `/majesty` only. It is imported dynamically by that page's script, so no other page ships it. Pinned because the shaders lean on three's internal chunks: upgrade deliberately, then look at her. |
| **pnpm** | Package manager. Node 22 (`.nvmrc`). |
| **GitHub Actions → GitHub Pages** | Push to `master` = build + deploy + versioned release, no manual steps. |

If you add interactivity, prefer an Astro island (`client:load` etc.) over
converting the whole site to an SPA. Keep the default static/zero-JS baseline.

## Project structure

Multi-page app with tab navigation — each tab is an Astro page. Future tools
get their own page + one new entry in the nav's `TABS` array.

```
src/
  data/picha.ts        # ⭐ SINGLE SOURCE OF TRUTH — all of Picha's info + copy
  data/supabase.ts     # shared Supabase env/config + fetch helper — server-only
  data/weights.ts      # build-time loader: weight ledger from Supabase
                       # (picha_weights) with seed fallback — server-only import
  data/training.ts     # build-time loader: training progress from Supabase
                       # (picha_training) merged into the picha.ts catalogue
  data/care.ts         # build-time loader: recurring-care "last done" overrides
                       # from Supabase (picha_care) merged over the picha.ts seed
                       # (newest wins) — server-only import. lib/health reads
                       # recurringCare from HERE, not picha.ts
  data/measurements.ts # build-time loader: body measurements from Supabase
                       # (picha_measurements) with seed fallback — server-only.
                       # Exports measurementHistory + currentMeasurements (latest
                       # per dimension). Powers the Measurements/sizing tool
  lib/dates.ts         # shared date helpers (dateLabel/shortLabel/addDays/inDaysLabel)
  lib/health.ts        # health-timeline derivations (upcoming / next / isDueSoon)
                       # — one source for the Health page, the Nav "due soon"
                       # tab badge, and the PWA app-icon badge
  lib/weight-viz.ts    # weight chart/stats renderers (build + client, no drift)
  lib/sb.ts            # Supabase REST/RPC helpers for client scripts
  three/picha/         # her 3D model, standalone: no page, scene or copy inside.
                       # createPicha() in picha.js, typed by picha.d.ts
                       # touch.js: what may not pass through what
  three/stage.ts       # the scene around her for /majesty (theme colours, light,
                       # camera, touch, frame pacing); puts the parts together
  three/follow.ts      # the camera going along to her throne and her post, and back
  three/room.ts        # her playroom: wall, floor + rug, furniture (LAYOUT)
  three/solid.ts       # Workshop (furniture from formulas, one mesh) + its shader
  three/air.ts         # light by the hour: sun shafts, dust, passing clouds
  three/camera.ts      # the camera in the visitor's hands (zoom, pan, keys, limits)
  three/senses.ts      # vibration + small sounds for everything that touches something
  three/toys.ts        # ball of yarn, red dot, treats; feather.ts is the feather
  i18n/ui.ts           # i18n chrome dictionary: LOCALES + short per-language
                       # strings (nav, picker) via t(locale, key). See § Languages
  i18n/majesty.ts      # copy of /majesty, i18n/age.ts: the age label. Apart from
                       # content.ts so a page's script need not ship the prose of
                       # the whole site; client scripts import them directly
  i18n/content.ts      # i18n page prose: get<Page>Copy(locale) + localize*()
                       # helpers (client-safe). All translated copy lives here
  layouts/Layout.astro # <html> shell, fonts, PWA, ClientRouter, shared scripts
  components/          # feature blocks + page chrome (design primitives in ui/)
    Nav.astro          # tab nav: desktop pill bar + mobile bottom tab bar (TABS array)
    PageHeader.astro   # sub-page header (kicker, serif title, blurb; avatar md+ only)
    PassportDialog.astro # the pet-passport <dialog> + opener script — include once
                       # per page; any [data-passport-open] element opens it (Tools)
    LangPicker.astro   # i18n POC: language picker (shown every visit) + the
                       # client swap engine; any [data-lang-open] opens it. See
                       # § Languages. Include once (already in Layout)
    ShareDialog.astro  # share sheet: custom QR image (assets/qr.png) + Web Share /
                       # copy-link; any [data-share-open] element opens it (Home)
    LabReportDialog.astro # report modal(s): labs (transcribed panels + flags +
                       # printout photos) or imaging (captioned films, no tables)
                       # per report `kind`. Include once on Health; any
                       # [data-lab-open="<reportId>"] opens it from `labReports`
    TrainingRules.astro # the Academy's session-rules card (hub + course pages)
    SignalCard.astro   # one body-language signal card (photo + mood chip above
                       # the title + read) for /body-language; shared across
                       # every body part (ears, eyes, future) so cards match
    ToolCard.astro     # one "In service" card on Tools (icon + title + blurb +
                       # caret); href → <a>, else <button> (the passport opener)
    WeighInForm.astro  # the weigh-in entry form — rendered twice on /weight
                       # (desktop accordion after the ledger + mobile dialog
                       # opened from the app-bar action)
    MeasureForm.astro  # the body-measurement entry form (5 optional cm fields),
                       # rendered twice on /measurements like WeighInForm;
                       # PIN-gated via the log_measurement RPC
    Footer.astro       # paw divider + credits — desktop-only unless `showOnMobile`
    ui/                # reusable design primitives — reach for these first
      Button.astro     # the pill / form button. variant solid|outline, `block`
                       # for a full-width form button, optional icon, href → <a>
                       # else <button>; extra attrs (data-*, type) pass through.
      IconButton.astro # round icon-only action (app-bar). icon + label (a11y);
                       # href → <a> else <button>; extra attrs pass through.
      SectionLabel.astro # the uppercase "eyebrow" heading above nearly every
                       # section. Slot = text; tone blush|red|amber; optional
                       # icon; tag h2|h3|p|span; spacing/reveal via `class`.
      IconBadge.astro  # the round icon circle that leads a row/card/callout.
                       # size sm|md|lg, tone blush|amber|red.
      Chip.astro       # small pill/badge (status or meta tag). tone
                       # neutral|amber|blushSolid, optional leading icon.
                       # (JS-toggled chips stay inline — see the component.)
      SheetHeader.astro # the sticky blush title bar + close button inside a
                       # dialog.sheet (Share/Passport/weigh-in dialogs).
      StatStrip.astro  # snap-scroll stat-tile carousel (Health vitals + Weight
                       # stats): edge fade gradients that show only when there's
                       # more to scroll, and reveals as one unit so every tile
                       # (incl. off-screen) is loaded, not popping in on scroll.
      StatTile.astro   # one tile inside a StatStrip. Dynamic tiles pass client
                       # hooks via valueAttrs/subAttrs (data-age, data-stat, …),
                       # never hand-written markup. DON'T add `.reveal`.
      SegmentedTabs.astro # the sliding-thumb pill tab control + switching
                       # script. Render it, then sibling [data-seg-panel={id}]
                       # panels (Health timeline filter, Reading-Picha parts).
  pages/
    index.astro        # Home — hero, share dialog (QR), story, get-to-know-her
    health.astro       # Health — vitals strip, segmented timeline, emergency
    care.astro         # Care — two zones: "Today's rounds" checklist (the daily
                       # tool) + "The care manual" (grooming, menu, litter, house
                       # rules, toxic list). If-found/contact lives on Home + Health.
    tools.astro        # Tools — in-service list (passport, weight) + 3am note
    weight.astro       # Weight tracker — build-time SVG chart + stats + ledger,
                       # all rendered from weightHistory (current="tools")
    measurements.astro # Measurements / sizing tool — current-sizes card (back,
                       # chest, neck, belly, front leg + weight), how-to guide,
                       # session log + PIN-gated entry form (current="tools").
                       # Cloud-logged like weight (picha_measurements)
    cat-years.astro    # Cat-years converter — her age in human years + slider
                       # converter + life stages; logic (catYears, humanAgeLine,
                       # felineStages) lives in picha.ts (current="tools")
    majesty.astro      # "Her Majesty": the 3D audience (current="tools"). Markup +
                       # UI wiring only; the 3D lives in src/three. See § Her
                       # Majesty in 3D
    training/index.astro   # Royal Academy hub — courses grouped by status
    training/[slug].astro  # one page per course: step ladder, rules, practice tick
    body-language.astro    # "Reading Picha" — body-language field guide; ears,
                       # eyes + tail (earSignals/eyeSignals/tailSignals, one
                       # segment each, via the shared SignalCard); paws later
                       # (current="tools")
  styles/global.css    # Tailwind @theme (paper/plum/ink/blush/amber) + animations
  assets/
    picha.jpg          # avatar photo (astro:assets; also the source for app icons)
    labs/<id>-<n>.jpg  # original report images (lab printouts + imaging films),
                       # keyed by labReports[].id + page number (LabReportDialog)
    ears/ear-*.png     # body-language ear crops, keyed by earSignals[].id
    eyes/eye-*.png     # body-language eye crops, keyed by eyeSignals[].id
    tails/tail-*.png   # body-language tail crops, keyed by tailSignals[].id
public/favicon.svg     # Phosphor paw-print on a blush tile (photo is mush at 16px)
public/icon-*.png      # PWA icons — the paw tile (favicon art at app size)
public/notification-icon.png # push large-icon: her face (must differ from the
                       # paw badge, or Android shows the same image twice)
  pages/llms.txt.ts    # /llms.txt — whole site as markdown for AI agents,
                       # generated from picha.ts at build (llmstxt.org)
public/robots.txt      # points at sitemap-index.xml + llms.txt
public/sw.js           # service worker: SWR pages, cache-first assets, Web Push
  lib/push.ts          # client Web Push opt-in (subscribe/unsubscribe/state)
scripts/notify/        # scheduled reminder sender (Node/tsx; Web Push)
  index.ts             # orchestrator: read subs → run providers → push → prune
  lib.ts               # service-role Supabase helpers + MYT date math + types
  providers/           # one module per reminder type (add here to extend)
supabase/schema.sql    # weights/training/rounds + push_subscriptions + RLS/RPCs
.mcp.json              # Supabase MCP for Claude Code (authenticate via /mcp)
.env.example           # SUPABASE_URL/ANON_KEY + PUBLIC_VAPID_KEY for local builds
.github/workflows/deploy.yml  # build + deploy Pages + auto-release + nightly cron
.github/workflows/notify.yml  # push reminders cron (every 3h, 09:00–21:00 MYT)
docs/notifications.md  # Web Push setup, secrets + how to add a reminder
astro.config.mjs       # site + base (GitHub Pages project site) + sitemap
```

### Reusable components (reach for these first)

Before hand-writing markup, check whether a component already covers it — the
UI is built from a small set of primitives, and consistency depends on reusing
them. If you find yourself repeating a class string across pages, that's the
signal to extract a new component (and document it here), not copy-paste.

- **`Button`** — every pill / form button (share, call, lullaby CTA, form
  submits, registrar actions). `variant` solid|outline, `block` for full-width
  forms, optional `icon`, `href` for links. Don't re-type the button classes.
- **`IconButton`** — the round icon-only app-bar action (share, weigh-in).
- **`SheetHeader`** — the title bar + close button inside a `dialog.sheet`.
- **`SectionLabel`** — every uppercase eyebrow heading ("Grooming", "The
  ledger", "House rules"). Never hand-write the `text-[11px] … tracking-[0.24em]
  … uppercase` string again.
- **`IconBadge`** — the round icon circle leading a row/card/callout
  (`sm`/`md`/`lg`, `blush`/`amber`/`red`).
- **`Chip`** — a small status/meta pill. (A chip whose look is toggled by a
  client script stays inline with its own `class:list` — the component is for
  static ones.)
- **`StatStrip` + `StatTile`** — the snap-scroll stat carousel and its tiles
  (Health vitals, Weight stats). Dynamic tiles get client hooks via
  `valueAttrs`/`subAttrs`; never re-hand-roll a tile or the strip.
- **`SegmentedTabs`** — the sliding-thumb pill tab control. Pass `tabs`, then
  add sibling `[data-seg-panel={id}]` panels (first shown, rest `hidden`); the
  component's script wires the switching. Used by the Health timeline filter and
  the Reading-Picha body parts.
- **`PageHeader`, `Footer`, `Nav`** — page chrome. **`TrainingRules`,
  `WeighInForm`, `PassportDialog`, `ShareDialog`** — feature blocks.
- **Dialogs**: use `dialog.sheet` + `bindDialog()` (lib/dialog.ts), never a
  bespoke modal (see § PWA native patterns).

Gotcha: don't name an Astro component prop `as` — it silently breaks Astro's
`Props` typing (use `tag`, as `SectionLabel` does).

### Supabase (cloud data)

The weight ledger lives in Supabase (`picha_weights` table; schema + RLS +
seed + the `log_weight` RPC in `supabase/schema.sql`). `src/data/weights.ts`
fetches it **at build time** over PostgREST using `SUPABASE_URL` +
`SUPABASE_ANON_KEY` (GitHub Actions secrets; `.env` locally — accepts the URL
with or without a `/rest/v1/` suffix) and falls back to the seed list in
picha.ts when they're missing or the fetch fails — builds never break. Never
import weights.ts from client scripts.

On top of the build-time render, the weight page is **live**: its client
script re-fetches the ledger on every visit (on load, on ClientRouter
`astro:page-load`, and when the tab/app returns to the foreground —
`visibilitychange`/`pageshow`, so a weigh-in logged elsewhere shows up without
a manual reload) and re-renders chart + stats + ledger via the shared
`src/lib/weight-viz.ts` module (pure string/DOM renderers used by both build
and client — keep them in sync by construction, don't fork the markup). The
Health weight tile and the Training hub/course pages revalidate the same way. The anon key is embedded in the page on purpose: RLS
allows `select` only. **Writes** go through the entry form on the weight
page, which calls the `log_weight` RPC — a SECURITY DEFINER function that
checks a staff PIN stored in the `private` schema (set it once in SQL; see
schema.sql). Same-date entries update the existing row. The PIN is remembered
per device (localStorage `picha-staff-pin`, shared with training). The Health
vitals weight tile also refreshes client-side from the ledger. The daily
rebuild (noon MYT / 04:00 UTC) keeps the static fallback + llms.txt current.

**Training progress** works the same way: content (steps, copy) stays in
`trainingCourses` in picha.ts; progress (`steps_done`, `started_on`) lives in
the `picha_training` table keyed by slug, merged at build time by
`src/data/training.ts` and re-fetched client-side on the hub + course pages.
Writes go through the `log_training` RPC (same registrar PIN) via the
"Registrar controls" on each course page: begin course, mark step passed,
undo. Rows are created on first write, so new courses only need a picha.ts
entry. The values in picha.ts are the offline seed only.

**Daily rounds** (the Care checklist) are shared across the staff's devices:
the `picha_rounds` table holds one row per day of completed item ids, read
client-side on load + refocus + `pageshow`, toggled through the `set_round`
RPC (same registrar PIN). Item definitions live in `dailyChecklist` in
picha.ts, listed in the order they happen across a day (no time-of-day labels)
— a task done more than once (meals, play) just appears more than once with
its own id. The store only tracks ids, so add/remove/reorder items freely
without touching the DB. A localStorage cache (`picha-rounds`) backs it for
offline/optimistic use. The checklist shows a sync-state note with a "Turn on
sync" action linking to the Staff room (the one place the registrar PIN is
entered now). It handles loading + error states: the first shared pull dims and
pulses the list with a "Loading…" note (bounded by an 8s timeout so a stalled
network can't spin forever), a failed pull falls back to the cache with an amber
"Offline" note, and each write pulses its own tickbox while in flight and
surfaces PIN/cloud errors instead of failing silently. A device without the PIN
just stays local. The list rolls over at **midnight MYT** (the
`careDayKey()` adds 8h to `now` → the UTC date = the MYT calendar date, so the
boundary is 00:00 MYT on every device regardless of its own timezone); the
reset is entirely this date key (a new day queries a date with no row), not
the build.

**Recurring care "last done"** lives in `picha_care` (id + last_done), so a
staff "mark done" tap on a routine chore resets its countdown without an edit +
redeploy. Item definitions (cadence, copy, stable `id`) stay in `recurringCare`
in picha.ts; only the tapped date is cloud data. `src/data/care.ts` merges the
cloud date over the seed `lastDone` at build (newest wins — a shipped seed bump
is never silently reverted), and `lib/health` reads recurringCare from care.ts.
Writes go through the PIN-gated `log_care(p_id, p_date, p_pin)` RPC (same
registrar PIN) from the "Mark done" buttons on Health (the Due soon card + each
quick-done row in Coming up). The buttons are `[data-staff-only]` (hidden until
the PIN is present) and appear only on items with `quickDone: true` — routine
chores that keep NO dated record-tab entry (nail trim, grooming, litter clean).
Between rebuilds the Health client re-applies the cloud override, re-sorts
"Coming up", and refreshes the due-soon badges live (no reload). Medical events
(deworming, parasite, boosters, vet visits) stay OFF the button: they are logged
as dated `healthTimeline` record rows instead.

**Body measurements** live in `picha_measurements` (one row per date; a column
per dimension in cm, all nullable). Dimension definitions (ids, icons) stay in
`measurementDims` in picha.ts; labels + the how-to guide are prose in
`getMeasureCopy` (i18n). `src/data/measurements.ts` loads the rows at build
(seed fallback) and derives `currentMeasurements` (latest value per dimension).
The `/measurements` page re-fetches live and writes through the PIN-gated
`log_measurement(p_date, p_back, p_chest, p_neck, p_belly, p_leg, p_pin)` RPC
(same registrar PIN) from `MeasureForm`; NULL args keep a dimension's previous
value (COALESCE), so a session can be filled in piecemeal. Units stay Latin (cm).

**Push subscriptions** live in `push_subscriptions` (endpoint + keys). Unlike
the other tables it has **no anon read** (subscriptions are device secrets):
the client writes via the PIN-gated `save_push_subscription` /
`delete_push_subscription` RPCs, and the reminder sender reads it with the
`service_role` key (which bypasses RLS). See § PWA notifications and
`docs/notifications.md`.

### Her Majesty in 3D (`/majesty`)

- **Three layers, keep them apart.** `src/three/picha/` is the cat and knows
  nothing about the site; `src/three/*.ts` is the room, the toys and the camera;
  `majesty.astro` is buttons and copy. A new scene should reuse the model as is.
- **What downloads when.** First visit: the stage chunk (three.js + model code)
  and about 1.6 MB of `assets/` (body, pads, bust, four pictures). **Everything
  under the coat is on demand**: `picha.showLayer('bones')` imports `inside.js`
  and fetches only the files that layer needs (`loadInside` in assets.js, 0.7 to
  3 MB a layer, kept for the visit). Don't import `inside.js` statically.
- **`assets/*.bin` are generated** (gzip; format described at the top of
  assets.js) from a sculpting project that is not in this repo. They can't be
  edited by hand; change shape through `sculpt.js` / `growth.js` instead.
  `parts.json` lists `[name, system]` by part id; the order must match the ids
  in the files.
- **Bones, then muscles, then skin, then coat**: joints and leg bones are sized from
  her X-rays (`BONES` in sculpt.js); one muscle table (`MUSCLES`, same file) gives the
  skin its shape and its swelling. Outline wrong? Fix the lowest layer that is wrong,
  never a missing muscle with fur. The coat lies on evened-out normals (`cn`), not on
  the skin's own, so hollows between muscles do not show in it.
  - The hind leg cannot fold flat (`limb()` in picha.js, only under a low hip). A
    resting pose whose hind paws (`h`) stand closer than that makes them slide as
    she gets up: put `h` where the leg can hold it.
  - An elbow is swung by a spring and held above the floor (`clearOf` in `limb()`). It must
    swing over the top when the floor is in the short way, or it gets stuck on the wrong
    side and a foreleg sticks out of the loaf. To check: lie, loaf, sleep in that order.
  - After any change of joints or skin the capsules in touch.js must be fitted again.
- **Head size is an estimate** (`HEAD0` in growth.js, 8.3 cm, fitted to her
  photos); everything else follows the measured numbers.
- **The yawn** has three owners: `YAWN` in `life.js` (timing, and `P.jw` = how far
  the jaw is open, 0..1), the `uSq` uniform (squeezed eyes, folded ears, whiskers)
  and `JAW` in `picha.js` (one hinge shared by skin, fur and the inside of the
  mouth). The mouth must stay hidden on the anatomy layers (`layerName`).
- **`toy` is null when nobody plays** (picha.js and `life.toy`): check it before
  reading anything off it. And after touching her mouth or paws, watch **every**
  action once, not only the one you changed: they share shader code, and a wash
  once lost its paw to the yawn.
- **Her size is live**: the page passes the latest weight + measurements from
  the ledgers to `measure()`, so logging them resizes her on the next build.
- **The playroom is all code** (no textures, no models): the wall and the floor
  are one shader each, all furniture is one mesh. Furniture stands where `LAYOUT`
  in room.ts puts it; its shadows, taps and fading (when it is between the camera
  and her) follow from that. **Nothing may stand closer than 12 to the middle of
  the rug**: that is where she plays, and her tail reaches 4.4 behind her.
  The throne and the post stand at 15 to 16 because she needs a run-up; keep about 5
  clear in front of them. Under the floor
  (paws view) the room is hidden and the plain disc is shown.
- **She has the whole room** (`YARD` in room.ts, 17 from the middle; the wall is at
  `WALL` 22, the rug ends at `RUG.r` 7.4). `room.clear(p)` gives the nearest place where
  she or a toy fits: send anything on the floor through it. She goes to her `haunts`
  (windows, water bowl, box, patch of sun) by herself. Chases are braked by
  `touch.ahead(r)`, the free way in front of her, not by a circle. `BAYS` must stay even
  (window, panel, window). The camera's reach is `YARD` too.
- **She uses her furniture** (`picha/den.js`): `picha.visit('throne' | 'post')`,
  from a tap, a chip, or rarely by herself. The two jumps are the timelines `UP`
  and `DOWN` (same idea as the pounce); the scratching is `claw()`.
  The scene tells her where things are (`picha.settle(places)`), so moving
  `LAYOUT` is enough; changing the seat's size also means checking `ROOM`,
  `TOUCH` and `fence()`, which keep all of her on the cushion.
  - `picha.perch` = she is up there; `picha.bound` = what she is busy with (the
    camera, `follow.ts`, reads it). Anything asked of her goes through
    `den.hold()`, which lets her finish a jump and get down first. New ways of
    asking her something must call it too, or she walks off through the air.
  - **Heights come from one function**, `ground(x, z, y)` in room.ts: rug 0,
    floorboards -0.1, foot of the post, cushion (only for something already above
    the floor, `y > 0.8`). Every paw has its own `g`, her body the hind paws' `g`;
    fur, contact shadows and the shadow camera follow through `uGY`.
  - Reduced motion: she only walks over, and never goes by herself.
- **How she gets about** (`picha/gait.js`): `PACE` has the speeds (units of 10 cm a
  second), `BEAT` the strides a second for each speed, `OFF` the footfall of walk,
  trot and run, `carry()` what her trunk does (bob, bow of the back, lean, braking).
  `life.tread()` drives her: it plans the brake so that she arrives, never creeps,
  and slows for bends. What she is up to (`setOff(mood)`) picks the gait: `stroll`
  alone, `walk` for the Walk button, `trot` when sent somewhere, `run`
  after prey, sometimes after a `prowl`. The pose is called `walk` in every gait.
  - `feet.js` keeps a clock per paw (`o.c`: in the air up to 0.36, then down), so a
    change of gait never makes a paw jump. A leg at full stretch lets go of the floor
    instead of being dragged.
  - Raise a speed and you must check the stride: speed / BEAT x share on the floor
    must stay under about 2.2 units, or her legs cannot reach and the paws slide.
  - `plan()` while she runs waits until she has braked (`life.halt`).
  - The camera trails her by a spring (`trail` in stage.ts), it is not bolted to her.
- **Nothing passes through anything** (`picha/touch.js`): she is a couple of dozen
  capsules, the furniture is `solids` in room.ts (`sd(p, n)`: signed distance and
  the way out). The general rules live there: `tail()` keeps the tail out of her
  and the furniture, `part()` leads a paw in the air round the others, `reach()`
  keeps a batting paw out of her own head, `head()` lifts the head clear of what
  she leans over, `steer()` walks her round furniture and the loose ball,
  `room()` keeps the place where she settles free, `push()` moves a toy out of
  her. New furniture needs an entry in `solids`; new toys should call
  `picha.push()`. If the capsules must change, measure them against the skin.
- **Playing**: `stage.play(call | treat | ball | feather | laser | throne | post)`. The page has
  one row of play chips, which gives way to the layer chips while looking inside,
  so there are never more than two rows. Toys only report where they are; what she
  does about it is `life.js` (`play` for things in the air, `hunt` for things on
  the floor, `errand` for being sent somewhere, `nibble` for eating).
- **Whose touch is it** (stage.ts, `pointerdown`): the ball, then her, then the
  camera. A tap that is on nobody goes to `visit()`: the floor sends her there, a
  piece of furniture gets a remark. Stroking has limits: the belly is a trap,
  under the chin is best (`picha.chin`), and `patience` runs out.
- Remarks are `says` in `getMajestyCopy` (i18n/majesty.ts), keyed by `StageRemark`. The first-visit
  hint is remembered in localStorage `picha-audience`.
- **Reduced motion**: she watches toys but does not chase; the dot does not roam.
- **Her pace** (life.js: `STAGE[..].d`, `TIME`, `HOLD`, `RATE`; keep it a real cat's):
  she sits in about 0.8 s, stands up in 0.8, lies down in 1.1, drops into a crouch in
  0.4, a swat lasts 0.3, three licks a second. Calm things stay slow (curling up 2.7,
  the yawn 3.75). `life.brisk` = somebody asked; left to herself she takes about a
  quarter longer, and no two times are the same length.
  - A press must show within 0.2 s: `life.hear()` (ears, head, a dip of the weight).
    Call it from any new way of asking her something.
  - `NEXT` is which position can follow which. On the way to something else she cuts
    over at about two thirds of a stage, and speed carries across (`st.mom` for the
    pose, `mv.cx/cz` for where she stands, `fly` for a paw in the air). In `step()`
    a new pose must start one `dt` in, or she stops for one picture.
  - `ready` (nearly there, paws down) starts the next thing; `settled` (quite there)
    only for the hop and the post, which measure from where her paws are.
  - She cannot be interrupted between take-off and landing (`den.hold`); the request
    waits and is done as she lands.
  - Gaze (`look`, `glance` in picha.js) jumps and then holds still. Do not ease it
    continuously, that is what made her look drugged.
- **What she does while doing nothing** is `picha/idle.js`: breathing, blinks, ears,
  gaze, dozing, dreams, small habits (`start('lick' | 'sniff' | 'shake' | ...)`).
  - Ears turn round their own axis through `uEt` (left, right; 0 forward, about 1.2
    straight back). `uEar` only tilts them: big turns with it dent her crown.
  - Anything that makes a noise calls `picha.listen(point, loud)` and she turns an
    ear to it, and her head if it is loud.
  - `picha.stirring` keeps the picture at full frame rate while she does one of these.
- **Contacts** (paw down, landing, claw, bite) are spotted by `picha/feel.js` and
  told through `picha.onFeel`; toys tell theirs through `onContact`. `senses.ts`
  turns both into vibration and sound, so a new contact is one line in `FEEL`.
  A phone's motor is only on or off, so character comes from timing: `p` is one tick,
  `swell` a soft push (fast on/off with an envelope), `rasp` irregular grains. Patterns
  depend on the force, on what is under her (`rug`, `wood`, `cushion`) and on how near the
  camera is. Keep them short and light; a stronger one may cut a weaker one off.
  iPhones do not let web pages vibrate: the button is hidden there. The choice is
  kept in localStorage `picha-buzz`; off by default under reduced motion.
- **Light follows the visitor's clock** (`atHour` in air.ts), on top of the light or
  dark theme. The light on her carries hardly any colour, and the shafts stay clear
  of her: she must read as white at every hour. `majesty.debug.setHour(18)` shows one.
- **Free camera** (`look('free')`): every drag is the camera's, even on her; a single
  tap waits 270 ms in case it is a double tap. Limits are in camera.ts. Nothing may
  move the camera by itself in this view.
- **Her tail goes up and hooks over at the end** when she stands or strolls (`tail` in the
  poses: heading at root and end, then height at root and how far it bends by the end), is an
  arch behind her at speed and low when she stalks (`carry()`). From her photos, as are the
  leap (hind legs nearly straight, paws still down, body 20 degrees up at take-off: `LEAP` in
  life.js with `GO`, `RY`, `AIR` in feet.js, change them together), the golden eyes and the
  sleek back and flanks. Do not shorten the hair on top of her back: the skin shows as specks.
- **Her head was measured in a video** (five frames, camera position solved from eye corners
  and nose, model rendered from the same spot). From that: the length of the ears (`RM` in
  `EAR`), the fold at the foot of their outer edge, eyes turned outward by 0.28, the nose
  bridge that hides the far eye, whiskers that hang. Lilac skin shows at the temples, tear
  corners and nose bridge: `bareS` (skin shader) and `lil` / `temple` (hair) must agree, or
  the short hairs show as specks. The furrow behind the cheek is covered by long tufts
  (`fw_`); pushing the skull out there instead tears the coat.
- **Half-closed lids**: `up`, `lo`, `ch` in the eye shader. The outer corner must sink with
  the lids (`ch`), otherwise she looks angry instead of sleepy.
- **Coat is pure white, no collar** (owner's call: yellow in her photos was
  medicine).
- **Part names stay in anatomical English/Latin** in every locale; only the
  system label ("Bone", "Nerve") is translated. The one-line notes
  (`part-notes.js`) are English and shown on the English page only. They are
  general cat anatomy, not her medical record.
- The model files are plain JS with `@ts-nocheck`, on purpose; `picha.d.ts` is
  the contract, so update it with any API change.
- **Privacy**: nothing showing people or the home belongs in `assets/`. The
  textures are crops of her only, with metadata stripped.
- **Debugging**: put `data-debug` on `[data-majesty]` before the script runs and
  `window.majesty` exposes the model plus `debug.pause/advance/draw`, which is
  how to step her in a headless browser (software WebGL is slow).
- **Fur runs in two passes** (`strands.js`). What is the same for a whole hair is
  worked out once per hair into a small integer texture; the ribbon vertices only
  read it. Both come from the one shader text in picha.js, cut at the line
  `//@STRAND`: above it is per hair (never use `t` there), below per vertex. A
  value from above that is needed below must go through PACK and UNPACK in
  strands.js, or the ribbon shader does not compile. `renderShadow(renderer, cam)`
  runs this pass too, so call it before every draw.
- **Never let the vertex shader and its fallback drift**: devices without the
  texture format run the uncut text. To see that path, make
  `checkFramebufferStatus` return 0.
- **Dressing her is sliced** (`await breathe()` in picha.js, about every 12 ms).
  Put one into any new long loop. Random numbers must keep their order, or every
  hair changes. Hot loops go into small functions of their own (`relax.js`): the
  head's function is too long for a browser to optimise.
- **Frame rate**: at most about 60, half of that when nothing but her breathing
  has moved for 1.5 s (`settle` in stage.ts; new things that move belong in
  `busy`, or in `picha.stirring`), nothing when hidden or scrolled away. `judge` steps quality down below
  about 33 fps and up again after a good stretch, waiting longer after each failure.
- `majesty.astro` starts her files and the code together, after asking for WebGL
  on the same canvas (three reuses that context).
- The stage must be disposed on `astro:before-swap` (the page does this through
  an AbortController) or ClientRouter leaks a WebGL context per visit.

### AI-friendly surface

The site is meant to be readable by agents as well as humans:

- **`/llms.txt`** (src/pages/llms.txt.ts) renders the entire profile as one
  markdown document straight from `picha.ts` — same facts as the HTML, plain
  voice. It's linked from every page's `<head>` (`rel="alternate"`) and from
  robots.txt. New data added to picha.ts should be added there too.
- **`@astrojs/sitemap`** emits `sitemap-index.xml` (linked in `<head>` via
  `rel="sitemap"` and robots.txt).

### The golden rule: edit data, not markup

**To update Picha's info, edit [`src/data/picha.ts`](src/data/picha.ts).** The
pages are data-driven — add/adjust fields there and the UI follows. Only touch
pages/components when changing *layout or design*, not content.

- Her **age is computed** from `BIRTH_DATE` (`ageLabel()`), so it never goes
  stale. Don't hardcode age anywhere.
- **`healthTimeline`** is one dated list; `health.astro` splits it at render
  time into *done* (past dates), *coming up* (future), and *on the list*
  (no date). To record a completed visit or schedule something, just add/date
  an entry — no markup changes.
- **`labReports`** holds diagnostic reports, linked from a `healthTimeline`
  entry via `reportId`. The record card then shows a "view" action that opens
  `LabReportDialog`. `kind`s: `'labs'` (default) renders transcribed panels
  (tables + out-of-range flags) + the original printout photos; `'imaging'`
  (X-ray/ultrasound) and `'surgery'` (clinical photo set) show captioned,
  contain-fit images on a dark tile; `'document'` (scanned report pages, e.g. a
  histopath PDF rendered to page images) shows them contain-fit on a light tile.
  `'memory'` is photos of her (her last day): no disclaimer, no captions, left out
  of `/llms.txt` reports, and never the playful voice.
  Each non-labs kind has its own `getLabCopy` override block for the
  chip/title/intro/disclaimer; the dialog's `contain` (object-fit) and
  `darkTile` (tile colour) flags are set per kind.
  Images live in `assets/labs/<id>-<n>.jpg`; `imageCaptions[]` (index-aligned,
  facts shown verbatim, e.g. "Thorax · lateral") label them. Numbers/codes/
  units/captions are language-neutral facts kept exactly as printed (results as
  strings); only the modal chrome is translated (`getLabCopy` in i18n, with an
  `imaging` override block). Set a row's `flag: 'high'|'low'` only when the
  report itself flagged it — the site never diagnoses. Also in `/llms.txt`.
- **`treatment`** is the standing "Doctor's orders" slot on Health: add an
  entry whenever the vet prescribes a medication or routine, delete it when
  the course ends. The section (and its llms.txt block) hides when the list
  is empty. Doctor's orders lives on Health only (not duplicated on Care).
- **`recurringCare`** holds repeating upkeep (`intervalDays` + `lastDone` →
  computed next-due; an explicit `nextDue` overrides the computation — use it
  to anchor a first appointment, then set `lastDone` and drop it). It merges
  into "Coming up" sorted by due date, with "every X" and `where` chips
  (at home / at the vet / at the salon); entries without `lastDone`/`nextDue`
  show "not started yet" at the end. If a due date passes before the next
  rebuild, the client-side countdown chip shows "(overdue)". **After doing a
  recurring task, update its `lastDone`** — the next due date and the
  "Next due" vitals tile follow automatically. Each item needs a stable `id`
  (the cloud key). Routine chores with no record-tab log get `quickDone: true`,
  which adds a staff "Mark done" button on Health that stamps `lastDone = today`
  in `picha_care` (see § Supabase) — so those no longer need a manual edit.
  Medical events keep `quickDone` off and are logged as `healthTimeline` rows.
- **`trainingCourses`** holds course CONTENT for the Royal Academy
  (/training); PROGRESS lives in Supabase (see § Supabase). Status is
  derived: `startedOn` set → in session; `stepsDone >= steps.length` →
  graduated; else on the syllabus. **Record milestones with the registrar
  controls on the course page**, not by editing picha.ts. The "practiced
  today" tick on course pages is localStorage (`picha-training`,
  `{date, done[slug]}`, daily reset) — milestones are cloud data, daily
  practice is on-device.
- **Weight ledger lives in Supabase** (`picha_weights`; see § Supabase). All
  weight UI (Weight tracker chart/stats/ledger, Health vitals tile,
  llms.txt) reads from `src/data/weights.ts` at build time. **To log a
  weigh-in, insert a row in the Supabase Table Editor** (date + kg); it
  deploys on the next push/nightly rebuild. `weightHistory` in picha.ts is
  only the offline seed fallback — don't log real weigh-ins there.
- `contact.owners` is an array of `{ name, phone }` — both owners are shown
  everywhere contact appears (footer, emergency, if-found).

### Voice & tone (copywriting)

Playful, deadpan "Picha owns the place, the humans are staff" — she grants
cuddles, employs the humans, files complaints about thunder. Keep it in that
voice **everywhere**… except where safety demands clarity: `callVetIf`,
`toxicItems`, `recovery.points` and treatment instructions stay plain and
unambiguous (jokes end where the vet begins). Facts (dates, doses, products)
must stay exact.

## Commands

```bash
pnpm install      # once
pnpm dev          # local dev server (http://localhost:4321/picha)
pnpm build        # astro check (typecheck) + static build → dist/
pnpm preview      # serve the built dist/ locally
```

Note: `base` is `/picha`, so local URLs are under `/picha` (e.g.
`http://localhost:4321/picha`).

## Deployment & releases

`.github/workflows/deploy.yml` runs on every push to `master` (plus a daily
noon-MYT / 04:00 UTC rebuild and manual dispatch, which redeploy but skip the
release):

1. **build** — `pnpm build` (with `SUPABASE_URL`/`SUPABASE_ANON_KEY` secrets
   for the weight-ledger fetch), upload `dist/` as the Pages artifact.
2. **deploy** — publish to GitHub Pages.
3. **release** — auto-increment the patch version (`vX.Y.Z`), tag it, and create
   a GitHub Release (push events only).

Pages is already enabled (**Settings → Pages → Source: "GitHub Actions"**). This
was a required one-off: the default Actions token can't auto-enable Pages
(`Resource not accessible by integration`), so `enablement: true` was removed
from the workflow — don't add it back.

Versioning is patch-only auto-bump. To cut a minor/major version, push a tag
manually (e.g. `git tag v0.1.0 && git push origin v0.1.0`) — the next auto-bump
continues from the highest existing tag.

## Dynamic dates (client-side)

The site is statically built, so anything relative to "now" would otherwise
freeze at build time. To keep it live, `src/layouts/Layout.astro` runs a shared
client script on every page (re-runs on `astro:page-load` after ClientRouter
swaps):

- `[data-age]` spans → refilled via `ageLabel()` from `src/data/picha.ts`
  (fractional months to one decimal, e.g. "~7.7 months old").
- `[data-until="YYYY-MM-DD"]` spans → filled with `inDaysLabel()` (in
  `lib/dates.ts`): "today"/"tomorrow"/"in 12 days", and month+day phrasing past 30
  days ("in 2 months and 4 days"). Dates more than ~2 months out get no
  countdown at all. Past dates show the `data-overdue` text if set, else the
  confirm-with-the-vet note.
- `.reveal` elements → scroll-reveal via IntersectionObserver (elements in
  the same intersection batch get a short capped stagger, assigned by the
  script); skipped under `prefers-reduced-motion`.
- **"Due soon"** (Health `[data-due-soon]` card + the Nav Health tab badge +
  the PWA app-icon badge) → decided live by `applyDueSoon()` in Layout against
  the visitor's clock, off the soonest due-date on `<body data-health-next>`
  (threshold: `DUE_SOON_DAYS` = within 2 days / overdue). Runs on load,
  `astro:page-load` and `visibilitychange`, so it flips across midnight / on
  refocus without a rebuild. The card is always in the DOM (hidden), so it must
  NOT use `.reveal`; its build-time state is the no-JS fallback.

The server still renders a build-time value inside those spans as the no-JS
fallback. **Add new relative dates by using these hooks**, not hardcoded text.
(The health timeline's done/upcoming *split* is build-time — fine, since every
push rebuilds.)

## PWA (installable)

The site installs as an app (Add to Home Screen / install icon):

- `public/manifest.webmanifest` — name, icons, `start_url`/`scope` = `/picha/`.
- `public/sw.js` — service worker. Pages/HTML use **stale-while-revalidate**
  (serve the cached shell instantly, refresh the cache in the background) so
  in-app ClientRouter navigations — which are NOT `mode:'navigate'` and would
  otherwise hit the cache-first path and go stale — stay current without a
  manual reload; hashed assets are cache-first; cross-origin (Supabase) is never
  cached, so live data is always fresh. Bump `CACHE` (`picha-vN`) when the
  precache list OR the fetch strategy changes.
- Registration + `<link rel="manifest">` + apple-touch meta live in
  `src/layouts/Layout.astro`. Use the `asset()` helper for base-prefixed URLs
  (BASE_URL already ends in `/` — don't double the slash).
- **Native feel**: scrollbars are hidden under `@media (display-mode:
  standalone)` (global.css), and `Layout.astro` fires `navigator.vibrate(8)` on
  `pointerdown` of any link/button (Android haptics; iOS lacks the API — safe
  no-op). Keep both when adding new interactive UI.
- **Mobile chrome**: sticky app bar (tab label + optional right-side action,
  in `Layout.astro`, `md:hidden`) on top + bottom tab bar. The footer is
  desktop-only except on Tools (`<Footer showOnMobile />`); body bottom padding
  (`pb-20 md:pb-0`) clears the tab bar. **New pages: no mobile footer** — use
  plain `<Footer />` (desktop-only), and give the last section its own
  `pb-10 md:pb-0` so the content has a little breathing room above the tab bar
  on mobile (see body-language.astro).
- **Native UI patterns in use** (reuse these before inventing new ones):
  snap-scroll stat tiles (the `StatStrip.astro` component — Health vitals +
  Weight stats), segmented
  control with sliding thumb (`[data-seg]`, Health timeline), grouped inset
  lists (rounded card + `divide-y` rows, Care/emergency), modal dialogs
  (`dialog.sheet` + `bindDialog()` from lib/dialog.ts: centred card on
  desktop, slide-up bottom sheet on mobile — give new dialogs `class="sheet"`
  and `max-md:rounded-b-none` on the inner card), and the "Today's rounds"
  checklist (Supabase `picha_rounds` shared across devices + `picha-rounds`
  localStorage cache; item ids come from `dailyChecklist` in picha.ts — keep
  them stable). Content inside initially-hidden panels must NOT use `.reveal`
  (the observer never fires for them).
- **Notifications**: Web Push is built (background reminders that fire while
  the app is closed; Android/Chrome mainly, installed iOS 16.4+). Devices
  opt in via the **Reminders** toggle in the Staff room (PIN-gated); the
  `push` / `notificationclick` handlers in `public/sw.js` render a generic
  `{title, body, url, tag, setBadge}` payload (`setBadge` lights the app-icon
  badge from the SW while closed); the scheduled sender (`scripts/notify/`, run
  by `.github/workflows/notify.yml` every 3h, 09:00–21:00 MYT) reads
  subscriptions and pushes. Two providers today: `daily-checklist` (every tick;
  pending Care rounds) and `due-soon` (once a day / manual; soonest health item
  within `DUE_SOON_DAYS`, also sets the badge — reuses `lib/health`). **Extend
  it by adding a provider** in `scripts/notify/providers/` — no client/SW
  changes. Full setup, secrets and the extension guide: `docs/notifications.md`.
  (Local scheduled notifications without a server aren't possible — the
  Notification Triggers API is dead.)

### Regenerating icons

App icons are her actual photo, square-cropped with macOS `sips`
(no ImageMagick needed — `sips` also rasterizes SVG if ever needed):

```bash
# square face crop (offset keeps ear tips + collar in frame), then sizes
sips --cropOffset 40 0 -c 989 989 src/assets/picha.jpg --out /tmp/picha-square.jpg
sips -s format png --resampleWidth 512 /tmp/picha-square.jpg --out public/icon-512.png
sips -s format png --resampleWidth 192 /tmp/picha-square.jpg --out public/icon-192.png
sips -s format png --resampleWidth 180 /tmp/picha-square.jpg --out public/apple-touch-icon.png
```

The favicon stays the drawn cat (`public/favicon.svg`) — a photo of a white cat
is unreadable at 16 px. After changing icons, bump the SW `CACHE` version so
installed clients pick them up.

## Languages (i18n) — how to handle translation

The site is going **fully multilingual**. Treat i18n as a first-class concern
in every change from now on.

**Standing rules (apply to all new work):**

- **No hardcoded user-facing English in markup.** Every string a visitor can
  read is a keyed entry with one block per locale; components render the active
  locale's string. If you add copy, add the key to **every** locale block in
  the same change (an English-only addition is a bug).
- **Facts vs copy.** Keep language-neutral facts (dates, weights in kg, phone
  numbers, doses, product names, ids, icons, `intervalDays`) single-source; only
  **prose** is per-locale. So a weight/date/product change is still made once,
  and translations never drift from the facts. When you touch `picha.ts`, move
  the prose into the locale dictionaries and leave the facts in place.
  - Proper names + owner nicknames (`Picha`, `Farah`, `Farzin`, `Daddy`,
    `Mommy`) go through `localizeName(name, locale)` (i18n/content.ts). They
    stay Latin/English for en/ms/zh (owner decision — "Hubungi Mommy",
    "致电 Daddy" on purpose), and render in Persian script for `fa`
    (پیچا / فرح / فرزین / بابا / مامان) since a Latin name inside an RTL Persian
    page reads badly. Add a name to the `fa` block of `nameTr` to localize it;
    other locales fall through to the passed-in value.
- **Translate the voice, not the words.** Keep the playful "staff of the cat"
  register in every language (Malay, Chinese, …); a literal translation that
  loses the humour is wrong.
- **Safety/medical copy stays exact and gets owner-verified.** `toxicItems`,
  `callVetIf`, `treatment`, doses, `recovery`, and anything medical must be
  translated carefully and **confirmed by the owners** before shipping — the
  "jokes end where the vet begins" rule holds in every language. Flag these for
  review rather than assuming a translation is safe.
- **Languages:** English (default), Bahasa Malaysia, Chinese (`zh`), Persian
  (`fa`, RTL) — all live. Add one by adding its code to `LOCALES` +
  `astro.config` `i18n` (locale + `fallback`), an endonym to `localeLabels`,
  and a full locale block with the same keys in every dictionary (plus a branch
  in the `localize*` helpers and `lib/dates`/`lib/weight-viz` if its grammar
  differs); the picker (`LangPicker`) picks it up automatically.
- **RTL (Persian, and any future RTL locale).** Add the code to `RTL_LOCALES`
  in `i18n/ui.ts`; `Layout` then sets `<html dir="rtl">` and swaps the font to
  Vazirmatn via a `html[lang='fa']` rule in `global.css` (Fraunces/Nunito have
  no Persian glyphs). **Never use physical-direction utilities** (`ml-`/`mr-`/
  `pl-`/`pr-`/`left-`/`right-`/`text-left`/`text-right`) for reading-flow — use
  logical ones (`ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`/`text-start`/`text-end`)
  so they flip with `dir`. Directional icons (caret/arrow) get `rtl:-scale-x-100`.
  Interactive JS that positions by axis (SegmentedTabs thumb transform,
  StatStrip scroll fades) branches on `direction === 'rtl'`.
- **Persian digits + Jalali calendar.** `lib/dates` uses `fa-IR` (Intl gives
  Jalali dates + Persian digits automatically — vet dates show as e.g.
  `۲۴ مرداد ۱۴۰۵`, the same instant in the Persian calendar). Use `faDigits()`
  for calendar-ish counts (days/months/years/step numbers) in generated prose;
  **kg / gram measurements stay Latin** (measurement clarity — the weight chart
  and ledger keep Western numerals). Clinical-status date subs
  (`11 Jul 2026`) are static labels and stay Gregorian in every locale.

**Mechanism (live — this is how it works now).** **Astro native i18n**:
locale-prefixed static routes (`/picha/` = English, `/picha/ms/` = Malay,
`/picha/zh/` = Chinese, `/picha/fa/` = Persian/RTL) via `astro.config` `i18n`
(`locales: ['en','ms','zh','fa']`, `prefixDefaultLocale: false`,
`fallbackType: 'rewrite'`, `fallback: { ms:'en', zh:'en', fa:'en' }`).
SEO-friendly, English served with no JS.

- **One locale-aware page file per route — NO per-locale route files.** Each
  page/component reads `Astro.currentLocale` and pulls prose from the
  dictionaries; the `rewrite` fallback *re-renders* that same page with
  `currentLocale = 'ms'` to produce every `/ms/*` route automatically. Do NOT
  create `src/pages/ms/*` files. (The `/ms/404` fallback isn't generated, but
  GitHub Pages only serves the root English `404.html` anyway.)
- **Dictionaries.** `src/i18n/ui.ts` holds short chrome strings (nav, picker)
  via `t(locale, key)`. `src/i18n/content.ts` holds the larger per-page prose
  as `Record<locale, …>` objects with `get<Page>Copy(locale)` getters, plus
  `localize*()` helpers that overlay Malay prose onto a facts object keyed by a
  stable id (signals by `<part>-<id>`, health items by English `detail`,
  courses by `slug`, checklist by id). content.ts is **client-safe** (only
  imports facts from picha.ts + lib/dates), so client scripts import it too.
- **Client-side strings** (checklist notes, the weight/cat-years/training live
  UIs) read the active locale from `document.documentElement.lang` and call the
  same getters/helpers — build and client never drift.
- **Dates.** `lib/dates` (`dateLabel`/`shortLabel`/`inDaysLabel`) take an
  optional `locale` (`ms` → `ms-MY` month names + Malay phrasing). Pass the
  active locale wherever a date is rendered. `lib/weight-viz` string functions
  (`deltaLabel`/`rowDeltaLabel`/`chartAriaLabel`/`chartSvg`) take a `locale`
  too (inline Malay, kept dependency-free).
- **Nav/links** build locale-prefixed hrefs (`Nav`, `PageHeader`, per-page
  `lb`) so in-locale navigation stays in the locale. The picker
  (`LangPicker`) links between locale routes and stores the choice
  (localStorage `picha-lang`) for the future first-visit gate.

**Status:** every rendered page + shared component is fully localized (en + ms
+ zh + fa). The language picker no longer opens on load; it's reached from the
globe in the desktop nav + the mobile app-bar translate button. `/llms.txt` is
intentionally English only (canonical machine-readable doc). When you add a
page/string, add its keys to **every** locale block in the same change.

**⚠️ Owner-verify the medical/safety Malay, Chinese AND Persian** before
trusting it as final: `callVetIf`, the health timeline/recurring/clinical
details, `toxicItems`, and the body-language danger/eye-health states were
translated carefully and kept plain, but must be confirmed by the owners (jokes
end where the vet begins, in every language).

## Conventions

- **Git workflow**: always `git pull origin master` before starting, then
  commit and **push directly to `master`** (owner's standing instruction —
  every push deploys). Main development happens on Claude desktop; mobile
  sessions make small tweaks, so syncing first avoids clobbering each other.
- **Content lives in data**, not JSX/markup (see golden rule above).
- **Dark mode** is automatic via `prefers-color-scheme` (Tailwind `dark:`
  variants). Style both light and dark when adding UI.
- **Comments**: keep them minimal and about *why*, not *what*.
- **Contact info is public on purpose.** The owners chose to publish `contact`
  (Farzin's and Farah's first names + phones) and the `microchip` number so the
  site doubles as an "if found" tag. Only publish what the owners have
  approved — legal full names and anyone else's details stay out.
- **Voice**: playful staff-of-the-cat tone (see § Voice & tone) — but emergency
  and medical instructions stay plain.
- **No em dashes (—) in site copy** (owner's rule; they read as AI-written).
  Use commas, semicolons, colons, periods or parentheses instead. En dashes in
  numeric ranges (2–4 weeks, 3–4.5 kg) are fine. Applies to everything
  rendered on the site, not to code comments or this file.
- **Icons, not emoji.** UI icons are Phosphor via `astro-icon` (build-time
  inline SVG, zero JS): `<Icon name="ph:paw-print" />` from
  'astro-icon/components'. Data `icon` fields hold the full name (`ph:x`).
  Verify a name exists in `@iconify-json/ph/icons.json` before using it
  (`comb` doesn't — we use `paint-brush`). Emoji only survive in <title> tags.
- **Tabs**: Home / Health / Care / Tools. Safety was folded into Care
  (house rules + toxic list + if-found). New tools: build the page, list it on
  tools.astro, or give it a TABS entry (keep the mobile grid-cols in sync with
  the tab count).
- **Accessibility**: images have real `alt` (decorative ones use `alt=""`);
  decorative emoji use `aria-hidden`. Keep it that way.
- Run `pnpm build` before committing — it typechecks and must pass clean.

## Avatar photo

The hero + footer avatar is `src/assets/picha.jpg`, rendered through
`astro:assets` `<Image>` (optimized to WebP; needs the `sharp` dependency). It
sits in a circular frame with `object-cover` + `object-position: 50% 22%` to
focus her face. To change the photo, replace that file; adjust `object-position`
if the framing needs it. The favicon is the Phosphor paw-print path inlined in
`public/favicon.svg` on a blush tile — regenerate by pulling the path from
`@iconify-json/ph/icons.json` if the brand icon ever changes.

## Roadmap (not built yet)

Tools phase — each is a good candidate for an Astro island or its own page:
cat body-language guide, food/portion calculator, weight tracker, vet-visit
reminders. Don't build these until asked; Phase 1 is the profile.
