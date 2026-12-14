# Nouvelle synchro Pronote (EDT et devoirs par élève) — conception

Date : 2026-12-14 · Validé (« oui go »). Remplace entièrement `src/lib/pronote-sync.ts`.

## Intention

Chaque élève voit dans l'ENT **son** emploi du temps et **ses** devoirs : les cours de sa classe et ceux de ses clubs. Le système actuel (compte administrateur, QR code, jeton partagé entre le site et le bot) est bloqué et n'a jamais été fiable ; on repart sur une base simple.

## Ce que l'essai du 14/12 a prouvé

Compte élève fictif de 3GA, une connexion : 16 puis 14 cours, 1 devoir par semaine, profs, salles, cours annulés, déplacés, exceptionnels, et groupes `[DROITS-3G]`, `[CYBERSÉCURITÉ-3G]`, `[ÉCO-SOCIÉTÉ-3G]`.

Deux défauts de fond de l'ancien système, à ne pas reproduire :
- un cours est enregistré avec son **jour** mais pas sa **date** : deux week-ends se mélangent (ex. français annulé le 19, maintenu le 26) ;
- les cours sont retrouvés par l'identifiant Pronote, qui **change à chaque connexion** (vérifié sur la démo : 0 identique sur 22).

## Objectifs

- EDT et devoirs filtrés par classe et par clubs, à la bonne date.
- Le bot est le **seul** à contacter Pronote ; le site ne fait que lire la base.
- Un refus de Pronote (mot de passe, IP, compte) arrête tout jusqu'à une action du staff.
- Alertes Discord (annulation, déplacement, changement de salle ou de prof) sans doublon.

## Non-objectifs

- Notes, absences, messagerie Pronote. EDT personnel des professeurs (ils gardent la vue par classe).
- Connexion avec le compte Pronote de chaque élève.

## Approches

- **A. Un élève fictif par classe, tri par groupe dans l'ENT (retenue)** : une connexion, aucun mot de passe d'élève stocké. Demande de relier chaque groupe à un club.
- **B. Le compte de chaque élève** : EDT exact sans réglage, mais tous les mots de passe à stocker et des dizaines de connexions.
- **C. Saisie manuelle dans l'ENT** : aucune dépendance à Pronote, double saisie permanente.

## Fonctionnement

### Compte (Admin → Pronote)
La page QR code est remplacée par : classe, identifiant, mot de passe, état (dernière synchro, nombre de cours, erreur), **Synchroniser maintenant**, **Réessayer** si la synchro est en pause. Une ligne par classe : on commence par la 3GA, on en ajoute une quand une autre classe s'ouvre. Mot de passe chiffré comme ceux des inscriptions, jamais réaffiché.

### Synchronisation (bot)
- Toutes les **15 minutes**, ou dans la minute après une demande depuis le site.
- Une connexion, puis la semaine en cours et les deux suivantes. Une seule synchro à la fois.
- Mot de passe refusé, IP suspendue ou compte bloqué → **pause** jusqu'à « Réessayer » ou un nouveau mot de passe. Panne passagère → nouvel essai, de plus en plus espacé (15 min jusqu'à 6 h).
- L'écriture n'a lieu que si **tout** a été lu. Un cours disparu de Pronote sur ces semaines est alors retiré. Si Pronote renvoie zéro cours sur les trois semaines alors que l'ENT en a, rien n'est supprimé et l'état le signale.

### Reconnaître un cours ou un devoir
- Cours : classe + date + heure de début + matière + groupe. Si un cours annulé et un cours maintenu ont la même clé, le maintenu gagne.
- Devoir : classe + matière + date de rendu + texte. Ce qu'un élève a coché « fait » est conservé.

### Qui voit quoi
- Cours sans groupe : toute la classe.
- Cours avec groupe relié à un club : les élèves de ce club.
- Devoir : Pronote ne donne pas son groupe. Si **tous** les cours de la matière sont dans un seul groupe, le devoir suit ce groupe ; sinon toute la classe le voit.
- *Mon choix :* groupe pas encore relié, ou élève dont les clubs ne sont pas renseignés → le cours reste visible avec le nom du groupe. Mieux vaut un cours en trop qu'un cours manqué.
- Le tri se fait **sur le serveur**. Le staff voit tout, avec le nom du groupe.

### Groupes et clubs (Admin → Pronote)
Liste des groupes rencontrés, chacun relié à un club. L'ENT propose le club au nom le plus proche ; rien n'est relié sans validation du staff.

### Page Emploi du temps
Navigation par week-end (précédent, suivant), dates affichées, un cours annulé barré avec son motif. Les anciens cours sans date saisis à la main restent affichés chaque semaine.

### Discord
Une seule source d'alertes (aujourd'hui la synchro et le bot envoient chacun la leur). Cours de club : mention du rôle du club, pas de toute la classe. Aucune alerte à la première synchro ni pour un cours passé. Les annonces Pronote visibles par l'élève fictif continuent d'aller dans le salon d'annonces.

## Données

- `timetable_courses` : + `course_date`, `group_names`, `sync_key` (unique ; vide pour un cours saisi à la main). `homeworks` : + `group_names`, `sync_key`.
- `pronote_accounts` : classe, identifiant, mot de passe chiffré, état, pause, demande de synchro. Accès service role uniquement.
- `server_settings.pronote_groups` : groupe → club. `pronote_no_club_sees_all` : les élèves sans club voient-ils les cours de club (oui par défaut).
- Cours de plus de 60 jours supprimés. Les lignes de l'ancienne synchro sont retirées après la première synchro réussie.

## Code

- `src/lib/pronote/` : `client` (connexion et lecture), `normalize` (cours, devoirs, clés), `store` (comparaison et écriture), `visibility` (qui voit quoi), `alerts` (messages Discord). `client` est le seul à connaître la bibliothèque.
- Retirés : `pronote-sync.ts`, l'appairage QR, `/api/cron/pronote`, `/api/edt/sync`, les copies `pronote_synced_*`, la synchro au chargement des pages.

## Sécurité

`/api/edt/sync` accepte n'importe quel en-tête `Authorization`, même faux : n'importe qui, même sans être connecté, peut y écrire des cours et déclencher des alertes Discord. Corrigé à part (secret exact exigé), puis la route est supprimée. `/api/edt` et `/api/devoirs` sont aussi lisibles sans connexion : ils exigeront une session. Le mot de passe du compte fictif n'apparaît ni dans les logs ni dans les réponses.

## Tests

Données de l'essai en exemple (annulé, déplacé, exceptionnel, groupes) ; deux week-ends distincts ; identifiants Pronote différents → aucun doublon ; refus → pause ; réponse partielle ou vide → rien de supprimé ; visibilité par club ; une seule alerte par changement.

## Mise en production

Migration SQL → push → mise à jour du bot → IP du bot débloquée dans Pronote → compte « ENT Synchro » saisi dans l'ENT → groupes reliés aux clubs.
