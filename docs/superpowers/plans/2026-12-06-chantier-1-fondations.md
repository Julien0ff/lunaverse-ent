# Chantier 1 — Fondations : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** Nettoyer le dépôt, centraliser tous les mouvements d'argent dans des fonctions Postgres atomiques utilisées par le site et le bot, et découper le bot en modules, avec des tests.

**Architecture :** Les règles d'argent vivent dans une migration SQL (`money_*`, `SECURITY DEFINER`, verrou de ligne, écriture dans `transactions`). `src/lib/money.ts` est le seul point d'entrée TypeScript, utilisé par les routes API et par le bot. Le bot passe de `src/lib/discord-bot.ts` (3000 lignes) à `src/bot/` (un fichier par commande / événement).

**Tech Stack :** Next.js 14.2, Supabase (Postgres 17, supabase-js 2), discord.js 14, tsx, Vitest, Docker (`postgres:17`) pour les tests d'intégration.

**Spec :** `docs/superpowers/specs/2026-12-06-lunaverse-refonte-design.md` (sections « Chantier 1 » 1.1 → 1.5).

## Global Constraints

- Ne jamais toucher la base de production depuis l'outillage : la migration est un fichier `supabase/migrations/20261206120000_money_functions.sql`, idempotent (`CREATE OR REPLACE`, `ADD COLUMN IF NOT EXISTS`), **purement additif**, exécuté par le propriétaire.
- Ordre de mise en prod : migration SQL → déploiement du site → redémarrage du bot.
- Plus aucune écriture directe de `balance` / `dirty_balance` hors des fonctions `money_*` (sauf la création de profil dans `src/app/api/auth/discord/route.ts`, qui fixe le solde initial à `100`).
- `kind` autorisés : `daily`, `salary`, `transfer`, `shop`, `casino`, `house`, `rent`, `tax`, `canteen`, `admin`, `declaration`.
- Montants : strictement positifs, arrondis au centime (`round(x, 2)`), max `1 000 000 000`.
- Messages d'erreur visibles par les joueurs en français.
- Commandes bot gardées : `daily`, `solde`, `envoie`, `historique`, `profil`, `leaderboard`, `couple`, `hug`, `kiss`, `frigo`, `four`, `inventaire`, `utiliser`, `addrole`. Retirées : `slots`, `dice`, `flip`, `boutique`, `buy`, `trade`, `give`, `salaire`.
- Commits terminés par les deux lignes d'attribution de la session (`Co-Authored-By: …`, `Claude-Session: …`).

## Review Focus

1. **Double clic / requêtes parallèles** sur daily, achat, virement : un seul débit/crédit doit passer, le solde ne descend jamais sous 0 sans `allow_negative`. → test de concurrence (Task 3).
2. **Montants hostiles** (`-50`, `0`, `"abc"`, `NaN`, `1e12`, `0.005`) envoyés à une route : refus propre en 400 avec message français, aucune écriture. → tests `money.ts` (Task 4).
3. **Virement à soi-même ou à un profil inexistant** : refusé, aucun débit. → tests SQL (Task 3).
4. **Virements `PENDING:` encore en attente au moment de la bascule** : ils doivent être crédités une seule fois, ni perdus ni doublés. → test SQL de `money_settle_pending_transfers` (Task 3).
5. **Ancien bot encore en ligne après la migration** : il doit continuer à fonctionner (migration additive) ; nouveau bot qui démarre : il désenregistre les commandes retirées. → test du registre de commandes (Task 7).

---

### Task 1 : Nettoyage du dépôt et retrait de l'app mobile

