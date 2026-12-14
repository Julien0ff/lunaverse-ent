# Inscriptions et identifiants Pronote — conception

Date : 2026-12-14 · Approche A choisie dans la conversation · Validé (« Ok, bah go »).

## Intention

La connexion Discord → Pronote ne fonctionne plus, les inscriptions se font donc par ticket et l'ENT ne connaît plus ni la classe ni les clubs des nouveaux élèves. On remet l'inscription dans l'ENT, avec une remise sûre des identifiants Pronote. C'est aussi la base de l'EDT par élève (lot suivant).

## Objectifs

- Un réglage choisit le mode de connexion à Pronote : **Discord** ou **Identifiant et mot de passe**.
- En mode identifiant, l'élève récupère ses identifiants par un bouton dans le salon de réponses ; lui seul voit la réponse.
- L'élève choisit ses clubs dans le formulaire Discord existant ; le staff n'a qu'à valider.
- Le staff peut ajouter un élève déjà inscrit par ticket, et modifier la classe et les clubs d'un élève à tout moment.

## Non-objectifs

- Synchronisation de l'EDT et des devoirs (lot suivant, après l'essai du compte élève).
- Création automatique du compte dans Pronote : le staff le crée toujours à la main.
- Réparation de la connexion Discord → Pronote.

## Anti-objectifs

- Aucun mot de passe dans un message Discord public, un identifiant de bouton, un log, ou une réponse d'API.
- Aucun mot de passe lisible par le navigateur, même celui d'un admin, une fois enregistré.

## Approches

- **A. Reprendre le formulaire Discord + « Ajouter un élève » (retenue)** : peu de saisie, les clubs viennent de l'élève.
- **B. Garder les tickets, tout saisir dans l'ENT** : garde l'échange avec l'élève, mais tout est à la charge du staff.

## Fonctionnement

### Réglage
`server_settings`, clé `pronote_login_mode` : `discord` ou `password`. Défaut : `discord` (rien ne change tant que le staff n'a pas basculé). Visible dans Admin → Inscriptions.

### Parcours en mode identifiant
1. L'élève remplit le formulaire Discord (inchangé). La demande arrive « En attente ».
2. Le staff clique **Accepter** et choisit la classe (inchangé).
3. Le staff crée le compte dans Pronote, puis clique **Ajouté sur Pronote** : une fenêtre demande l'identifiant et le mot de passe provisoire.
4. Le bot publie dans le salon de réponses « 🎉 Ton compte a été créé ! » avec le bouton **Récupérer mes identifiants**.
5. L'élève clique : réponse éphémère avec identifiant, mot de passe (en bloc de code : un spoiler casserait avec certains caractères) et lien Pronote. Quelqu'un d'autre : « Ce bouton ne t'est pas destiné. »

En mode Discord, l'étape 3 reste un simple clic et le message part sans bouton.

### Ajouter un élève
Bouton dans Admin → Inscriptions : membre Discord, prénom, nom, date de naissance (facultative), classe, clubs. L'inscription est créée directement « Acceptée » ; la suite est identique. Refus si ce membre a déjà une inscription active.

### Modifier un élève
Sur une inscription acceptée : classe, clubs, et **Renvoyer des identifiants** (remplace les précédents, publie un nouveau message). Changer la classe ou les clubs met à jour les rôles Discord correspondants et le pseudo, sans toucher aux autres rôles.

## Données et sécurité

Nouvelle table `pronote_credentials_delivery` : `inscription_id` (clé, suppression en cascade avec l'inscription), `login`, `password_encrypted`, `expires_at`, `created_at`.
- RLS activée, **aucune policy** : seuls le site (service role) et le bot y accèdent.
- AES-256-GCM ; clé dérivée (HKDF) de la clé service Supabase, déjà présente sur Vercel et Pterodactyl. *Mon choix :* aucune nouvelle variable à installer. Si cette clé change, il suffit de renvoyer les identifiants.
- Expiration à **7 jours** : le bot refuse au clic et supprime les lignes expirées une fois par jour. Dans ce délai, l'élève peut recliquer.
- Le bouton ne contient que l'identifiant de l'inscription. Le bot compare l'auteur du clic au `discord_id` de l'inscription.
- Si Discord refuse le message, les identifiants enregistrés sont supprimés et l'inscription reste « Acceptée » : le staff peut réessayer.

## Nettoyage inclus

- L'ancien bouton (`rp_rec`) contient le mot de passe en clair. Son code est remplacé par « Ce bouton n'est plus valable, demande à un admin de renvoyer tes identifiants ». **Les anciens messages restent lisibles sur Discord : le staff doit les supprimer et changer ces mots de passe.**
- L'ancien parcours d'acceptation dans Discord (`rp_accept`, `rp_accept_modal`, `rp_change_class`, `rp_class_sel`, `rp_refuse`), que plus aucun code du dépôt ne publie, est retiré. Il contient aussi un message d'erreur corrompu (`modals.ts`).
- L'aide du champ « Salon des réponses » est corrigée : c'est là que les élèves sont prévenus.

## Tests

- Chiffrement : aller-retour, texte modifié refusé, mauvaise clé refusée.
- Bouton : bon élève, autre membre, identifiants expirés ou absents ; le mot de passe n'apparaît pas dans l'identifiant du bouton.
- API : non-admin refusé ; mode Discord sans identifiants ; mode identifiant incomplet refusé ; échec Discord → rien de conservé.
- Rôles : changer de club retire l'ancien rôle, ajoute le nouveau, garde les autres.
- Base : la table est illisible avec un compte connecté ordinaire.

## Mise en production

1. Le staff exécute la migration SQL. 2. Push sur `main` après accord explicite. 3. Mise à jour et redémarrage du bot. 4. Bascule du réglage, puis essai avec un élève test.
