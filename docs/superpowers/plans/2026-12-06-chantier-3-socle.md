# Chantier 3 · étape 1 — Socle « B · Revolut » + Accueil + Banque — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the whole ENT the validated « B · Revolut » look: new tokens, Papicons icons, new sidebar and mobile tab bar, shared UI pieces with fast animations. Then rebuild Accueil (`/dashboard`) and Banque (`/bank`) on that base.

**Architecture:** CSS custom properties in one tokens file feed both Tailwind (`lv-*` colours) and the legacy classes (`--discord-*`, `.glass-card`, `.btn-primary`). Pages that have not been redesigned yet therefore switch to the new palette at once, without being rewritten. The navigation lives in a tested data module that drives both the sidebar and the mobile tab bar. Animations are plain CSS plus one count-up hook, and all of them are switched off under `prefers-reduced-motion`.

**Tech Stack:** Next.js 14.2 App Router, Tailwind 3, React 18, Vitest 3 (unit project), Papicons SVGs (MIT) vendored as React components.

**Spec:** `docs/superpowers/specs/2026-12-06-lunaverse-refonte-design.md` §3. Validated mockup: https://claude.ai/artifact/5d97MKpzyBJEExaiXZeDCG (Accueil desktop, Banque desktop, Accueil mobile).

## Global Constraints

- One dark theme only. The `theme-space` and `theme-neon` themes and the theme picker go away. Everything is built on CSS tokens so a light mode can be added later.
- Colours, exactly as in the validated mockup:
  - background `#0b0b10`
  - main panel `#14141b`
  - card `#1c1c25`, card hover `#24242e`
  - line `#26262f`
  - text `#e8e8ee`, secondary text `#c9cad3`, muted `#8b8c99`
  - accent text `#a9b4ff`, positive `#7ee0a8`
