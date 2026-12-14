# Déploiement de Facturo en production

Deux méthodes sont décrites : **Docker Compose** sur un serveur (VPS chez un hébergeur ou serveur local), ou **Node.js + PostgreSQL** installés directement. Dans les deux cas, prévoyez un nom de domaine et un certificat HTTPS.

---

## Avant toute mise en production

1. **Créer et valider la migration initiale** sur votre poste (une seule fois) :
   ```bash
   npm install
   npx prisma migrate dev --name init
   ```
   Le dossier `prisma/migrations/` ainsi créé doit être conservé avec le code : la production applique ces migrations avec `prisma migrate deploy`.
2. **Lancer les contrôles** :
   ```bash
   npm run typecheck
   npm test
   npm run test:integration
   npm run build
   ```
3. **Préparer les secrets** :
   - `CRON_SECRET` : `openssl rand -hex 32`
   - mot de passe PostgreSQL fort
   - `SEED_ADMIN_PASSWORD` : mot de passe de l'administrateur de la plateforme
4. **Choisir un serveur SMTP** (fournisseur d'e-mails transactionnels, ou la messagerie de votre domaine) pour les e-mails de réinitialisation de mot de passe et les relances clients.

---

## Méthode 1 : Docker Compose

Prérequis sur le serveur : Docker et le plugin Compose.

```bash
# Copier le projet sur le serveur, puis :
cp .env.example .env
```

Renseignez dans `.env` :

```bash
POSTGRES_PASSWORD="un-mot-de-passe-fort"
APP_URL="https://facturo.votre-domaine.dj"
CRON_SECRET="…"                   # openssl rand -hex 32
SMTP_HOST="smtp.votre-fournisseur.com"
SMTP_PORT="587"
SMTP_USER="…"
SMTP_PASSWORD="…"
SMTP_FROM="Facturo <no-reply@votre-domaine.dj>"
SEED_DEMO="false"                 # pas d'entreprise de démonstration en production
SEED_ADMIN_EMAIL="vous@votre-domaine.dj"
SEED_ADMIN_PASSWORD="…"
```

Puis :

```bash
docker compose up -d --build
docker compose logs -f app       # vérifier le démarrage
curl http://localhost:3000/api/health
```

Au démarrage, le conteneur applique les migrations (`prisma migrate deploy`), crée les formules et l'administrateur (script rejouable, sans doublon), puis lance le serveur. S'il ne trouve aucun dossier de migrations, il synchronise le schéma avec `prisma db push` : c'est acceptable pour un essai, mais en production gardez des migrations versionnées.

Après le premier démarrage réussi, vous pouvez passer `SEED_ON_START=false` dans `.env`.

**Mise à jour** : récupérez la nouvelle version du code puis `docker compose up -d --build`.

---

## Méthode 2 : Node.js et PostgreSQL installés sur le serveur

Prérequis : Node.js 22.18+, PostgreSQL 14+.

```bash
sudo -u postgres psql -c "CREATE USER facturo WITH PASSWORD 'mot-de-passe-fort';"
sudo -u postgres psql -c "CREATE DATABASE facturo OWNER facturo;"

cp .env.example .env              # puis renseignez les variables (voir ci-dessus)
npm ci
npm run db:deploy                 # applique les migrations
SEED_DEMO=false npm run db:seed   # formules + administrateur
npm run build
npm start                         # écoute sur le port 3000
```

Gardez le processus actif avec un gestionnaire de services, par exemple systemd :

```ini
# /etc/systemd/system/facturo.service
[Unit]
Description=Facturo
After=network.target postgresql.service

[Service]
WorkingDirectory=/opt/facturo
EnvironmentFile=/opt/facturo/.env
ExecStart=/usr/bin/npm start
Restart=always
User=facturo

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now facturo
```

---

## HTTPS (proxy inverse)

Placez l'application derrière Nginx ou Caddy. Exemple avec Caddy, qui obtient le certificat automatiquement :

```
facturo.votre-domaine.dj {
    reverse_proxy 127.0.0.1:3000
}
```

Avec Nginx, transmettez les en-têtes `Host`, `X-Forwarded-For` et `X-Forwarded-Proto`. Le cookie de session est marqué `Secure` en production : l'application doit être servie en HTTPS.

---

## Rappels quotidiens

Les alertes (factures en retard ou bientôt échues, stock bas, devis qui expirent, fin d'abonnement) sont recalculées à chaque ouverture du tableau de bord et des notifications. Pour qu'elles soient à jour même quand personne ne se connecte, appelez chaque matin :

```bash
# crontab -e  (tous les jours à 6 h)
0 6 * * * curl -fsS -X POST -H "Authorization: Bearer VOTRE_CRON_SECRET" https://facturo.votre-domaine.dj/api/cron/rappels
```

La relance d'un client par e-mail (avec la facture PDF jointe) se fait depuis la page de la facture, quand un serveur SMTP est configuré et que la formule l'inclut.

---

## Sauvegardes

Toutes les données, logos compris, sont dans PostgreSQL. Sauvegardez la base chaque jour et conservez les copies hors du serveur :

```bash
# Docker
docker compose exec -T db pg_dump -U facturo -Fc facturo > facturo-$(date +%F).dump
# Installation directe
pg_dump -U facturo -Fc facturo > facturo-$(date +%F).dump

# Restauration
pg_restore -U facturo -d facturo --clean facturo-AAAA-MM-JJ.dump
```

Testez une restauration de temps en temps sur une base séparée.

---

## Vérifications après la mise en ligne

- `GET /api/health` répond `{"status":"ok","database":"ok"}`.
- Connexion à `/admin` avec le compte administrateur, puis changement de son mot de passe si demandé.
- Création d'une entreprise de test via `/inscription`, d'une facture, téléchargement du PDF.
- Demande de réinitialisation de mot de passe : l'e-mail arrive.
- Dans `/admin/formules`, ajustez les prix et limites si besoin.

---

## Gérer les abonnements au quotidien

Le paiement en ligne n'est pas intégré. Quand une entreprise vous règle (virement, mobile money, espèces) :

1. ouvrez `/admin`, puis l'entreprise ;
2. dans **Enregistrer un règlement**, saisissez le montant, le nombre de mois, le mode et la référence ;
3. l'abonnement passe en actif et sa fin est prolongée de 30 jours par mois payé.

Pour changer de formule, utilisez **Modifier l'abonnement** sur la même page.