**Files :**
- Delete : `build.log`, `check-columns.txt`, `cols.txt`, `debug-output.txt`, `debug-rls.txt`, `eslint.json`, `fix.py`, `fix_annonces.py`, `fix_types.py`, `split.py`, `split_all.py`, `stub_admin.py`, `generate_finances.py`, `generate_primes.py`, `scratch.ts`, `scratch/`, `test-db.js`, `test_discord.js`, `test-house-members.js`, `test-profile.js`, `test_put.js`, `test-satisfaction.js`, `test-update.js`, `query_db.js`, `tsconfig.tsbuildinfo`, `scripts/debug-*.ts`, `scripts/test-*.ts`, `scripts/check-columns.ts`, `mobile/`, `pocketbase/`, `POCKETBASE_OAUTH_SETUP.md`
- Move : `supabase_schema.sql` et `supabase_migration_*.sql` (racine) → `supabase/legacy/` (`git mv`)
- Modify : `package.json` (retirer `pocketbase`, `pm2`, `@supabase/auth-helpers-nextjs` et le script `pocketbase:setup`), `.gitignore` (ajouter `tsconfig.tsbuildinfo`, `*.log`), `tsconfig.json` (retirer `mobile` / `pocketbase` des `include`/`exclude` s'ils y figurent)

- [ ] **Step 1 :** Vérifier qu'aucun fichier de `src/` n'importe ce qui va disparaître.
  Run : `grep -rnE "pocketbase|auth-helpers-nextjs|from 'pm2'|scratch|mobile/" src`
  Expected : aucune ligne.
- [ ] **Step 2 :** Supprimer et déplacer les fichiers listés, modifier `package.json`, puis `npm install`.
- [ ] **Step 3 :** Build.
  Run : `NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co NEXT_PUBLIC_SUPABASE_ANON_KEY=x npx next build`
  Expected : `✓ Compiled successfully` et aucune ligne `Export encountered errors`.
- [ ] **Step 4 :** Commit `chore: clean repository (debug files, mobile app, pocketbase, legacy SQL)`.

### Task 2 : Retrait de LunaMatch

**Files :**
- Delete : `src/app/dating/`, `src/app/api/dating/`
- Modify : `src/components/AppShell.tsx` et `src/components/Sidebar.tsx` (entrées de navigation dating), `src/app/api/auth/profile/route.ts`, `src/app/api/maison/buy/route.ts`, `src/app/api/maison/members/[id]/route.ts`, `src/app/api/admin/interviews/[id]/route.ts` (retirer uniquement les références à dating ; lire chaque occurrence avant de la supprimer), `src/lib/discord-bot.ts` (listener Realtime `dating_swipes`, l. ~900)
- Create : `supabase/optional/20261206130000_drop_dating.sql` (`DROP TABLE IF EXISTS` des tables `dating_*` et colonnes dating de `profiles`, **non exécuté automatiquement**, en-tête de commentaire expliquant qu'il est optionnel)

- [ ] **Step 1 :** Run `grep -rni "dating\|lunamatch" src` et noter chaque occurrence.
- [ ] **Step 2 :** Supprimer les dossiers et chaque référence ; écrire le fichier SQL optionnel.
- [ ] **Step 3 :** Run `grep -rni "dating\|lunamatch" src` → Expected : aucune ligne. Puis le build de la Task 1, Step 3 → Expected : succès.
- [ ] **Step 4 :** Commit `feat: remove LunaMatch (dating)`.

### Task 3 : Fonctions d'argent en SQL, testées sur Postgres en Docker

**Files :**
- Create : `supabase/migrations/20261206120000_money_functions.sql`
- Create : `tests/db/harness.ts` (démarre/arrête un conteneur `postgres:17` sur un port libre, applique `tests/db/base-schema.sql` puis la migration, expose `sql` via `pg`)
- Create : `tests/db/base-schema.sql` (sous-ensemble minimal de la prod : rôles `anon`, `authenticated`, `service_role` ; tables `profiles(id uuid pk, discord_id, username, balance numeric default 0, dirty_balance numeric default 0, last_daily timestamptz, last_salary timestamptz)` et `transactions(id uuid pk default gen_random_uuid(), from_user_id uuid, to_user_id uuid, amount numeric not null, type varchar not null, description text, created_at timestamptz default now())`)
- Create : `tests/db/money.test.ts`
- Create : `vitest.config.ts` (deux projets : `unit` pour `src/**/*.test.ts`, `db` pour `tests/db/**/*.test.ts` avec `testTimeout: 60000`)
- Modify : `package.json` (devDeps `vitest`, `pg`, `@types/pg` ; scripts `"test": "vitest run --project unit"`, `"test:db": "vitest run --project db"`)

**Interfaces — Produces (SQL, toutes `SECURITY DEFINER`, `SET search_path = public`, `EXECUTE` révoqué à `PUBLIC`, `anon`, `authenticated`, accordé à `service_role`) :**
- `money_credit(p_user uuid, p_amount numeric, p_kind text, p_description text, p_wallet text default 'main', p_meta jsonb default '{}') returns numeric` — nouveau solde du portefeuille
- `money_debit(p_user uuid, p_amount numeric, p_kind text, p_description text, p_wallet text default 'main', p_meta jsonb default '{}', p_allow_negative boolean default false) returns numeric`
- `money_transfer(p_from uuid, p_to uuid, p_amount numeric, p_description text, p_meta jsonb default '{}') returns numeric` — nouveau solde de l'émetteur ; `kind = 'transfer'`, portefeuille `main`
- `money_claim_daily(p_user uuid, p_amount numeric, p_cooldown interval default '24 hours') returns numeric` — crédit + `last_daily = now()` seulement si `last_daily` est nul ou plus vieux que le délai
- `money_pay_salary(p_user uuid, p_amount numeric, p_period_start timestamptz) returns numeric` — crédit + `last_salary = now()` seulement si `last_salary` est nul ou `< p_period_start`
- `money_settle_pending_transfers() returns integer` — crédite au destinataire chaque transaction `type='transfer'` dont la description commence par `PENDING: `, retire le préfixe, renvoie le nombre réglé ; idempotent
- Colonnes ajoutées à `transactions` : `wallet text`, `meta jsonb`, `balance_after numeric` (toutes nullable)
- Erreurs levées avec `RAISE EXCEPTION '<CODE>'` et ces codes exacts : `INVALID_AMOUNT`, `INVALID_KIND`, `INVALID_WALLET`, `INSUFFICIENT_FUNDS`, `PROFILE_NOT_FOUND`, `SELF_TRANSFER`, `ALREADY_CLAIMED`
- Chaque mouvement insère une ligne `transactions` : crédit → `to_user_id = p_user` ; débit → `from_user_id = p_user` ; transfert → les deux ; `amount` positif ; `balance_after` = solde après pour l'utilisateur principal.

- [ ] **Step 1 : Écrire les tests (ils échouent tant que la migration n'existe pas)** dans `tests/db/money.test.ts`, un profil neuf par test :
  - `credit adds to balance and logs a transaction` : crédit 50 sur solde 100 → renvoie `150`, une ligne `transactions` `{to_user_id: user, amount: 50, type: 'daily', wallet: 'main', balance_after: 150}`
  - `debit refuses insufficient funds` : solde 10, débit 20 → erreur contenant `INSUFFICIENT_FUNDS`, solde toujours 10, aucune ligne
  - `debit may go negative when allowed` : solde 10, débit 30 `allow_negative` → `-20`
  - `rejects invalid amounts` : `0`, `-5`, `1000000001` → `INVALID_AMOUNT` ; `0.005` est arrondi à `0.01` → crédit renvoie `100.01`
  - `rejects unknown kind and wallet` → `INVALID_KIND`, `INVALID_WALLET`
  - `transfer moves money atomically` : A=100, B=0, transfert 40 → A 60, B 40, une ligne `{from_user_id: A, to_user_id: B, type:'transfer'}`
  - `transfer to self is refused` → `SELF_TRANSFER` ; `transfer to unknown profile` → `PROFILE_NOT_FOUND`, A inchangé
  - `dirty wallet is independent` : crédit 30 `wallet 'dirty'` → `dirty_balance` 30, `balance` inchangé
  - `concurrent debits never overdraw` : solde 100, 100 débits de 5 lancés en parallèle sur 10 connexions → exactement 20 réussis, solde final `0`, 20 lignes
  - `daily can be claimed once` : 10 appels parallèles à `money_claim_daily(user, 25)` → 1 succès, 9 `ALREADY_CLAIMED`, solde +25
  - `salary is paid once per period` : deux appels avec le même `p_period_start` → le second lève `ALREADY_CLAIMED`
  - `settles pending transfers exactly once` : une ligne `PENDING: Virement de X` de 15 vers B → premier appel renvoie `1`, B +15, description sans préfixe ; second appel renvoie `0`, B inchangé
  - `functions are not executable by authenticated` : `SET ROLE authenticated; SELECT money_credit(...)` → erreur `permission denied`
- [ ] **Step 2 :** Run `npm run test:db` → Expected : FAIL (fonctions inexistantes).
- [ ] **Step 3 :** Écrire la migration. Verrouiller avec `SELECT … FROM profiles WHERE id = … FOR UPDATE` ; dans `money_transfer`, verrouiller les deux lignes par ordre croissant d'`id` pour éviter les interblocages. `money_claim_daily` / `money_pay_salary` font la mise à jour conditionnelle (`UPDATE … WHERE id = p_user AND (last_daily IS NULL OR last_daily < now() - p_cooldown) RETURNING …`) et lèvent `ALREADY_CLAIMED` si aucune ligne n'est touchée.
- [ ] **Step 4 :** Run `npm run test:db` → Expected : tous PASS. Relancer la migration une seconde fois sur la même base dans un test `migration is idempotent` → Expected : PASS.
- [ ] **Step 5 :** Commit `feat(db): atomic money functions with Postgres integration tests`.

### Task 4 : `src/lib/money.ts`

**Files :**
- Create : `src/lib/money.ts`, `src/lib/money.test.ts`

**Interfaces :**
- Consumes : les fonctions SQL de la Task 3 ; `createSupabaseAdmin()` de `src/lib/supabase-admin.ts`.
- Produces :
  - `type MoneyKind = 'daily' | 'salary' | 'transfer' | 'shop' | 'casino' | 'house' | 'rent' | 'tax' | 'canteen' | 'admin' | 'declaration'`
  - `type Wallet = 'main' | 'dirty'`
  - `class MoneyError extends Error { code: MoneyErrorCode; status: number; userMessage: string }` avec `MoneyErrorCode` = les 7 codes de la Task 3
  - `parseAmount(input: unknown): number` — accepte nombre ou chaîne numérique, renvoie un montant arrondi au centime, lève `MoneyError('INVALID_AMOUNT')` sinon
  - `credit(userId: string, amount: number, kind: MoneyKind, description: string, opts?: { wallet?: Wallet; meta?: Record<string, unknown> }): Promise<number>`
  - `debit(userId: string, amount: number, kind: MoneyKind, description: string, opts?: { wallet?: Wallet; meta?: Record<string, unknown>; allowNegative?: boolean }): Promise<number>`
  - `transfer(fromId: string, toId: string, amount: number, description: string, meta?: Record<string, unknown>): Promise<number>`
  - `claimDaily(userId: string, amount: number): Promise<number>`
  - `paySalary(userId: string, amount: number, periodStart: Date): Promise<number>`
  - `moneyErrorResponse(err: unknown): NextResponse | null` — `NextResponse.json({ error: userMessage }, { status })` pour une `MoneyError`, `null` sinon
  - Messages exacts : `INVALID_AMOUNT` → « Montant invalide. » (400) ; `INSUFFICIENT_FUNDS` → « Solde insuffisant. » (400) ; `PROFILE_NOT_FOUND` → « Destinataire introuvable. » (404) ; `SELF_TRANSFER` → « Tu ne peux pas t'envoyer de l'argent à toi-même. » (400) ; `ALREADY_CLAIMED` → « Déjà récupéré, reviens plus tard. » (409) ; `INVALID_KIND` / `INVALID_WALLET` → « Opération invalide. » (500)

- [ ] **Step 1 : Tests** (client Supabase simulé par injection : `money.ts` exporte aussi `setMoneyClient(client)` pour les tests) :
  - `parseAmount accepts numbers and numeric strings` : `parseAmount('12.345') === 12.35`, `parseAmount(5) === 5`
  - `parseAmount rejects hostile input` : `-50`, `0`, `'abc'`, `NaN`, `Infinity`, `1e12`, `null`, `{}` → `MoneyError` code `INVALID_AMOUNT`
  - `debit calls money_debit with snake_case params` : vérifie `rpc('money_debit', { p_user, p_amount, p_kind, p_description, p_wallet: 'main', p_meta: {}, p_allow_negative: false })`
  - `maps Postgres error text to MoneyError` : rpc renvoie `{ error: { message: 'INSUFFICIENT_FUNDS' } }` → `MoneyError` code `INSUFFICIENT_FUNDS`, status 400, message « Solde insuffisant. »
  - `moneyErrorResponse returns null for other errors`
- [ ] **Step 2 :** Run `npm test` → Expected : FAIL.
- [ ] **Step 3 :** Implémenter.
- [ ] **Step 4 :** Run `npm test` → Expected : PASS.
- [ ] **Step 5 :** Commit `feat: money module (typed wrapper over SQL money functions)`.

### Task 5 : Bascule des routes API sur `money.ts`

**Files (Modify), opération à utiliser :**
| Fichier | Remplacement |
|---|---|
| `src/app/api/bank/transactions/route.ts` | virement → `transfer` (immédiat, plus de `PENDING:`) ; daily → `claimDaily` ; salaire manuel → `paySalary` |
| `src/app/api/cron/salary/route.ts` | `paySalary(profileId, total, mondayOfThisWeek)` ; `ALREADY_CLAIMED` = ignoré |
| `src/app/api/cron/taxes/route.ts`, `src/app/api/taxes/route.ts`, `src/app/api/admin/taxes/route.ts` | `debit(…, 'tax', …, { allowNegative: true })` (comportement actuel : la taxe est prélevée même sans fonds — vérifier en lisant chaque route ; si une route refuse aujourd'hui, garder `allowNegative: false`) |
| `src/app/api/admin/give-money/route.ts` | `credit` ou `debit` selon le signe, `kind 'admin'` |
| `src/app/api/admin/declarations/route.ts`, `src/app/api/bank/declare/route.ts` | `debit(…, 'declaration', …, { wallet: 'dirty' })` puis `credit(… 'declaration', …)` |
| `src/app/api/shop/purchase/route.ts` | `debit(…, 'shop', …)` **avant** l'ajout à l'inventaire |
| `src/app/api/cantine/subscribe/route.ts` | `debit(…, 'canteen', …)` |
| `src/app/api/maison/buy/route.ts`, `maison/rooms/route.ts`, `maison/items/route.ts`, `houses/route.ts`, `houses/furnishings/route.ts` | `debit(…, 'house', …)` avant la création |
| `src/app/api/maison/sell/route.ts` | `credit(…, 'house', …)` |
| `src/app/api/casino/play/route.ts` | mise → `debit(…, 'casino', …)` avant le tirage ; gain → `credit(…, 'casino', …, { wallet: 'dirty' })` ; perte de série → `debit(…, { wallet: 'dirty', allowNegative: false })` plafonné au `dirty_balance` courant ; les colonnes `casino_streak` / `streak_accumulated_winnings` restent mises à jour par `update` (pas de l'argent). La mécanique des jeux ne change pas ici (chantier 5). |

- Create : `src/lib/no-direct-balance-writes.test.ts`

- [ ] **Step 1 : Test garde-fou** `no route writes balance directly` : lit tous les fichiers `src/**/*.ts(x)` hors `src/lib/money.ts` et `src/app/api/auth/discord/route.ts`, et échoue si une ligne correspond à `/(balance|dirty_balance)\s*:\s*[^,}]*[-+]/` ou `/update\(\{[^}]*\bbalance\b/`. Le message d'échec liste fichier:ligne.
- [ ] **Step 2 :** Run `npm test` → Expected : FAIL avec la liste des ~20 emplacements.
- [ ] **Step 3 :** Basculer les routes une par une selon le tableau. Chaque route : `parseAmount` sur toute entrée utilisateur, `try { … } catch (e) { return moneyErrorResponse(e) ?? <réponse 500 existante> }`. Ne plus relire le solde pour décider : c'est la fonction SQL qui refuse.
- [ ] **Step 4 :** Run `npm test` → Expected : PASS. Puis le build (Task 1, Step 3) → Expected : succès.
- [ ] **Step 5 :** Commit `refactor: route every money movement through the money module`.

### Task 6 : Bot découpé en modules (sans changer son comportement)

**Files :**
- Create : `src/bot/index.ts` (client, connexion, chargement des commandes et événements), `src/bot/supabase.ts` (client service role), `src/bot/lib/profiles.ts` (`getProfile`, `isAdmin`), `src/bot/lib/dm.ts` (`sendDM`), `src/bot/lib/colors.ts`, `src/bot/commands/<nom>.ts` pour chaque commande gardée, `src/bot/interactions/<préfixe>.ts` pour chaque famille de `customId` (`rp_enroll`, `rp_accept`, `rp_change_class`, `rp_refuse`, `rp_rec`, `rp_class_sel`, `friend`, `couple`, `house_manage`, `house_request`, `pronote_upload`), `src/bot/events/<nom>.ts` (`ready`, `guildMemberAdd`, `guildMemberUpdate` (fusion des deux listeners actuels), `presenceUpdate`, `userUpdate`, `messageCreate`), `src/bot/realtime.ts` (canal `ent-global-sync`), `src/bot/schedulers.ts` (boucles périodiques actuelles du `ready`)
- Modify : `package.json` (`"bot": "tsx src/bot/index.ts"`)
- Delete : `src/lib/discord-bot.ts`

**Interfaces — Produces :**
- `interface BotCommand { data: SlashCommandBuilder | SlashCommandSubcommandsOnlyBuilder; execute(i: ChatInputCommandInteraction): Promise<void> }`
- `interface BotInteraction { prefix: string; handle(i: ButtonInteraction | ModalSubmitInteraction | StringSelectMenuInteraction): Promise<void> }`
- `src/bot/commands/index.ts` exporte `commands: BotCommand[]`

- [ ] **Step 1 :** Déplacer le code tel quel, morceau par morceau, dans la structure ci-dessus (copier-coller + imports ; aucune réécriture de logique dans cette tâche). Toutes les commandes actuelles sont encore présentes à ce stade.
- [ ] **Step 2 :** Run `npx tsc --noEmit -p .` → Expected : aucune erreur dans `src/bot/`.
- [ ] **Step 3 :** Démarrage à blanc : `src/bot/index.ts` ne se connecte pas si `BOT_DRY_RUN=1` et affiche `commands: <n>` puis quitte. Run `BOT_DRY_RUN=1 NEXT_PUBLIC_SUPABASE_URL=https://example.supabase.co SUPABASE_SERVICE_ROLE_KEY=x npm run bot` → Expected : `commands: 22` (nombre actuel de commandes de premier niveau) et code de sortie 0.
- [ ] **Step 4 :** Commit `refactor(bot): split discord-bot.ts into src/bot modules`.

### Task 7 : Bot allégé et branché sur `money.ts`

**Files :**
- Delete : `src/bot/commands/{slots,dice,flip,boutique,buy,trade,give,salaire}.ts`
- Modify : `src/bot/commands/{daily,envoie}.ts` (→ `claimDaily`, `transfer`), `src/bot/commands/utiliser.ts` (garder `/utiliser`, retirer la branche `/buy`), `src/bot/lib/profiles.ts` (supprimer `updateBalance`), `src/bot/realtime.ts` (retirer le listener `houses` v1, l. ~965-1050 de l'ancien fichier, qui lit des colonnes supprimées), `src/bot/interactions/house_manage.ts` et `house_request.ts` (supprimer : remplacés au chantier 4), `src/bot/schedulers.ts` (remplacer le traitement des virements `PENDING:` par un appel à `money_settle_pending_transfers` toutes les minutes, pour solder ceux créés par l'ancien site), `src/bot/index.ts` (au `ready`, `rest.put(Routes.applicationCommands)` avec la seule liste `commands`, ce qui désenregistre les commandes retirées)
- Modify : `src/lib/money.ts` — rendre l'injection du client utilisable par le bot (le bot appelle `setMoneyClient(botSupabase)` au démarrage)
- Create : `src/bot/commands/index.test.ts`

- [ ] **Step 1 : Test** `registers exactly the kept commands` : les noms de `commands` triés valent `['addrole','couple','daily','envoie','four','frigo','historique','hug','inventaire','kiss','leaderboard','profil','solde','utiliser']`.
- [ ] **Step 2 :** Run `npm test` → Expected : FAIL (22 commandes).
- [ ] **Step 3 :** Appliquer les modifications listées.
- [ ] **Step 4 :** Run `npm test` → Expected : PASS (y compris le garde-fou de la Task 5, qui couvre maintenant `src/bot`). Run `npx tsc --noEmit -p .` → Expected : aucune erreur. Run le démarrage à blanc → Expected : `commands: 14`.
- [ ] **Step 5 :** Commit `feat(bot): keep only used commands, money through money module`.

### Task 8 : Mise en production

- [ ] **Step 1 :** Ajouter à `README.md` une section « Mise en production » : ordre migration → site → bot, commande de démarrage du bot, `npm test` / `npm run test:db`.
- [ ] **Step 2 :** Run `npm test && npm run test:db` et le build → Expected : tout PASS.
- [ ] **Step 3 :** Commit `docs: release procedure`, **sans pousser**.
- [ ] **Step 4 :** Demander au propriétaire d'exécuter `supabase/migrations/20261206120000_money_functions.sql` dans l'éditeur SQL Supabase (lui fournir le chemin et le contenu) et d'attendre sa confirmation.
- [ ] **Step 5 :** `git push`, puis vérifier le déploiement Vercel du commit poussé → Expected : `READY`.
- [ ] **Step 6 :** Demander au propriétaire de redémarrer le bot sur Pterodactyl ; vérifier ensemble dans Discord que les 8 commandes retirées ont disparu, puis faire un `/daily`, un `/envoie` et un achat boutique sur le site, et contrôler soldes et historique.