- The money/primary-action gradient comes from the logo: `linear-gradient(135deg,#000044 0%,#0a1590 55%,#3346ff 100%)`. It is used ONLY for money, the main action of a page, and gains.
- Typography is Inter. Big amounts are 800 weight with letter-spacing `-.04em`. Page titles are 34px/800.
- Icons are Papicons only (https://github.com/PapillonApp/Papicons, MIT). No emoji in the navigation, and no lucide-react in new or touched components.
- The logo is the real `/logo.png`.
- Navigation groups:
  - **Scolarité**: Accueil, Emploi du temps, Devoirs, Cantine, Absences
  - **Vie**: Banque, Maison, Boutique, Casino
  - **Social**: Messages, Réseau
  - Secondary, at the bottom: Impôts, Recrutement, Satisfaction, Pronote (external), then Profil and Admin
  - Mobile tab bar: Accueil, EDT, Banque, Messages, Plus
- Animations are fast (≤ 250 ms): page transition, cards appearing in cascade, skeletons, press feedback, amounts counting up. None of them run under `prefers-reduced-motion: reduce`.
- The interface stays in French. No new runtime dependency (no framer-motion). Touch targets are at least 44 px, and text contrast is at least 4.5:1.
- Behaviour must not change: auth gating, unread badge, notifications, settings, logout, AED-only admin item, and every bank feature (transfer, daily, declarations, taxes, dirty money).

## Review Focus

1. Huge or long values: a balance of 1 234 567 890 € or a 32-character username at 360 px width. The amount shrinks or wraps and never overflows the card. Covered by `formatEuros` tests and the `.lv-amount` clamp in Task 4.
2. `prefers-reduced-motion: reduce`. No count-up, no stagger, no page slide; values appear in their final state. Covered by the `tweenValue` and `useCountUp` tests in Task 4.
3. Pages not redesigned yet (EDT, Maison, Casino, admin…) stay readable with the new tokens: no white-on-white, no invisible borders. Checked by screenshotting 4 of them in Task 8.
4. Role-dependent navigation. An admin sees every admin item, an AED sees only `/admin/absences`, and a student sees none. Covered by the `adminItems` tests in Task 3.
5. Empty data on Accueil: no lesson today, Pronote not paired, no homework, no menu, no transaction. Each block shows a short empty message instead of a blank area or a crash. Covered by the `nextLesson`, `upcomingHomework` and `pickMenu` tests in Task 6.

---

### Task 1: Tokens, Tailwind colours, legacy classes remapped, themes removed

**Files:**
- Create: `src/styles/tokens.css`
- Modify: `src/app/layout.tsx` (import tokens; remove `themes.css` and `ThemeApplier`; `themeColor` moves to `viewport` as `#0b0b10`)
- Modify: `src/app/globals.css` (`:root` legacy vars point at the tokens; restyle `body`, `.glass-card`, `.btn-primary`, `.btn-ghost`, `.btn-error`, the scrollbar)
- Modify: `tailwind.config.js` (add `colors.lv`)
- Delete: `src/app/themes.css`, `src/components/ThemeApplier.tsx`
- Modify: `src/components/SettingsModal.tsx` (remove the theme section only)
- Test: `src/styles/tokens.test.ts`

**Interfaces:**
- Produces:
  - CSS vars `--lv-bg`, `--lv-panel`, `--lv-card`, `--lv-card-hover`, `--lv-line`, `--lv-text`, `--lv-text-2`, `--lv-muted`, `--lv-accent-text`, `--lv-positive`, `--lv-negative` (`#ff8a8a`), `--lv-gradient`
  - radii `--lv-r-card: 22px`, `--lv-r-panel: 24px`, `--lv-r-control: 14px`
  - motion `--lv-fast: 150ms`, `--lv-base: 220ms`, `--lv-ease: cubic-bezier(.2,.8,.2,1)`
  - Tailwind `lv-bg`, `lv-panel`, `lv-card`, `lv-card-hover`, `lv-line`, `lv-text`, `lv-text-2`, `lv-muted`, `lv-accent`, `lv-positive`, `lv-negative`, each mapped to `var(--lv-…)`

- [ ] **Step 1: Write the failing test.** In `tokens.test.ts`:
  - Read `src/styles/tokens.css`.
  - Assert `--lv-bg: #0b0b10`, `--lv-panel: #14141b`, `--lv-card: #1c1c25` and `--lv-muted: #8b8c99`.
  - Assert `--lv-gradient: linear-gradient(135deg, #000044 0%, #0a1590 55%, #3346ff 100%)`, whitespace-insensitive.
  - Assert the file contains `@media (prefers-reduced-motion: reduce)`.
  - Assert `src/app/themes.css` does not exist.
  - Assert `tailwind.config.js` exports `theme.extend.colors.lv.card === 'var(--lv-card)'`.
- [ ] **Step 2:** Run `npx vitest run --project unit src/styles`. Expected: FAIL, the file is missing.
- [ ] **Step 3: Implement.**
  - Write the tokens, with a reduced-motion block that sets `--lv-fast` and `--lv-base` to `0ms`.
  - Point `--discord-dark`, `--discord-darker` and `--discord-darkest` at panel, bg and bg, and `--discord-blurple` at `#3346ff`.
  - Restyle `.glass-card` as a flat `var(--lv-card)` with radius `--lv-r-card`, no blur, no border glow.
  - Restyle `.btn-primary` with `background: var(--lv-gradient)`, white text, min-height 44px and radius `--lv-r-control`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Run `.superpowers/sdd/2026-12-06-chantier-1-fondations/build-check.sh`. Expected: exit 0.
- [ ] **Step 6:** Commit `feat(ui): B·Revolut design tokens, single dark theme`.

### Task 2: Papicons as React components

**Files:**
- Create: `src/components/icons/papicons/*.svg`, the 24 icons from PapillonApp/Papicons `icons/` at commit HEAD of `master`, plus that repo's `LICENSE`
- Create: `scripts/gen-papicons.mjs`. It reads those SVGs, replaces `fill="black"` and `fill="#000"`-style fills with `currentColor`, and writes `src/components/icons/Papicon.tsx`.
- Create (generated, committed): `src/components/icons/Papicon.tsx`
- Test: `src/components/icons/Papicon.test.tsx`

Icons to vendor: grid, calendar, tasks, cutlery, clock, piggy-bank, home, card, sparkles, text-bubble, globe, bell, menu, user, gears, logout, crown, pie, newspaper, pen, cross, check, chevron-right, external-link.

**Interfaces:**
- Produces: `export type PapiconName = 'grid' | 'calendar' | …` (exactly the 24 names), and `export function Papicon(props: { name: PapiconName; size?: number; className?: string; title?: string }): JSX.Element`.
  - `size` defaults to 20.
  - Without `title`, it renders `aria-hidden="true"`. With `title`, it renders `role="img"` and `aria-label={title}`.
- Ruling to ledger: npm `@getpapillon/papicons` needs `react-native-svg`, so the SVGs are vendored instead. Cost if wrong: re-running the generator for upstream updates.

- [ ] **Step 1: Write the failing test.** It uses `react-dom/server` `renderToStaticMarkup`.
  - `<Papicon name="piggy-bank" />` contains `<svg`, `width="20"`, `fill="currentColor"` and `aria-hidden="true"`, and no `black`.
  - `title="Banque"` gives `role="img"` and `aria-label="Banque"`.
  - Every name in the exported `PAPICON_NAMES` renders without throwing.
- [ ] **Step 2:** Run `npx vitest run --project unit src/components/icons`. Expected: FAIL, the module is missing.
- [ ] **Step 3:** Download the SVGs with `gh api repos/PapillonApp/Papicons/contents/icons/<name>.svg`, write the generator, then run `node scripts/gen-papicons.mjs`.
- [ ] **Step 4:** Run the test again. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ui): vendor Papicons (MIT) as React components`.

### Task 3: Navigation model

**Files:**
- Create: `src/lib/nav.ts`
- Test: `src/lib/nav.test.ts`

**Interfaces:**
- Consumes: `PapiconName` (Task 2).
- Produces:
  - `type NavItem = { href: string; label: string; icon: PapiconName; external?: boolean }`
  - `NAV_GROUPS: { title: 'Scolarité' | 'Vie' | 'Social'; items: NavItem[] }[]`
  - `SECONDARY_NAV: NavItem[]`
  - `MOBILE_TABS: NavItem[]`
  - `ADMIN_NAV: NavItem[]`: the 17 current admin entries, same hrefs and labels
  - `isActive(pathname: string, href: string): boolean`
  - `adminItems(roleNames: string[]): NavItem[]`

- [ ] **Step 1: Write the failing tests.**
  - The group titles are `['Scolarité','Vie','Social']`, and their hrefs are exactly:
    - `['/dashboard','/edt','/devoirs','/cantine','/absences']`
    - `['/bank','/maison','/shop','/casino']`
    - `['/messages','/social']`
  - `SECONDARY_NAV` hrefs are `['/impots','/recrutement','/satisfaction','PRONOTE']`, and the last one has `external: true`.
  - `MOBILE_TABS` hrefs are `['/dashboard','/edt','/bank','/messages']`.
  - `isActive('/dashboard','/dashboard')` is true.
  - `isActive('/bank/x','/bank')` is true.
  - `isActive('/banking','/bank')` is false.
  - `isActive('/dashboard/x','/dashboard')` is true.
  - `adminItems(['admin'])` has length 17.
  - `adminItems(['AED'])` maps to `['/admin/absences']` (case-insensitive: `'aed'` too).
  - `adminItems(['eleve'])` is `[]`.
- [ ] **Step 2:** Run `npx vitest run --project unit src/lib/nav`. Expected: FAIL.
- [ ] **Step 3: Implement.** `isActive` matches `href` exactly, or a `href + '/'` prefix.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ui): navigation model (groups, mobile tabs, admin rules)`.

