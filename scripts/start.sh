#!/bin/sh
# Démarrage en production (image Docker) : applique le schéma de base puis lance le serveur.
set -e
if [ -d prisma/migrations ] && [ "$(ls -A prisma/migrations 2>/dev/null)" ]; then
  echo "→ Application des migrations"
  npx prisma migrate deploy
else
  echo "→ Aucune migration trouvée : synchronisation du schéma (prisma db push)"
  npx prisma db push --skip-generate
fi
if [ "${SEED_ON_START:-false}" = "true" ]; then
  echo "→ Données initiales"
  node --experimental-strip-types --no-warnings prisma/seed.ts
fi
exec node server.js
