# Inscriptions et identifiants Pronote — plan d'exécution

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** remettre l'inscription dans l'ENT et remettre les identifiants Pronote par un bouton privé dans le salon de réponses.

**Architecture:** les identifiants sont chiffrés par le site dans une table réservée au service role ; le bot les déchiffre au clic. Tout ce qui touche aux rôles et au pseudo Discord passe par un seul module partagé.

**Tech Stack:** Next.js 14, Supabase, discord.js 14, `node:crypto`, vitest.

**Spec:** docs/superpowers/specs/2026-12-14-inscriptions-identifiants-design.md

## Global Constraints

- Aucun mot de passe dans un message public, un `custom_id`, un log ou une réponse d'API.
- `pronote_login_mode` : `discord` (défaut) ou `password`. Expiration : 7 jours.
- Changer classe ou clubs ne touche qu'aux rôles de l'ancienne et de la nouvelle fiche.
- Aucun commit ni push sans accord de l'utilisateur.

## Review Focus

- Double clic sur « Ajouté sur Pronote » ou renvoi → une seule ligne d'identifiants, la dernière (tâche 1).
- Ligne d'identifiants recopiée sur une autre inscription → indéchiffrable (tâche 1).
- Élève parti du serveur Discord → enregistrement conservé, avertissement clair (tâche 2).
- Clubs enregistrés sous forme de texte ou d'objet `{ name }` → les deux acceptés (tâche 3).
- Fiche déjà refusée → ne peut pas recevoir d'identifiants (tâche 3).

## Tâches

- [x] **1. Stockage chiffré** — `supabase/migrations/20261214150000_pronote_credentials_delivery.sql`, `src/lib/pronote-credentials.ts` (+ test), `tests/db/pronote-credentials.test.ts`.
  `sealPassword(plain, inscriptionId, secret)`, `openPassword(sealed, inscriptionId, secret)`, `saveCredentials(db, inscriptionId, login, password)`, `deleteCredentials(db, inscriptionId)`, `readCredentials(db, inscriptionId, discordId)` → `{ status: 'ok', login, password } | { status: 'forbidden' | 'missing' }`, `purgeExpiredCredentials(db)`.
- [x] **2. Fiche Discord** — `src/lib/inscription-discord.ts` (+ test) : `studentNickname`, `nextRoles(current, previous, wanted)`, `syncStudentOnDiscord(db, before, after)` → `string | null` (avertissement), `accountCreatedMessage(inscription, withButton)`.
- [x] **3. API** — `settings`, `route` (POST ajouter, PUT modifier, PATCH accepter/refuser), `notify` (+ tests).
- [x] **4. Bot** — `src/bot/interactions/credentials.ts` (+ test), retrait de l'ancien parcours, message d'acceptation selon le mode, purge quotidienne.
- [x] **5. Page Admin → Inscriptions** — réglage, « Ajouter un élève », « Modifier », fenêtre d'identifiants, renvoi.
- [x] **6. Vérification** — tests, types, lint, build, démarrage à blanc du bot, parcours dans le navigateur avec données fictives.
