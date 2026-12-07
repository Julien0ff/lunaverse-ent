# Prêts bancaires — conception

Date : 2026-12-07 · Validé dans la conversation (« Oui + les prêts sont pas pour les élèves »).

## Intention

Ajouter l'**endettement** à la vie RP : un adulte du serveur (prof, staff, direction…) peut emprunter à la banque, rembourse chaque semaine avec intérêts, et s'il ne paie pas il devient **endetté**, avec des conséquences visibles.

## Objectifs

- Un joueur éligible demande un prêt depuis **Banque**, voit le coût exact avant d'accepter, reçoit l'argent tout de suite (accord automatique dans les limites).
- Remboursement **automatique chaque semaine**, au moment du salaire.
- Les échéances ratées créent un **retard pénalisé** et le statut **« Endetté »**, avec sanctions.
- Le staff voit et gère les prêts depuis une page admin **Prêts**.

## Non-objectifs

- Pas de prêts pour les **élèves**.
- Pas de prêts entre joueurs, pas de taux variable, pas de renégociation, pas de plusieurs prêts simultanés.
- Pas d'intégration bot Discord (hors notifications ENT existantes).

## Anti-objectifs

- Aucun chemin qui écrit un solde hors des fonctions argent atomiques (`src/lib/money.ts` / fonctions Postgres) — le test `no-direct-balance-writes` doit rester vert.
- Un prélèvement ne doit **jamais** être exécuté deux fois pour la même semaine.
- Ouvrir un prêt ne doit jamais créditer sans enregistrer le prêt (ni l'inverse).

## Règles (décidées)

**Éligibilité** — au moins un rôle avec `salary_amount > 0` (l'argent de poche `pocket_money` des élèves ne compte pas), aucun prêt en cours.
*Mon choix :* c'est la distinction élève/adulte que le code utilise déjà pour le salaire. Si un rôle d'élève avait un `salary_amount > 0`, ses membres seraient éligibles : à vérifier dans Admin → Rôles & Salaires.

**Paramètres** (`server_settings`, clé `loan_settings`, modifiables par le staff ; valeurs par défaut) :

| Paramètre | Défaut |
|---|---|
| Taux hebdomadaire | 3 % |
| Plafond | 4 × salaire hebdomadaire (somme des `salary_amount`) |
| Durée | 2 à 8 semaines |
| Pénalité de retard | 10 % de l'échéance ratée |
| Saisie sur salaire après | 2 échéances ratées |

**Coût** — intérêts simples : `total = montant × (1 + taux × semaines)`, arrondi au centime ; échéance = `total / semaines`, la dernière absorbe l'écart d'arrondi. Exemple : 1 000 € sur 4 semaines à 3 % → 1 120 €, 280 €/semaine.

**Prélèvement hebdomadaire** — exécuté juste après le versement du salaire du joueur (`/api/cron/salary`), une fois par semaine au plus. Montant dû = échéance de la semaine + retard.
- Solde suffisant → tout est prélevé.
- Solde insuffisant, **moins de 2 échéances ratées** → rien n'est prélevé ; l'échéance passe en retard avec +10 % ; compteur d'échéances ratées +1.
- Solde insuffisant, **2 ratées ou plus (saisie)** → tout le solde disponible est prélevé (jusqu'au montant dû) ; le reste passe en retard (+10 % sur ce reste).
- Le retard réglé en totalité remet le compteur à 0.

**Endetté** = retard > 0. Tant que c'est le cas : pas de nouveau prêt (déjà vrai : un seul prêt), **casino bloqué** (message clair).

**Remboursement anticipé** — bouton « Tout rembourser » : prélève le restant dû (échéances restantes + retard), sans frais ni remise.

**Notifications** (table `notifications`, type `money`, lien `/bank`) : prêt accordé, échéance prélevée, échéance ratée / saisie, prêt soldé.

**Staff (page /admin/loans « Prêts »)** — liste des prêts (en cours, en retard, soldés, effacés), joueurs endettés en tête ; **effacer une dette** (statut `forgiven`, plus rien n'est prélevé) ; régler les paramètres.

## Approches envisagées

1. **Fonctions Postgres atomiques pour ouvrir et prélever (choisie)** — `loan_open` insère le prêt et crédite dans la même transaction ; `loan_collect` calcule, débite et met à jour le prêt d'un bloc, avec un verrou par semaine. Même modèle que `money_functions.sql`. Coût : une migration SQL que tu lances toi-même.
2. Logique en TypeScript avec `credit`/`debit` puis mise à jour du prêt — plus simple à lire, mais un échec entre les deux crée un prêt sans argent ou de l'argent sans prêt (contraire aux anti-objectifs).
3. Cron dédié `/api/cron/loans` — découplé du salaire, mais la saisie « sur salaire » perd son sens et il faut un déclencheur de plus.

## Ce que je laisse au constructeur

Présentation exacte de la carte « Prêt » dans Banque et de la page admin (dans le style B · Revolut existant : `Card`, `Badge`, `Modal`, `Notice`) ; textes des notifications.
