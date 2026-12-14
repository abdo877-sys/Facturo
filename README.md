# Facturo

Facturo est une application de gestion commerciale pour les PME, commerçants, freelances et prestataires de services à Djibouti : devis, factures PDF, paiements et impayés, dépenses, stock, employés et abonnements. L'interface est en français et la devise par défaut est le franc Djibouti (DJF).

- **Stack** : Next.js 15 (App Router, Server Actions) · TypeScript · Tailwind CSS · PostgreSQL · Prisma 6
- **Multi-entreprise** : chaque entreprise ne voit que ses propres données (contrôle applicatif + clés étrangères composites en base)
- **Sans dépendance payante** : le PDF, les graphiques, la validation et le hachage des mots de passe sont écrits dans le projet

---

## Sommaire

1. [Fonctionnalités](#1-fonctionnalités)
2. [Démarrage rapide](#2-démarrage-rapide)
3. [Comptes de démonstration](#3-comptes-de-démonstration)
4. [Variables d'environnement](#4-variables-denvironnement)
5. [Tests](#5-tests)
6. [Architecture](#6-architecture)
7. [Sécurité](#7-sécurité)
8. [Abonnements : ce qui est branché et ce qui ne l'est pas](#8-abonnements--ce-qui-est-branché-et-ce-qui-ne-lest-pas)
9. [Limites connues](#9-limites-connues)

Le déploiement en production est décrit dans [DEPLOIEMENT.md](./DEPLOIEMENT.md).

---

## 1. Fonctionnalités

| Module | Ce que l'on peut faire |
| --- | --- |
| Comptes | Inscription (crée l'entreprise et 14 jours d'essai sur la formule Pro), connexion, déconnexion, mot de passe oublié par e-mail (lien valable 1 h, usage unique), changement de mot de passe, blocage après 5 échecs en 15 minutes |
| Tableau de bord | Chiffre d'affaires HT, encaissements, dépenses et bénéfice du mois avec variation, graphique sur 12 mois, sommes à encaisser, meilleurs clients, dépenses par catégorie, factures récentes |
| Clients | Création, modification, archivage, suppression (si aucun document), recherche, fiche avec total facturé, encaissé et restant dû |
| Produits et services | Prix de vente et d'achat, TVA, référence, unité, archivage, suivi de stock facultatif |
| Devis | Création, modification, suppression, statuts (brouillon, envoyé, accepté, refusé, expiré), PDF |
| Factures | Création depuis zéro ou depuis un devis accepté (une seule fois), brouillon modifiable, émission avec numéro définitif `FAC-2026-0001` sans trou ni doublon, annulation (si rien n'a été encaissé), PDF |
| Paiements et impayés | Paiements partiels ou complets (espèces, virement, mobile money, chèque, carte), refus des trop-perçus, suppression d'un paiement, factures en retard, restant dû par client |
| Dépenses | Saisie par catégorie et fournisseur, filtre par mois et catégorie, totaux |
| Stock | Stock initial, entrées, sorties, inventaire, sortie automatique à l'émission d'une facture et retour à l'annulation, alertes de stock bas, valeur du stock, historique |
| Notifications et rappels | Alertes recalculées chaque jour (factures en retard ou bientôt échues, stock bas, devis qui expirent, fin d'abonnement) et relance d'un client par e-mail avec la facture PDF jointe |
| Employés et droits | Rôles Administrateur, Comptable, Commercial, Magasinier ou Personnalisé (17 droits), mot de passe temporaire à changer à la première connexion, suspension, retrait |
| Paramètres | Identité, NIF, RCS, devise (DJF, USD, EUR, ETB, AED, SAR, KES, SOS, CNY), TVA par défaut, délais, préfixes de numérotation, couleur, logo, coordonnées bancaires et mobile money, conditions et pied de page des documents |
| Abonnements | Trois formules (Essentiel, Pro, Entreprise) avec limites réellement appliquées, essai de 14 jours, 7 jours de grâce puis lecture seule |
| Administration | Console réservée aux administrateurs de la plateforme : statistiques, liste des entreprises, changement de formule ou de statut, saisie des règlements reçus, modification des prix et limites des formules |

Plusieurs entreprises par utilisateur sont possibles (un comptable externe, par exemple) : un sélecteur permet de passer de l'une à l'autre.

---

## 2. Démarrage rapide

### Prérequis

- **Node.js 22.18 ou plus récent** (les scripts de tests et de données utilisent l'exécution native de TypeScript)
- **PostgreSQL 14 ou plus récent**
- Un accès internet lors de `npm install` et du premier `next build` (la police Manrope est téléchargée par `next/font` au moment de la compilation)

### Installation

```bash
# 1. Dépendances
npm install

# 2. Configuration
cp .env.example .env
# éditez DATABASE_URL (et DATABASE_URL_TEST pour les tests d'intégration)

# 3. Base de données : crée la première migration à partir de prisma/schema.prisma et l'applique
npx prisma migrate dev --name init

# 4. Données initiales : formules, administrateur et entreprise de démonstration
npm run db:seed

# 5. Lancement
npm run dev
```

L'application est disponible sur http://localhost:3000.

Si vous préférez Docker, `docker compose up -d --build` démarre PostgreSQL et l'application avec les données de démonstration (voir [DEPLOIEMENT.md](./DEPLOIEMENT.md)).

### Créer une base PostgreSQL locale

```bash
sudo -u postgres psql -c "CREATE USER facturo WITH PASSWORD 'facturo' CREATEDB;"
sudo -u postgres psql -c "CREATE DATABASE facturo OWNER facturo;"
sudo -u postgres psql -c "CREATE DATABASE facturo_test OWNER facturo;"
```

### Scripts utiles

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` puis `npm start` | Compilation et serveur de production |
| `npm run typecheck` | Contrôle de types complet (le build ne bloque pas sur les types, lancez ce contrôle avant chaque mise en production) |
| `npm run db:migrate` | Nouvelle migration après une modification du schéma |
| `npm run db:deploy` | Applique les migrations (production) |
| `npm run db:seed` | Données initiales (rejouable sans doublon) |
| `npm test` | Tests unitaires |
| `npm run test:integration` | Tests d'intégration sur PostgreSQL |
| `npm run test:e2e` | Tests de parcours dans un navigateur (Playwright) |

---

## 3. Comptes de démonstration

Créés par `npm run db:seed` :

| Rôle | E-mail | Mot de passe |
| --- | --- | --- |
| Propriétaire de l'entreprise de démo « Horn Clim Services » | `demo@facturo.dj` | `Demo2026!` |
| Comptable de la même entreprise (droits limités) | `comptable@facturo.dj` | `Compta2026!` |
| Administrateur de la plateforme (`/admin`) | `admin@facturo.dj` | `Admin2026!` (changement demandé à la première connexion) |

L'entreprise de démonstration contient 6 clients, 7 produits et services (dont 4 suivis en stock), environ 26 factures réparties sur 12 mois avec paiements, des factures en retard, des devis, un brouillon et 12 mois de dépenses. Elle est sur la formule Entreprise pour que tous les modules soient visibles.

**En production**, lancez le script avec `SEED_DEMO=false` et un `SEED_ADMIN_PASSWORD` fort (voir [DEPLOIEMENT.md](./DEPLOIEMENT.md)).

---

## 4. Variables d'environnement

| Variable | Obligatoire | Description |
| --- | --- | --- |
| `DATABASE_URL` | oui | Connexion PostgreSQL |
| `APP_URL` | oui en production | Adresse publique (liens des e-mails de réinitialisation) |
| `CRON_SECRET` | pour les rappels planifiés | Au moins 16 caractères. Protège `POST /api/cron/rappels` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | non | Envoi des e-mails. Sans `SMTP_HOST`, le contenu des e-mails est écrit dans la console du serveur (pratique en développement, à configurer en production) |
| `DATABASE_URL_TEST` | pour les tests d'intégration | Base dédiée, **vidée à chaque test** |
| `SEED_DEMO`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | non | Paramètres du script de données initiales |

---

## 5. Tests

### Tests unitaires (sans base de données)

```bash
npm test
```

36 tests couvrent la logique métier : calcul des montants et de la TVA au centime près, arrondis, devises, numérotation, transitions de statuts des devis et factures, règles de paiement, droits par rôle, limites des formules et période de grâce, validation des formulaires, hachage des mots de passe, génération des PDF (structure, accents, plusieurs pages), calcul des alertes.

### Tests d'intégration (PostgreSQL réel)

```bash
# DATABASE_URL_TEST doit pointer vers une base dédiée, différente de DATABASE_URL
DATABASE_URL=$DATABASE_URL_TEST npx prisma migrate deploy   # une fois, pour créer les tables de test
npm run test:integration
```

Ils passent par les vrais services et la vraie base :

- **Isolation entre entreprises** : une entreprise ne peut ni lire, ni modifier, ni supprimer, ni utiliser dans ses documents les clients, produits, devis, factures, dépenses ou PDF d'une autre ; une insertion SQL croisée est rejetée par la base elle-même.
- **Facturation de bout en bout** : devis → acceptation → conversion (une seule fois) → émission (numéro définitif, stock décrémenté, document figé) → paiement partiel → refus du trop-perçu → paiement complet → tableau de bord → suppression des paiements → annulation (stock restitué) → numérotation continue. Huit émissions simultanées reçoivent huit numéros distincts et consécutifs.
- **PDF et rappels** : PDF valide, alerte de retard créée une seule fois même si le calcul est relancé.
- **Comptes et droits** : inscription, refus des mots de passe faibles, sessions (seul le hachage du jeton est stocké), blocage après 5 échecs, lien de réinitialisation à usage unique qui ferme les sessions, rôle Commercial privé des dépenses et de la gestion des employés, employé retiré sans accès, limites de la formule Essentiel, lecture seule à l'expiration puis réactivation par un règlement saisi par l'administrateur.

### Tests de parcours (navigateur)

```bash
npx playwright install chromium   # une fois
npm run db:seed                   # les tests utilisent le compte de démo
npm run test:e2e                  # démarre l'application si besoin
```

Ils vérifient la redirection vers la connexion, le message d'erreur de connexion, le tableau de bord, la création d'un client puis d'une facture émise et le téléchargement de son PDF, et le refus d'accès du comptable à la gestion des employés, sur ordinateur et sur mobile.

---

## 6. Architecture

```
prisma/
  schema.prisma          Modèle de données (multi-entreprise)
  seed.ts                Formules, administrateur, entreprise de démonstration
src/
  middleware.ts          Redirige vers /connexion sans cookie de session
  app/
    page.tsx             Page d'accueil publique et tarifs
    (auth)/              Connexion, inscription, mot de passe oublié, réinitialisation
    compte/              Changement de mot de passe
    app/                 Application (tableau de bord, clients, produits, devis, factures,
                         paiements, dépenses, stock, notifications, employés, paramètres, abonnement)
    admin/               Console d'administration de la plateforme
    actions/             Server Actions (validation des formulaires, puis appel des services)
    api/                 PDF, logo, rappels planifiés, santé
  components/            Composants d'interface (formulaires, éditeur de documents, graphiques…)
  lib/
    domain/              Logique pure, sans base ni framework (montants, TVA, statuts, droits,
                         formules, validation, sécurité, alertes) : testée unitairement
    pdf/                 Générateur PDF écrit dans le projet (polices standard, accents, logo PNG/JPEG)
    server/
      context.ts         Contexte entreprise (TenantContext) et contrôles de droits
      session.ts         Session, redirections (spécifique à Next.js)
      services/          Toute la logique d'accès aux données, toujours filtrée par entreprise
tests/
  unit/  integration/  e2e/
```

### Principes

- **Une seule porte vers les données** : les pages et actions n'interrogent jamais la base directement, elles appellent les services de `src/lib/server/services`. Chaque service reçoit un `TenantContext` construit à partir du cookie de session (jamais à partir d'un champ envoyé par le navigateur), vérifie le droit nécessaire et filtre par `companyId`.
- **Isolation garantie par la base** : chaque table métier porte `companyId`, et les relations obligatoires (devis → client, facture → client, ligne → produit, paiement → facture, mouvement de stock → produit…) sont des clés étrangères composites `(companyId, id)`. Même un bug applicatif ne peut pas rattacher une facture au client d'une autre entreprise.
- **Montants exacts** : les calculs se font en centimes entiers ; la base stocke des `Decimal(14,2)`. Le total HT, la TVA par taux et le TTC sont recalculés côté serveur à chaque enregistrement : les montants envoyés par le navigateur ne sont jamais repris tels quels.
- **Numérotation sans doublon** : le numéro de facture est attribué à l'émission, par un `INSERT … ON CONFLICT DO UPDATE … RETURNING` atomique sur une table de séquences par entreprise, type de document et année.
- **Concurrence** : émission, paiement, annulation et mouvements de stock verrouillent la ligne concernée (`SELECT … FOR UPDATE`) dans une transaction.
- **Journal d'audit** : inscription, réinitialisation de mot de passe, émission, annulation, paiements, changements de paramètres, gestion des employés et actions d'administration sont tracés dans `AuditLog`.

---

## 7. Sécurité

- Mots de passe hachés avec **scrypt** (sel aléatoire, comparaison à temps constant) ; politique minimale de 8 caractères avec lettres et chiffres.
- Sessions : jeton aléatoire de 256 bits dans un cookie `httpOnly`, `SameSite=Lax`, `Secure` en production ; seul son hachage SHA-256 est stocké ; expiration à 30 jours ; toutes les sessions sont fermées après une réinitialisation de mot de passe, les autres après un changement.
- Connexion : message identique que le compte existe ou non, temps de réponse équivalent, blocage après 5 échecs en 15 minutes.
- Mot de passe oublié : même réponse que l'adresse existe ou non ; jeton haché, valable 1 heure, à usage unique.
- Validation de toutes les entrées côté serveur (types, longueurs, formats, bornes) avec des messages en français.
- Droits vérifiés dans chaque service ; abonnement expiré = lecture seule appliquée côté serveur.
- Logo : type vérifié à partir du contenu du fichier (PNG ou JPEG), 300 Ko maximum, servi uniquement aux membres connectés.
- Redirection après connexion limitée aux chemins internes.
- En-têtes HTTP : `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`.
- Les Server Actions de Next.js vérifient l'origine des requêtes (protection CSRF).
- L'administration de la plateforme ne donne pas accès aux clients, factures ou chiffres des entreprises, seulement à des compteurs et à l'abonnement.

---

## 8. Abonnements : ce qui est branché et ce qui ne l'est pas

**Aucun paiement en ligne n'est intégré.** Facturo n'encaisse pas lui-même les abonnements : il n'y a ni carte bancaire, ni D-Money, ni Waafi branchés.

Ce qui fonctionne réellement :

- les trois formules et leurs limites (utilisateurs, factures par mois, produits, module stock, relances par e-mail) sont appliquées côté serveur ;
- une nouvelle entreprise démarre avec 14 jours d'essai sur la formule Pro ;
- à l'échéance, 7 jours de grâce, puis l'application passe en lecture seule (consultation et PDF toujours possibles) ;
- l'administrateur de la plateforme enregistre un règlement reçu hors ligne (virement, mobile money, espèces…) dans `/admin` : l'abonnement repasse en actif et sa fin est prolongée de 30 jours par mois payé ; il peut aussi changer la formule ou le statut ;
- l'entreprise voit sa formule, sa consommation et l'historique de ses règlements dans **Abonnement**, avec un message clair indiquant que le paiement se fait hors ligne.

| Formule | Prix mensuel | Utilisateurs | Factures / mois | Produits | Stock | Relances e-mail |
| --- | --- | --- | --- | --- | --- | --- |
| Essentiel | 5 000 DJF | 1 | 30 | 50 | non | non |
| Pro | 15 000 DJF | 5 | illimitées | 1 000 | oui | oui |
| Entreprise | 35 000 DJF | illimités | illimitées | illimités | oui | oui |

Prix et limites se modifient dans `/admin/formules`.

---

## 9. Limites connues

- Pas de paiement en ligne des abonnements (voir ci-dessus).
- Les e-mails nécessitent un serveur SMTP ; sans lui, ils sont seulement écrits dans les journaux du serveur.
- Les factures émises ne sont pas modifiables (c'est voulu) : pour corriger, annulez et émettez une nouvelle facture. Les avoirs ne sont pas encore gérés.
- Le PDF utilise les polices standard (Helvetica) : les caractères latins et accentués sont pris en charge, pas l'alphabet arabe.
- Pas d'export comptable (CSV, FEC) ni d'import de clients pour l'instant.