### Task 4: UI primitives and motion

**Files:**
- Create: `src/lib/format.ts`, `src/lib/motion.ts`, `src/hooks/useCountUp.ts`
- Create: `src/components/ui/Card.tsx`, `MoneyCard.tsx`, `Amount.tsx`, `PageHeader.tsx`, `Skeleton.tsx`, `EmptyState.tsx`
- Create: `src/app/template.tsx`. Its page-enter animation uses the `.lv-page` class.
- Modify: `src/styles/tokens.css`. Add the keyframes and the classes `.lv-page`, `.lv-rise` (stagger through `style={{'--i': n}}` × 40 ms), `.lv-press` (scale .97 on `:active`), `.lv-skeleton` (shimmer) and `.lv-amount` (`font-size: clamp(32px, 9vw, 56px)`, `overflow-wrap: anywhere`). All of them are neutralised under reduced motion.
- Test: `src/lib/format.test.ts`, `src/lib/motion.test.ts`

**Interfaces:**
- Produces:
  - `formatEuros(n: number, opts?: { sign?: boolean }): string`. It uses `fr-FR` grouping with U+202F, no decimals when the value is whole, and 2 decimals otherwise. Examples:
    - `formatEuros(28030)` gives `'28 030 €'`
    - `formatEuros(-4, {sign:true})` gives `'− 4 €'` (U+2212 then U+202F)
    - `formatEuros(50, {sign:true})` gives `'+ 50 €'`
    - `formatEuros(1234567890)` gives `'1 234 567 890 €'`
    - `formatEuros(12.5)` gives `'12,50 €'`
  - `tweenValue(from: number, to: number, t: number): number`. Ease-out cubic; t is clamped to [0,1], so 0 gives `from` and 1 gives `to`.
  - `prefersReducedMotion(): boolean`. It is SSR-safe and returns false when there is no window.
  - `useCountUp(value: number, durationMs = 600): number`. It returns `value` immediately when reduced motion is on or on first render, and tweens on later changes.
  - `<Card as?="section"|"div"|"a" href? className? index?>` sets `.lv-rise` with `--i: index`.
  - `<MoneyCard label amount chips?: string[] actions?: ReactNode>` is the gradient hero, using `Amount` for the number.
  - `<Amount value sign? className?>` animates through `useCountUp` and formats through `formatEuros`.
  - `<PageHeader title subtitle? actions?>`, `<Skeleton className>` and `<EmptyState icon text>`.

