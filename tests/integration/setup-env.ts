/**
 * Chargé avant chaque fichier de test d'intégration (option --import).
 * Les tests vident la base : ils ne tournent QUE sur DATABASE_URL_TEST, jamais sur la base de travail.
 */
const testUrl = process.env.DATABASE_URL_TEST;
if (!testUrl) {
  console.error("DATABASE_URL_TEST n'est pas défini : les tests d'intégration ont besoin d'une base PostgreSQL dédiée (voir README).");
  process.exit(1);
}
if (testUrl === process.env.DATABASE_URL) {
  console.error("DATABASE_URL_TEST doit pointer vers une base différente de DATABASE_URL : elle est vidée à chaque test.");
  process.exit(1);
}
process.env.DATABASE_URL = testUrl;
process.env.SMTP_HOST = ""; // jamais d'envoi réel d'e-mail pendant les tests
