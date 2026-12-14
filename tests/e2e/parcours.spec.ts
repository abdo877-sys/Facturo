import { expect, test, type Page } from "@playwright/test";

const DEMO = { email: "demo@facturo.dj", password: "Demo2026!" };

async function login(page: Page, email = DEMO.email, password = DEMO.password) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL(/\/app/);
}

test("les pages privées exigent une connexion", async ({ page }) => {
  await page.goto("/app/factures");
  await expect(page).toHaveURL(/\/connexion\?next=%2Fapp%2Ffactures/);
});

test("mauvais mot de passe : message générique", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(DEMO.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("mauvais-mot-de-passe1");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
});

test("tableau de bord de démonstration", async ({ page }) => {
  await login(page);
  await expect(page.getByText("Horn Clim Services").first()).toBeVisible();
  await expect(page.getByText("Chiffre d'affaires HT").first()).toBeVisible();
});

test("créer un client puis une facture, l'émettre et télécharger le PDF", async ({ page }) => {
  await login(page);
  const name = `Client E2E ${Date.now()}`;
  await page.goto("/app/clients/nouveau");
  await page.getByLabel("Nom ou raison sociale").fill(name);
  await page.getByRole("button", { name: "Créer le client" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();

  await page.goto("/app/factures/nouveau");
  await page.getByLabel("Client").selectOption({ label: name });
  await page.getByLabel("Désignation de la ligne 1").fill("Entretien climatiseur");
  await page.getByLabel("Prix unitaire HT").first().fill("9000");
  await page.getByRole("button", { name: "Enregistrer et émettre" }).click();
  await expect(page.getByText(/FAC-\d{4}-\d{4}/).first()).toBeVisible();

  const pdfLink = page.getByRole("link", { name: "Télécharger le PDF" });
  const href = await pdfLink.getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("application/pdf");
});

test("le comptable ne gère pas les employés", async ({ page }) => {
  await login(page, "comptable@facturo.dj", "Compta2026!");
  await page.goto("/app/employes");
  await expect(page).toHaveURL(/\/app\?refus=1/);
});
