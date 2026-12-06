# LunaVerse ENT — Refonte et base solide

_Date : 2026-12-06 · Statut : validé (carte blanche donnée par le propriétaire du projet)_

## Intention

LunaVerse est un serveur Discord de jeu de rôle scolaire. L'ENT (site Next.js) est l'outil des joueurs : vie scolaire (EDT, devoirs, cantine, absences), vie RP (économie, maison, boutique, casino) et social (messages, réseau). Un bot Discord complète le site.

Le propriétaire veut **« refaire une base solide »** : un ENT qui marche (Pronote/EDT/devoirs cassés aujourd'hui), sûr (failles et triche possible sur l'argent), maintenable, puis un design **pro, bien fini, avec de belles animations**. Une première refonte visuelle a été rejetée (« ça ne m'avait pas plu ») ; elle est conservée dans `git stash` (`ancienne-refonte-design (abandonnée)`) et n'est pas réutilisée.

## Objectifs

- Les sections cœur fonctionnent de façon fiable : EDT, devoirs, menu, absences, économie, maison, messages, réseau social, boutique, casino.
- Une seule logique d'argent, atomique, impossible à contourner (site et bot).
- Un design unique et soigné, direction **« B · Revolut »** (voir plus bas), appliqué à toutes les pages.
- Le bot fait ce que les joueurs utilisent vraiment : `/daily`, social, maison, synchro rôles/statuts, notifications.
- Maison v3 et Casino v2 tels que décrits ci-dessous.

## Non-objectifs

- App mobile native (l'essai Expo dans `mobile/` est abandonné et retiré du dépôt).
- LunaMatch / dating (supprimé).
- Plusieurs thèmes visuels (spatial, néon, clair) : un seul thème sombre pour la v1 ; un mode clair pourra revenir plus tard sur les mêmes tokens.
- Changer d'hébergement : site sur Vercel, bot sur Pterodactyl (`index.js` → `npm run bot`), base Supabase.

## Anti-objectifs (ce qui serait un échec même si « ça marche »)

- Un sombre générique type SaaS (c'est ce qui a été rejeté).
- Des animations lentes ou décoratives qui gênent l'usage.
- Un jeu de casino dont l'affichage ne correspond pas au vrai tirage.
- Deux codes différents qui modifient l'argent (site vs bot).
- Discord qui ne reflète pas l'état de l'ENT (salons de maison orphelins, accès non retirés).

## Contraintes

- Stack existante : Next.js 14.2 (App Router), Tailwind 3, Supabase (Postgres + Auth Discord), discord.js 14, Pawnote pour Pronote.
- **Base de production non accessible à l'assistant** (le projet Supabase de l'ENT n'est pas dans le connecteur). Toute modification de schéma est livrée en fichier SQL dans `supabase/migrations/`, idempotent, à exécuter par le propriétaire dans l'éditeur SQL Supabase. Le code doit rester compatible tant que la migration n'est pas passée, ou le livrable doit le dire clairement.
- Les crons (`/api/cron/salary`, `/taxes`, `/pronote`) sont appelés de l'extérieur avec `CRON_SECRET` (rien dans `vercel.json`).
- Langue de l'interface : français.

## Approches considérées

| Approche | Résumé | Compromis |
|---|---|---|
| **A. Chantiers successifs sur la base actuelle (retenue)** | Six chantiers livrés et testés un par un, en production au fil de l'eau. | Les joueurs gardent un ENT qui marche à chaque étape ; il faut cohabiter quelques semaines avec l'ancien design sur certaines pages. |
| B. Réécriture complète dans un nouveau projet | Repartir de zéro et basculer d'un coup. | Long tunnel sans rien livrer, gros risque de régressions sur Pronote/économie, double maintenance. |
| C. Design d'abord, fondations ensuite | Refaire toutes les pages puis réparer dessous. | On repeint du code qu'on va réécrire (argent, maison, casino) ; les bugs restent pendant des semaines. |

A est retenue : on répare et sécurise d'abord, on habille ensuite, et chaque chantier est utilisable seul.

## Ordre des chantiers

1. **Fondations** (détaillé ci-dessous)
2. **Pronote / EDT / devoirs** : réparer la liaison admin et l'affichage
3. **Refonte visuelle B · Revolut** : socle (tokens, composants, animations, navigation) puis toutes les pages
4. **Maison v3**
5. **Casino v2**
6. **Finitions** : profil, impôts, messages, réseau social dans le nouveau design

Chaque chantier a son propre plan d'implémentation et se termine par un déploiement vérifié.

Déjà fait avant ce document : correctif de sécurité (Next 14.2.35, garde admin côté serveur sur les 7 routes qui n'en avaient pas, suppression du `?userId=` de `/api/auth/roles`), commit `fbcc65e`, en production.

---

## Chantier 1 — Fondations

### 1.1 Nettoyage du dépôt

- Supprimer de la racine les fichiers de debug/test/scripts ponctuels : `build.log`, `check-columns.txt`, `cols.txt`, `debug-*.txt`, `eslint.json`, `fix*.py`, `split*.py`, `stub_admin.py`, `generate_*.py`, `scratch.ts`, `scratch/`, `test*.js`, `query_db.js`, `tsconfig.tsbuildinfo`, et les scripts de debug de `scripts/` (`debug-*`, `test-*`, `check-columns.ts`).
- Ranger les `supabase_migration_*.sql` de la racine dans `supabase/legacy/` (historique, déjà appliqués) ; les nouvelles migrations vont dans `supabase/migrations/AAAAMMJJHHMMSS_nom.sql`.
- Retirer `mobile/` et `pocketbase/` (expérimentations abandonnées), et les dépendances inutilisées (`pocketbase`, `pm2`, `@supabase/auth-helpers-nextjs` (plus importé nulle part) ; `react-icons` est encore utilisé par la page profil et reste jusqu'au chantier 6).
- Supprimer LunaMatch : `src/app/dating`, ses routes API, ses entrées de navigation et de bot. Les tables restent en base (pas de suppression de données) ; une migration optionnelle `drop` est fournie à part.

### 1.2 Module d'argent unique

Problème : ~20 routes API et le bot lisent le solde puis l'écrivent en deux étapes (doubles dépenses possibles), chacun à sa façon, et l'historique est incomplet.

Solution : des **fonctions Postgres** qui font vérification + mouvement + écriture dans l'historique **dans une seule transaction**, avec verrou de ligne (`SELECT … FOR UPDATE`) :

- `money_credit(user_id, amount, kind, description, meta jsonb)` → nouveau solde
- `money_debit(user_id, amount, kind, description, meta jsonb, allow_negative boolean default false)` → nouveau solde ; erreur `INSUFFICIENT_FUNDS` si le solde ne suffit pas et `allow_negative` est faux
- `money_transfer(from_id, to_id, amount, kind, description, meta jsonb)` → verrouille les deux profils dans un ordre stable (pas d'interblocage)
- Le cas « argent sale » (`dirty_balance`, casino/déclarations) passe par un paramètre `wallet` (`'main' | 'dirty'`) plutôt que des fonctions séparées.
- Montants strictement positifs, arrondis au centime ; `kind` limité à une liste connue (`daily`, `salary`, `transfer`, `shop`, `casino`, `house`, `rent`, `tax`, `canteen`, `admin`, `declaration`).
- Les fonctions sont `SECURITY DEFINER`, exécutables uniquement par `service_role` (révoquées pour `anon`/`authenticated`).
- Chaque mouvement est écrit dans `transactions` (table existante, colonnes ajoutées si besoin : `wallet`, `meta`, `balance_after`).

Côté TypeScript : `src/lib/money.ts` expose `credit`, `debit`, `transfer` (appel `rpc` avec le client admin) et traduit les erreurs en messages français. **Toutes** les routes API et le bot passent par ce module ; plus aucun `update({ balance: … })` ailleurs (vérifié par une recherche dans le plan et par un test).

`/daily` et le salaire utilisent aussi une garde atomique sur `last_daily` / `last_salary` (mise à jour conditionnelle dans la même fonction) pour qu'on ne puisse pas le toucher deux fois en parallèle.

### 1.3 Bot restructuré

- `src/lib/discord-bot.ts` (3000 lignes) devient `src/bot/` :
  - `index.ts` (client, chargement des commandes, événements)
  - `commands/<nom>.ts` (un fichier par commande : définition + exécution)
  - `events/` (synchro membres/rôles, `guildMemberUpdate`, Realtime Supabase)
  - `lib/` (profils, notifications, utilitaires Discord)
- `package.json` : `"bot": "tsx src/bot/index.ts"` ; `index.js` (Pterodactyl) inchangé.
- **Commandes gardées** : `/daily`, social (`/hug`, `/kiss`, `/couple`, `/profil`, `/leaderboard`), maison (`/frigo`, `/four`, `/inventaire`, `/utiliser`), `/solde`, commandes admin existantes.
- **Commandes retirées** : `/slots`, `/dice`, `/flip`, `/boutique`, `/buy`, `/trade`, `/give`, `/salaire` (doublons du site). Les réponses aux joueurs qui les tapent ne sont plus possibles une fois désenregistrées ; le bot désenregistre proprement les commandes retirées au démarrage.
- Le code maison v1 du bot (colonnes `status`, `discord_channel_id`, `whitelist`, `blacklist` supprimées par la migration v24) est retiré ; la gestion Discord des maisons est réécrite au chantier 4. Entre-temps, `/frigo` et `/four` continuent de fonctionner via `house_rooms`.

### 1.4 Tests

- Ajout de **Vitest**.
- Tests unitaires des règles pures (calculs, validations des montants, parsing).
- Tests d'intégration du module d'argent contre une base Postgres locale (Supabase CLI ou conteneur Postgres) : crédit, débit refusé si solde insuffisant, débit autorisé en négatif, transfert, **100 débits concurrents ne font jamais passer le solde sous zéro**.
- Script `npm test` ; le build Next reste la vérification de non-régression des pages.

### 1.5 Livrables et vérification

- Une migration SQL `supabase/migrations/…_money_functions.sql` à exécuter par le propriétaire.
- Le code du site et du bot bascule sur `money.ts`. Tant que la migration n'est pas passée, le déploiement ne doit pas partir : le plan prévoit l'ordre « migration → déploiement site → redémarrage bot ».
- Vérifications : `npm test`, `next build`, recherche « plus aucune écriture directe de `balance` », déploiement Vercel `READY`, et un essai réel (daily, virement, achat boutique) après déploiement.

---

## Chantiers suivants — décisions déjà prises

### 2. Pronote / EDT / devoirs

Symptômes : la liaison Pronote depuis l'admin ne fonctionne plus ; l'EDT et les devoirs n'affichent rien (conséquence probable). Diagnostic méthodique à partir des logs Vercel et de `src/lib/pronote-sync.ts` avant toute correction. Laissé au plan : la cause exacte.

### 3. Refonte visuelle — direction « B · Revolut »

- Fond très sombre uni, cartes légèrement plus claires, **un seul accent vif** (dégradé violet → rose) réservé à l'argent, à l'action principale de chaque page et aux gains.
- Gros chiffres en gras ; les montants s'animent quand ils changent.
- Animations rapides et nettes : transitions de page, apparition en cascade des cartes, squelettes de chargement, retour au clic. Respect de `prefers-reduced-motion`.
- Navigation : barre latérale groupée **Scolarité** (Accueil, EDT, Devoirs, Cantine, Absences) / **Vie** (Banque, Maison, Boutique, Casino) / **Social** (Messages, Réseau) ; sections secondaires (Profil, Impôts, Recrutement, Satisfaction) et Admin en bas. Sur mobile : barre d'onglets en bas.
- Un seul thème (sombre) en v1, construit sur des tokens CSS pour permettre un mode clair plus tard.
- Maquette de référence : `.superpowers/brainstorm/…/direction-v3.html` (option B).

### 4. Maison v3

- Achat **ou location**, réservé aux adultes (parents responsables, professeurs… : rôles configurables), pas aux élèves.
- **Catalogue de logements** géré par les admins : type (studio, appartement, maison…), m², nombre max de pièces, prix d'achat, loyer hebdomadaire.
- À l'acquisition, le bot crée une **catégorie Discord** au nom du logement avec un salon **écrit** et un salon **vocal**. Seul le propriétaire (et les admins du serveur) y a accès.
- Le propriétaire gère tout depuis l'ENT : renommer, **ajouter/retirer des pièces (payant)** dans la limite du logement, acheter des équipements (frigo, four… qui débloquent `/frigo`, `/four`), inviter/retirer des membres (accès immédiat à toute la catégorie).
- Vente : remboursement partiel (70 % par défaut, réglable) ; le bot supprime la catégorie et ses salons.
- **Loyer hebdomadaire le mardi** (salaire le lundi). Si le solde ne suffit pas, le loyer est quand même prélevé (solde négatif). Le locataire a **7 jours** (réglable) pour revenir à zéro, avec rappels en MP au début et à J-2. Sinon **expulsion** : accès retiré pour lui et ses invités, catégorie supprimée, contenu du frigo perdu, logement libéré.
- Le bot **réconcilie** Discord avec l'ENT au démarrage et périodiquement (rattrape ce qui s'est passé pendant qu'il était hors ligne).

### 5. Casino v2

- Jeux : **Blackjack interactif** (tirer / rester / doubler, vrai sabot), **Roulette européenne** (vraie roue animée ; couleur, parité, douzaine, numéro), **Machine à sous** (vrais rouleaux, table de gains affichée), **Crash**, **Mines**. Pile ou face et dé supprimés.
- Le résultat affiché est **le vrai tirage** ; plus de « victoire décidée à l'avance ». Avantage de la maison fixe d'environ 3 à 5 %, documenté par jeu.
- Tirages faits côté serveur avec un générateur cryptographique ; les jeux en plusieurs étapes (blackjack, crash, mines) gardent leur état côté serveur pour empêcher la triche.
- Tous les mouvements d'argent via le module du chantier 1.

### 6. Finitions

Profil, impôts, messages, réseau social, recrutement, satisfaction et admin repassés dans le nouveau design ; nettoyage des derniers avertissements de build (`themeColor` → `viewport`, `metadataBase`).

## Laissé au constructeur

- Noms exacts des fichiers, structure interne des composants, choix d'une bibliothèque d'animation (Framer Motion ou CSS pur) au chantier 3.
- Valeurs exactes des avantages maison par jeu et des tables de gains (dans la fourchette 3–5 %).

## Décisions prises par l'assistant (carte blanche) — à relire

- Tests d'intégration du module d'argent sur un **Postgres en conteneur Docker** (Docker est disponible sur la machine de dev), pas sur la base de production.
- La migration des fonctions d'argent est **purement additive** (fonctions + colonnes nullable) : l'ancien bot continue de fonctionner tant qu'il n'est pas redémarré. Ordre de mise en prod : migration SQL → déploiement du site → redémarrage du bot.
- Les anciennes tables de LunaMatch ne sont pas supprimées automatiquement ; la migration de suppression est fournie à part.
- Le remboursement à la vente d'un logement (70 %) et le délai de dette (7 jours) sont des valeurs par défaut réglables par les admins.
- `react-icons` gardé jusqu'au chantier 6 (utilisé par le profil).
