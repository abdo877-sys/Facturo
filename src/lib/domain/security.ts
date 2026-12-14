import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

/**
 * Hachage des mots de passe avec scrypt (module crypto de Node, sans dépendance).
 * Format stocké : scrypt$N$r$p$selBase64$hashBase64
 */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

function scrypt(password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password.normalize("NFKC"), salt, KEYLEN, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, N, R, P);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  const key = await scrypt(password, Buffer.from(saltB64, "base64"), Number(n), Number(r), Number(p));
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Jeton aléatoire (cookie de session, lien de réinitialisation). Seul son hash est stocké en base. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Mot de passe temporaire lisible pour un nouvel employé. */
export function generateTemporaryPassword(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const alphabet = letters + digits;
  const bytes = randomBytes(12);
  let out = "";
  bytes.forEach((b, i) => {
    // Le premier caractère est une lettre et le dernier un chiffre : la règle de robustesse est toujours respectée.
    const set = i === 0 ? letters : i === 11 ? digits : alphabet;
    out += set[b % set.length];
  });
  return `${out.slice(0, 4)}-${out.slice(4, 8)}-${out.slice(8, 12)}`;
}

/** Limitation des tentatives de connexion : true si trop de tentatives récentes ont échoué. */
export function isRateLimited(
  failedAttemptTimes: Date[],
  now: Date,
  { max = 5, windowMs = 15 * 60_000 }: { max?: number; windowMs?: number } = {},
): boolean {
  const since = now.getTime() - windowMs;
  return failedAttemptTimes.filter((d) => d.getTime() > since).length >= max;
}

/** Règle de robustesse minimale. Retourne un message d'erreur ou null. */
export function passwordPolicyError(password: string): string | null {
  if (password.length < 8) return "Le mot de passe doit contenir au moins 8 caractères.";
  if (password.length > 128) return "Le mot de passe est trop long.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
    return "Le mot de passe doit contenir au moins une lettre et un chiffre.";
  return null;
}