- [ ] **Step 1: Write the failing tests.**
  - The five `formatEuros` examples above (`'28 030 €'`-style exact strings; check what `Intl` gives in Node 26 and pin it in the test).
  - `tweenValue(0,100,0)` is 0, `(0,100,1)` is 100, `(0,100,2)` is 100, and `(0,100,0.5) > 50`.
  - `prefersReducedMotion()` is false without a window.
  - A `useCountUp` renderer test, using `react-dom/server`, returns the target value on first render.
- [ ] **Step 2:** Run `npx vitest run --project unit src/lib/format src/lib/motion`. Expected: FAIL.
- [ ] **Step 3:** Implement the functions and components.
- [ ] **Step 4:** Run again. Expected: PASS. Then run the build check: exit 0.
- [ ] **Step 5:** Commit `feat(ui): primitives (cards, money card, amounts) and motion`.

### Task 5: Shell — sidebar, main panel, mobile tab bar and « Plus » sheet

**Files:**
- Modify (rewrite): `src/components/Sidebar.tsx`, `src/components/AppShell.tsx`
- Create: `src/components/MobileTabBar.tsx`

**Interfaces:**
- Consumes: Task 3 exports, `Papicon`, and the tokens.
- Produces: the same default exports `Sidebar` and `AppShell`, so `layout.tsx` is unchanged apart from Task 1.

Layout, as in the mockup:
- Desktop:
  - The sidebar is 240 px wide, fixed, transparent on `--lv-bg`.
  - The logo sits beside the word « LunaVerse ».
  - The groups use 11px/600 muted titles.
  - Items are 14px, padded 10px 12px, with radius 12. The active item gets `#1f1f29`, white text and 600 weight.
  - The unread count shows as a dot or pill on Messages.
  - Below the groups come the secondary items, then the Admin group if `adminItems` is not empty.
  - At the bottom is the profile card: avatar, name, balance formatted with `formatEuros` from Task 4. Under it, the Paramètres and Déconnexion buttons, plus `NotificationCenter` next to the logo.
  - `main` is offset by 240 px, with 12 px gap and padding. The content sits in a `--lv-panel` box with radius `--lv-r-panel` and padding 36px 40px.
- Mobile (< md):
  - No sidebar and no top header bar.
  - The notification bell is a fixed 44 px button at the top-right of the page panel (see the ruling below).
  - The bottom `MobileTabBar` is 82 px including the safe area, `--lv-panel`, with a top border `--lv-line`. It holds the 4 `MOBILE_TABS` plus « Plus ».
  - « Plus » opens a bottom sheet listing every other nav item, the admin items, Profil, Paramètres and Déconnexion.
- Ruling to ledger: on mobile the bell moves into a fixed 44 px button at the top-right of the page panel, rendered by AppShell, instead of a header bar. That keeps pages simple. Cost if wrong: one more element to place per page later.

- [ ] **Step 1:** Implement both components. Keep the existing effects as they are (unread polling, body scroll lock while the sheet is open, PM realtime listener, heartbeat, access redirect).
- [ ] **Step 2:** Run `npx tsc --noEmit -p .` and the build check. Expected: 0 errors, exit 0.
- [ ] **Step 3:** Run `npm test`. Expected: all pass.
- [ ] **Step 4:** Commit `feat(ui): new shell (sidebar, panel, mobile tab bar)`.

### Task 6: Accueil (`/dashboard`) rebuilt on the socle

**Files:**
- Create: `src/lib/dashboard-data.ts`
- Modify (rewrite): `src/app/dashboard/page.tsx`
- Test: `src/lib/dashboard-data.test.ts`

**Interfaces:**
- Consumes: Tasks 3 and 4, plus these APIs:
  - `/api/bank/transactions` (`{items}`)
  - `/api/edt` (`{courses: {subject, teacher_name, room, day_of_week, start_time, end_time}[]}`, with `day_of_week` 0 = Sunday)
  - `/api/devoirs` (`{homeworks: {subject, title?, due_date, completed?}[]}`)
  - `/api/cantine/menu` (`{active, menus}`)
