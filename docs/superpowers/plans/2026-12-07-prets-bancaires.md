# Prêts bancaires — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adults of the RP server can borrow from the bank, repay weekly with interest at salary time, and fall into debt (casino blocked, salary garnished) when they don't pay; staff manage loans from /admin/loans.

**Architecture:** Every money movement of a loan happens inside new atomic Postgres functions (`loan_open`, `loan_collect`, `loan_repay_all`, `loan_forgive`) in one migration, tested in Vitest against an in-process Postgres (PGlite). TypeScript wrappers live next to the existing money RPC wrappers; API routes, the salary cron hook, the casino block and two UIs sit on top.

**Tech Stack:** Next.js 14 App Router, Supabase (Postgres, service-role RPC), Vitest, PGlite (new dev dependency), Tailwind + `src/components/ui` primitives.

**Spec:** `docs/superpowers/specs/2026-12-07-prets-bancaires-design.md`

## Global Constraints

- Balances change only through Postgres money functions; `src/lib/no-direct-balance-writes.test.ts` stays green.
- Eligible = at least one role with `salary_amount > 0` (pocket money doesn't count) and no active loan.
- Defaults (`server_settings` key `loan_settings`): `weekly_rate 0.03`, `max_salary_weeks 4`, `min_weeks 2`, `max_weeks 8`, `late_penalty 0.10`, `garnish_after 2`.
- Cost: `total = round(principal × (1 + rate × weeks), 2)`; installment = `round(total / weeks, 2)`; the last installment = `total − installment × (weeks − 1)`.
- At most one collection per loan per salary period; one active loan per user.
- New money kinds: `loan` (credit on opening), `loan_repayment` (debit).
- Notifications: table `notifications`, `type: 'money'`, `link: '/bank'`.
- UI copy in French, existing B · Revolut primitives (`Card`, `Badge`, `Modal`, `Notice`, `Field`, `PageHeader`), `formatEuros` from `@/lib/format`.
- The user runs the SQL migration in Supabase **before** the deploy that uses it.

## Review Focus

1. Salary cron run twice in the same week → the loan is collected once (Task 2 test `collects at most once per period`).
2. Two loan requests at the same time → only one loan opens (Task 1 test `refuses a second active loan`).
3. A student calling `POST /api/bank/loan` directly → 403, no loan (Task 4 test `refuses a player without salary`).
4. Garnishment with a zero or negative balance → nothing taken, balance never pushed below its value (Task 2 test `garnish takes nothing from an empty balance`).
5. Cent rounding over an odd split (1000 € / 3 weeks) → the borrower pays exactly `total_due`, no cent lost or added (Task 2 test `pays exactly total_due over the schedule`).

---

### Task 1: Loans table, kinds, open / repay / forgive (SQL + PGlite harness)

**Files:**
- Create: `supabase/migrations/20261207120000_loans.sql`
- Create: `src/test/pg.ts` (PGlite harness)
- Test: `src/lib/loans-sql.test.ts`
- Modify: `package.json` (devDependency `@electric-sql/pglite`)

**Interfaces:**
- Produces (SQL, all `SECURITY DEFINER`, granted to `service_role` only, like `money_functions.sql`):
  - table `loans(id uuid pk default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, principal numeric, weekly_rate numeric, weeks int, total_due numeric, installment numeric, weeks_processed int default 0, paid_total numeric default 0, arrears numeric default 0, missed_count int default 0, status text default 'active' check in ('active','repaid','forgiven'), last_collected_at timestamptz, created_at timestamptz default now(), closed_at timestamptz)`; unique partial index `loans_one_active_per_user on loans(user_id) where status = 'active'`; RLS enabled, no policies (read through the service role only).
  - `_money_validate` redefined with kinds + `'loan','loan_repayment'`.
  - `loan_open(p_user uuid, p_principal numeric, p_weeks int, p_rate numeric, p_max numeric, p_min_weeks int, p_max_weeks int) returns loans` — raises `INVALID_AMOUNT`, `INVALID_WEEKS`, `LOAN_LIMIT` (principal > p_max), `LOAN_ACTIVE`; inserts the loan and `PERFORM money_credit(p_user, principal, 'loan', 'Prêt bancaire', 'main', jsonb_build_object('loan_id', id))` in the same transaction.
  - `loan_repay_all(p_user uuid) returns loans` — remaining = `total_due − processed_sum + arrears` where `processed_sum` = sum of the scheduled installments already processed; `money_debit(..., 'loan_repayment', 'Remboursement anticipé du prêt')`; status `repaid`, `closed_at = now()`. Raises `NO_LOAN`, `INSUFFICIENT_FUNDS`.
  - `loan_forgive(p_loan uuid) returns loans` — status `forgiven`, `closed_at`, no money. Raises `NO_LOAN` if not active.
- Produces (TS): `src/test/pg.ts` → `export async function freshDb(): Promise<PGlite>`: creates roles `anon, authenticated, service_role`, stub tables `profiles(id uuid pk, balance numeric, dirty_balance numeric, last_salary timestamptz, last_daily timestamptz)` and `transactions(id serial, from_user_id uuid, to_user_id uuid, amount numeric, type text, description text, wallet text, meta jsonb, balance_after numeric, created_at timestamptz default now())`, then runs `20261206120000_money_functions.sql` and `20261207120000_loans.sql`. Adjust the stubs to whatever columns those two files reference.

- [ ] **Step 1:** `npm i -D @electric-sql/pglite@0.6.1`
- [ ] **Step 2: Write the failing tests** in `src/lib/loans-sql.test.ts` (each test: `freshDb()`, insert a profile with a balance):
  - `opens a loan and credits it`: balance 100, `loan_open(u, 1000, 4, 0.03, 4000, 2, 8)` → balance 1100, loan `total_due 1120`, `installment 280`, a `transactions` row `type 'loan'`, amount 1000.
  - `refuses a second active loan`: second `loan_open` → error message `LOAN_ACTIVE`, balance unchanged.
  - `refuses above the limit and outside the weeks`: principal 4000.01 with p_max 4000 → `LOAN_LIMIT`; weeks 1 and 9 → `INVALID_WEEKS`; principal −5 → `INVALID_AMOUNT`.
  - `repays everything early`: balance 500, open 1000 (→ 1500), `loan_repay_all` → balance 380; status `repaid`; a `transactions` row `loan_repayment` 1120.
  - `repay refuses without funds`: balance 0 after opening 1000 → `INSUFFICIENT_FUNDS` (1000 < 1120), loan still active.
  - `forgive closes without money`: status `forgiven`, balance unchanged; forgiving again → `NO_LOAN`.
- [ ] **Step 3:** Run `npx vitest run src/lib/loans-sql.test.ts` — Expected: FAIL (migration file missing).
- [ ] **Step 4:** Write `src/test/pg.ts` and the migration (header comment in the same style as `money_functions.sql`: run once in the Supabase SQL editor before deploying, idempotent: `CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE`, `CREATE UNIQUE INDEX IF NOT EXISTS`). The unique index turns a concurrent second open into `LOAN_ACTIVE` (catch `unique_violation` and re-raise).
- [ ] **Step 5:** Run the test file — Expected: 6 passed. Run `npm test` — Expected: all green.
- [ ] **Step 6: Commit** `feat(loans): loans table and atomic open/repay/forgive functions (tested on PGlite)`

### Task 2: Weekly collection `loan_collect` (SQL)

**Files:**
- Modify: `supabase/migrations/20261207120000_loans.sql`
- Test: `src/lib/loans-sql.test.ts`

**Interfaces:**
- Consumes: Task 1 table and harness.
- Produces: `loan_collect(p_user uuid, p_period_start timestamptz, p_penalty numeric, p_garnish_after int) returns jsonb` → `{"outcome": 'none'|'skipped'|'paid'|'missed'|'garnished', "taken": numeric, "arrears": numeric, "status": text}`.

Algorithm (the tests don't determine the order of the money):
```
loan := active loan of p_user FOR UPDATE; none → {'none'}
if loan.last_collected_at >= p_period_start → {'skipped'}
due_now := 0 if weeks_processed >= weeks
           else (installment, or total_due − installment×(weeks−1) for the last one)
due := due_now + arrears;  bal := greatest(balance, 0)
if bal >= due:            take := due; outcome 'paid'
elif missed_count < p_garnish_after: take := 0; outcome 'missed'
else:                     take := bal; outcome 'garnished'
take goes to arrears first, then to due_now
unpaid_now := unpaid part of due_now; unpaid_old := unpaid part of old arrears
arrears := unpaid_old + round(unpaid_now × (1 + p_penalty), 2)
missed_count := 0 if arrears = 0 else missed_count + 1
weeks_processed += 1 (if it was < weeks); paid_total += take; last_collected_at := now()
take > 0 → money_debit(p_user, take, 'loan_repayment', 'Échéance du prêt', 'main', {loan_id})
weeks_processed >= weeks and arrears = 0 → status 'repaid', closed_at now()
```
Ruling to ledger: the penalty applies only to the newly unpaid part of this week's installment, never again to old arrears (the spec's « +10 % sur ce reste » read without compounding).

- [ ] **Step 1: Write the failing tests:**
  - `collects an installment`: balance after opening 1100 → outcome `paid`, taken 280, balance 820.
  - `collects at most once per period`: two calls with the same `p_period_start` → second `skipped`, balance debited once.
  - `misses without funds and adds the penalty`: balance 0 after opening (start at −1000 then open) → `missed`, taken 0, arrears 308, missed_count 1.
  - `garnishes after two misses`: two misses (arrears 616), then balance 400 → `garnished`, taken 400, arrears = (616 − 400 → 216 old unpaid) + 280×1.10 = 524.
  - `garnish takes nothing from an empty balance`: balance −50 → taken 0, balance still −50.
  - `pays exactly total_due over the schedule`: 1000 € / 3 weeks at 0.03 (total 1090, installments 363.33, 363.33, 363.34) with enough balance, three periods → paid_total 1090, status `repaid`.
  - `clears the debt when arrears are paid`: miss once, then enough balance → `paid`, arrears 0, missed_count 0.
- [ ] **Step 2:** Run — Expected: FAIL (`loan_collect` does not exist).
- [ ] **Step 3:** Implement `loan_collect` per the algorithm; add it to the grant loop.
- [ ] **Step 4:** Run the file — Expected: 13 passed; `npm test` green.
- [ ] **Step 5: Commit** `feat(loans): weekly collection with late penalty and garnishment`

### Task 3: TypeScript wrappers, settings and quote

**Files:**
- Modify: `src/lib/money.ts` (kinds, error codes, RPC wrappers)
- Create: `src/lib/loans.ts`
- Test: `src/lib/loans.test.ts`

**Interfaces:**
- Produces in `money.ts`: `MoneyKind` += `'loan' | 'loan_repayment'`; `MoneyErrorCode` += `'LOAN_ACTIVE' | 'LOAN_LIMIT' | 'INVALID_WEEKS' | 'NO_LOAN'` with messages « Tu as déjà un prêt en cours. » (409), « Montant au-dessus de ton plafond. » (400), « Durée invalide. » (400), « Aucun prêt en cours. » (404);
  `openLoan(userId, principal, weeks, s: LoanSettings, max: number): Promise<Loan>`, `collectLoan(userId, periodStart: Date, s: LoanSettings): Promise<CollectResult>`, `repayLoan(userId): Promise<Loan>`, `forgiveLoan(loanId): Promise<Loan>` (all through the existing `call()`).
- Produces in `loans.ts`: `type LoanSettings = { weekly_rate; max_salary_weeks; min_weeks; max_weeks; late_penalty; garnish_after }`, `DEFAULT_LOAN_SETTINGS`, `type Loan` (table columns), `type CollectResult`, `quoteLoan(principal: number, weeks: number, rate: number): { total: number; installment: number; lastInstallment: number }`, `weeklySalary(roles: { salary_amount?: number | null }[]): number`, `loanLimit(weeklySalary: number, s: LoanSettings): number`, `getLoanSettings(admin): Promise<LoanSettings>` (stored value merged over defaults), `validateLoanSettings(input: unknown): LoanSettings` (throws `MoneyError('INVALID_AMOUNT')` outside: rate 0–0.5, max_salary_weeks 1–20, min_weeks 1–52 ≤ max_weeks ≤ 52, late_penalty 0–1, garnish_after 1–10), `inDebt(loan: Loan | null): boolean` (= active and arrears > 0).

- [ ] **Step 1: Write the failing tests:** `quoteLoan(1000,4,0.03)` → `{1120, 280, 280}`; `quoteLoan(1000,3,0.03)` → `{1090, 363.33, 363.34}`; `weeklySalary([{salary_amount:300},{salary_amount:null},{salary_amount:0}])` → 300 (pocket money is not passed in); `loanLimit(300, DEFAULT_LOAN_SETTINGS)` → 1200; `validateLoanSettings` rejects `weekly_rate: 2` and `min_weeks > max_weeks`; `openLoan` calls RPC `loan_open` with `{p_user, p_principal, p_weeks, p_rate, p_max, p_min_weeks, p_max_weeks}` (fakeClient as in `money.test.ts`) and maps an RPC error `LOAN_ACTIVE` to `MoneyError` code `LOAN_ACTIVE`.
- [ ] **Step 2:** Run `npx vitest run src/lib/loans.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Implement. `quoteLoan` must give the same numbers as the SQL (Task 1/2 tests use the same examples).
- [ ] **Step 4:** Run — Expected: PASS; `npx tsc --noEmit -p .` clean; `npm test` green.
- [ ] **Step 5: Commit** `feat(loans): TypeScript wrappers, settings and quote`

### Task 4: Player API + casino block

**Files:**
- Create: `src/app/api/bank/loan/route.ts` (GET, POST), `src/app/api/bank/loan/repay/route.ts` (POST)
- Modify: `src/app/api/casino/play/route.ts`
- Test: `src/app/api/bank/loan/route.test.ts`, `src/app/api/casino/play/route.test.ts` (create)

**Interfaces:**
- Consumes: Task 3.
- Produces: `GET /api/bank/loan` → `{ eligible: boolean, weeklySalary, limit, settings, loan: Loan | null }`; `POST /api/bank/loan {amount, weeks}` → `{ loan, balance }`, 403 `{error:'Les prêts sont réservés aux adultes du serveur.'}` when `weeklySalary === 0`; `POST /api/bank/loan/repay` → `{ loan }`. Errors through `moneyErrorResponse`. Auth like the other bank routes (`createSupabaseServer().auth.getUser()`, 401 if none); salary read from `user_roles → roles(salary_amount)` with the admin client. On success, insert notification « Prêt accordé » / « Prêt remboursé ».
- Casino: before the bet debit, load the active loan; if `inDebt` → 403 `{error:'Tu es endetté : règle ton retard de prêt avant de rejouer.'}`.

- [ ] **Step 1: Write the failing tests** (mock `@/lib/supabase-server`, `@/lib/supabase-admin`, `@/lib/money` like `src/app/api/admin/users/route.test.ts`): `refuses a player without salary` (roles with only pocket money → 403, `openLoan` not called); `opens within the limit` (salary 300, amount 1000, weeks 4 → `openLoan` called with max 1200); `rejects hostile amounts` (`-5`, `'abc'`, `1e12` → 400 via `parseAmount`); casino `blocks a player in debt` (active loan arrears 10 → 403, `debit` not called).
- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — Expected: PASS; `npm test` green.
- [ ] **Step 5: Commit** `feat(loans): player loan API and casino block while in debt`

### Task 5: Collection at salary time

**Files:**
- Modify: `src/app/api/cron/salary/route.ts`
- Test: `src/app/api/cron/salary/route.test.ts` (create)

**Interfaces:**
- Consumes: `collectLoan`, `getLoanSettings`.
- Produces: right after a successful `paySalary(profile.id, total, sixDaysAgo)`, `collectLoan(profile.id, sixDaysAgo, settings)` (settings read once per run). Notification by outcome: `paid` « Échéance de prêt prélevée » (amount), `missed` « Échéance de prêt impayée » (arrears, « Tu es endetté »), `garnished` « Saisie sur salaire » (taken, remaining arrears); status `repaid` → « Prêt soldé ». A collection error is logged and recorded in the result row (`loan: 'error'`) but never stops the other salaries. Each result row gains `loan?: outcome`.

- [ ] **Step 1: Write the failing tests:** `collects the loan after paying the salary` (paySalary resolves → collectLoan called with the same period start); `does not collect when the salary was already paid` (ALREADY_CLAIMED → collectLoan not called); `a collection error does not stop the run` (collectLoan rejects for user 1 → user 2 still paid).
- [ ] **Step 2:** Run — Expected: FAIL. **Step 3:** Implement. **Step 4:** Run — Expected: PASS; `npm test` green.
- [ ] **Step 5: Commit** `feat(loans): collect installments right after the weekly salary`

### Task 6: Admin API

**Files:**
- Create: `src/app/api/admin/loans/route.ts` (GET list + settings, PATCH settings), `src/app/api/admin/loans/forgive/route.ts` (POST `{loanId}`)
- Test: `src/app/api/admin/loans/route.test.ts`

**Interfaces:**
- Consumes: `requireAdmin`/`adminGuard` from `@/lib/auth-server` (as other admin routes), `validateLoanSettings`, `forgiveLoan`.
- Produces: `GET` → `{ loans: (Loan & { profile: { username, avatar_url } })[], settings }` ordered: in debt first, then active, then closed by `closed_at desc` (max 200); `PATCH {settings}` → upsert `server_settings` key `loan_settings`, returns `{settings}`; forgive → `{loan}` + notification « Dette effacée par le staff ».

- [ ] **Step 1: Write the failing tests:** non-admin → 403; PATCH with `weekly_rate: 2` → 400 and nothing written; forgive calls `forgiveLoan(loanId)`.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement. **Step 4:** PASS; `npm test` green.
- [ ] **Step 5: Commit** `feat(loans): admin API to list loans, edit settings and forgive debts`

### Task 7: « Prêt » card in Banque

**Files:**
- Modify: `src/app/bank/page.tsx` (add a section; extract it to `src/components/bank/LoanCard.tsx` to keep the page from growing)

**Interfaces:**
- Consumes: Task 4 endpoints, `quoteLoan` for the live preview.
- Produces (UI): not eligible → the card is hidden. No loan → « Emprunter » opens a `Modal`: amount (`Field`, max = limit), weeks (select min–max), live preview « Total à rembourser · Échéance / semaine · Coût du crédit », confirm. Active loan → remaining due, installments left, next installment; `Badge` « Endetté » (negative) with arrears when `inDebt`; `Notice` warning explaining casino blocked and garnishment after `garnish_after` misses; « Tout rembourser » button (confirm in `Modal`, shows the amount).

- [ ] **Step 1:** Implement; `npx tsc --noEmit -p .` and the build check (`.superpowers/sdd/2026-12-06-chantier-1-fondations/build-check.sh` → 0).
- [ ] **Step 2:** Check on the branch preview at desktop and phone width (states « pas de prêt » and « prêt en cours »; the « Endetté » state is checked by its props in code, a real one needs a missed week); the user validates the visual step.
- [ ] **Step 3: Commit** `feat(loans): loan card in Banque`

### Task 8: Admin « Prêts » page

**Files:**
- Create: `src/app/admin/loans/page.tsx`
- Modify: `src/lib/nav.ts` (`{ href: '/admin/loans', label: 'Prêts', icon: 'pie' }` after Finances), `src/lib/nav.test.ts` (admin item count 17 → 18)

**Interfaces:**
- Consumes: Task 6 endpoints.
- Produces (UI): `PageHeader` « Prêts »; chips À surveiller (endettés) / En cours / Clôturés; each row avatar, name, borrowed, remaining, arrears `Badge`, status; « Effacer la dette » (confirm `Modal`); a `<details className="lv-collapse">` « Réglages » with the six settings and save.

- [ ] **Step 1:** Update the nav test (expect 18), run it — Expected: FAIL; add the nav item — PASS.
- [ ] **Step 2:** Implement the page; tsc + build check → 0; `npm test` green.
- [ ] **Step 3:** Check on the preview; user validates.
- [ ] **Step 4: Commit** `feat(loans): admin loans page`

### After the tasks

- Tell the user to run `supabase/migrations/20261207120000_loans.sql` in the Supabase SQL editor **before** pushing to main; push to main only on their « oui ».
- Add a line to `docs/changelog` only if the user asks.
