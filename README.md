# ENT LunaVerse 🌙

ENT scolaire RP pour le serveur Discord **LunaVerse** — Pronote-like avec banque, casino, boutique, réseau social et bot Discord intégré.

---

## 🚀 Lancement

### Prérequis
- Node.js 18+
- Un projet [Supabase](https://supabase.com) configuré
- Une application Discord (OAuth2 + Bot)

### Installation

```bash
npm install
```

### Variables d'environnement

Crée un fichier `.env.local` à la racine :

```env
# Discord OAuth2
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
DISCORD_REDIRECT_URI=http://localhost:3000/api/auth/discord

# Discord Bot
DISCORD_BOT_TOKEN=

# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=          ← Dans Supabase > Settings > API

# Configuration
NEXT_PUBLIC_AUTHORIZED_ROLE_ID=     ← ID du rôle Discord requis pour accéder à l'ENT
CRON_SECRET=ton_secret_cron          ← Optionnel, protège l'API de salaire
```

### Lancer le site web

```bash
npm run dev
# → http://localhost:3000
```

### Lancer le bot Discord

> Dans un **second terminal** (le bot et le site sont des processus séparés).

```bash
npm run bot
```

**⚠️ Avant de lancer le bot**, activez les **Privileged Gateway Intents** dans le [portail Discord](https://discord.com/developers/applications) :
- `SERVER MEMBERS INTENT`
- `PRESENCE INTENT`

---

## 📁 Structure du projet

```
src/
├── app/
│   ├── page.tsx              ← Login page (/)
│   ├── dashboard/            ← Tableau de bord
│   ├── bank/                 ← Banque
│   ├── casino/               ← Casino
│   ├── shop/                 ← Boutique
│   ├── social/               ← Réseau social
│   ├── profile/              ← Profil utilisateur
│   ├── admin/                ← Admin (rôle admin requis)
│   └── api/
│       ├── auth/profile      ← Upsert profil (service role)
│       ├── auth/roles        ← Rôles utilisateur (service role)
│       ├── bank/transactions ← Banque API
│       ├── casino/           ← Casino API
│       ├── shop/             ← Boutique API
│       ├── social/           ← Posts API
│       ├── profile/stats     ← Stats profil
│       ├── admin/            ← Admin APIs
│       └── cron/salary       ← 💰 Cron salaire hebdo
├── components/
│   ├── Sidebar.tsx
│   ├── AppShell.tsx
│   └── LoadingScreen.tsx
├── context/
│   └── AuthContext.tsx
├── lib/
│   ├── supabase.ts           ← Client navigateur (createBrowserClient)
│   ├── supabase-server.ts    ← Client serveur (createServerClient)
│   ├── supabase-admin.ts     ← Client admin (service role, bypass RLS)
│   └── money.ts              ← Seul point d'entrée pour l'argent (site + bot)
├── bot/                      ← Bot Discord (npm run bot)
│   ├── index.ts              ← Démarrage, routage des interactions
│   ├── context.ts            ← Clients Supabase/Discord partagés, helpers
│   ├── commands/             ← Une commande slash par fichier
│   ├── interactions/         ← Boutons, modales, menus, autocomplétion
│   ├── events/               ← ready, membres, présence, messages
│   ├── realtime.ts           ← Écoute Supabase Realtime
│   └── schedulers.ts         ← Tâches périodiques
└── middleware.ts             ← Rafraîchit les cookies Supabase
supabase/
├── migrations/               ← Migrations à exécuter (dans l'ordre)
├── optional/                 ← Scripts facultatifs (ex. suppression LunaMatch)
└── legacy/                   ← Anciennes migrations, déjà appliquées
tests/db/                     ← Tests des fonctions SQL (Postgres en Docker)
```

---

## 🤖 Bot Discord — Commandes

| Commande | Description |
|---|---|
| `/solde` | Voir son solde |
| `/envoie @user montant` | Transférer de l'argent |
| `/daily` | Récompense quotidienne (50€) |
| `/historique` | 5 dernières transactions |
| `/inventaire`, `/utiliser article` | Objets achetés sur l'ENT |
| `/frigo`, `/four` | Équipements de la maison (dans un salon de maison) |
| `/profil`, `/leaderboard` | Profil et classement |
| `/couple`, `/hug`, `/kiss` | Social |
| `/addrole @user role` | **[Admin]** Assigner un rôle RP |

Casino, boutique, salaire et dons se font sur l'ENT.

### Rôles RP `/addrole`

Les rôles sont stockés dans la table `roles` de Supabase. Créez-les dans **Supabase > Table Editor > roles** :

| name | discord_role_id | salary_amount | pocket_money | color |
|---|---|---|---|---|
| `admin` | ID du rôle Discord admin | 0 | 0 | #ED4245 |
| `prof` | ID du rôle Discord prof | 500 | 0 | #5865F2 |
| `eleve` | ID du rôle Discord élève | 0 | 100 | #57F287 |
| `cpe` | ID du rôle Discord CPE | 400 | 0 | #FEE75C |

---

## 🧪 Tests

```bash
npm test          # tests unitaires (Vitest)
npm run test:db   # fonctions d'argent sur un Postgres jetable (Docker requis)
```

Tout mouvement d'argent passe par `src/lib/money.ts`, qui appelle les fonctions SQL `money_*`
(vérification du solde + écriture + historique en une seule transaction). Un test empêche
toute écriture directe de `balance` ailleurs.

---

## 🚢 Mise en production

Toujours dans cet ordre :

1. **Migration SQL** : exécuter chaque nouveau fichier de `supabase/migrations/` dans
   Supabase > SQL Editor. Les migrations sont idempotentes (relançables sans risque).
2. **Site** : pousser sur `main` → déploiement Vercel automatique. Vérifier qu'il passe `Ready`.
3. **Bot** : redémarrer le serveur Pterodactyl (`index.js` lance `npm run bot`). Au démarrage,
   le bot réenregistre ses commandes slash (les commandes retirées disparaissent).

Démarrage à blanc du bot (charge tous les modules sans se connecter) :

```bash
BOT_DRY_RUN=1 npm run bot   # affiche "commands: <n>"
```

---

## 💰 Système de salaire

- **Automatique** : le bot distribue chaque **lundi à minuit** (vérif toutes les minutes)
- **Manuel** : commande `/salaire` sur Discord
- **API** : `POST /api/cron/salary` avec header `x-cron-secret: CRON_SECRET`

---

## 🔒 Supabase RLS — Politiques recommandées

Exécuter dans **Supabase > SQL Editor** :

```sql
-- Profils accessibles si authentifié
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_own_profile"  ON profiles FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "update_own_profile" ON profiles FOR UPDATE USING (auth.uid() = id);

-- Casino et boutique : lecture si authentifié
ALTER TABLE casino_games ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_games" ON casino_games FOR SELECT USING (auth.role() = 'authenticated');

ALTER TABLE shop_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_items" ON shop_items FOR SELECT USING (auth.role() = 'authenticated');
```

> Les routes API utilisent `SUPABASE_SERVICE_ROLE_KEY` pour bypasser le RLS côté serveur.

---

## 🌐 Déploiement (Vercel)

1. `vercel --prod`
2. Ajouter les variables d'environnement dans Vercel
3. Configurer un **Cron Job Vercel** dans `vercel.json` :

```json
{
  "crons": [
    {
      "path": "/api/cron/salary",
      "schedule": "0 0 * * 1"
    }
  ]
}
```

4. Le bot Discord tourne séparément (VPS, Railway, Fly.io...)