- Produces:
  - `greeting(now: Date): 'Bonjour' | 'Bonsoir'`: Bonsoir from 18:00 included.
  - `nextLesson(courses, now: Date): Course | null`: the first course today whose `end_time` is after `now`, or else the first course of the next day that has courses, within 7 days.
  - `upcomingHomework(list, now: Date, max = 2)`: not completed, `due_date` today or later, sorted by date.
  - `pickMenu(resp): { items: {label: string; kind: 'Entrée'|'Plat'|'Dessert'}[] } | null`: from `resp.active`, null when absent. Map the menu fields after reading `src/app/cantine/page.tsx`.
  - `homeworkSubtitle(count: number): string`, for example `'2 devoirs à venir'`, `'1 devoir à venir'` or `'Aucun devoir à venir'`.

Page layout, as in the mockup:
- `PageHeader` with « Bonsoir, {username} » and a subtitle « {weekday d month} · {homeworkSubtitle} ».
- Row 1: `MoneyCard`, spanning 2 columns and linking to `/bank`.
  - Its chips are « Daily disponible » when `canClaimDaily`, and the next salary when it is known from the profile.
  - The Daily claim button is the card's action. It keeps the existing claim logic and messages.
  - Beside it, the « Prochain cours » card links to `/edt`.
- Row 2: three cards, Devoirs, Menu du jour and Activité (the last 3 transactions, with positive amounts in `--lv-positive`). Each one has a skeleton while loading and an `EmptyState` when there is no data.
- The old social widgets (online users, leaderboard) are dropped from Accueil. Ruling to ledger: they are not in the validated mockup and stay reachable from Réseau. Cost if wrong: re-adding one card.

- [ ] **Step 1: Write the failing tests.**
  - `greeting` at 17:59 gives Bonjour, and at 18:00 gives Bonsoir.
  - `nextLesson` with no courses gives null.
  - On Saturday at 13:00, with a 14:00 Saturday course, it returns that course.
  - On Saturday at 16:00, with only a Monday course, it returns the Monday course.
  - `upcomingHomework` skips completed and past items and caps at 2.
  - `pickMenu({active:null,menus:[]})` gives null.
  - `homeworkSubtitle` for 0, 1 and 2.
- [ ] **Step 2:** Run `npx vitest run --project unit src/lib/dashboard-data`. Expected: FAIL.
- [ ] **Step 3:** Implement the helpers, then rewrite the page with them.
- [ ] **Step 4:** Run the tests: PASS. Then the build check: exit 0. Then `npm test`: all pass.
- [ ] **Step 5:** Commit `feat(ui): Accueil on the B·Revolut socle`.

### Task 7: Banque (`/bank`) restyled

**Files:**
- Modify: `src/app/bank/page.tsx`. Presentation only: every fetch, handler and state stays.

Layout, as in the mockup:
- `PageHeader` « Banque » with the subtitle « Ton argent, tes virements et ton historique ».
- Row 1: `MoneyCard` « Compte courant » spanning 2 columns. Its actions are « Envoyer de l'argent » (white button, text `#000044`) and « Récupérer le daily · {amount} » (translucent, hidden when not claimable).
- Beside it, two cards: « Argent sale » and « Prochain salaire », the second only when known.
- Below: the existing sections (transfer form, declarations, taxes, dirty-money sources) as `Card`s with `Papicon` icons.
- Historique: a list with a 40 px initial tile, label, date subtitle and a right-aligned `Amount` in positive or text colour.
- Every lucide icon in this file is replaced.

- [ ] **Step 1:** Restyle the page.
- [ ] **Step 2:** Run `grep -c "lucide-react" src/app/bank/page.tsx`. Expected: 0.
- [ ] **Step 3:** Run the build check (exit 0) and `npm test` (all pass).
- [ ] **Step 4:** Commit `feat(ui): Banque on the B·Revolut socle`.

### Task 8: Visual check and handoff

- [ ] **Step 1:** Start `npm run dev`. Screenshot `/dashboard`, `/bank`, `/edt`, `/maison`, `/casino` and `/admin/users` at 1360 px and 390 px, in the user's Chrome if the local login works. Otherwise use a Vercel preview of the branch, after asking the user before pushing it.
- [ ] **Step 2:** Fix any Review Focus #3 problem on the non-redesigned pages: unreadable text or invisible controls. Only the minimal token or class fix is in scope, no page redesign.
- [ ] **Step 3:** Run `npm test`, `npx tsc --noEmit -p .` and the build check. Expected: all green.
- [ ] **Step 4:** Show the user the screenshots. Push to `main` only after their explicit « oui ».
