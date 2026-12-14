/** Erreur métier affichable à l'utilisateur (message en français). */
export type AppErrorCode = "NOT_FOUND" | "FORBIDDEN" | "VALIDATION" | "CONFLICT" | "LIMIT" | "READONLY" | "UNAUTHENTICATED";

export class AppError extends Error {
  code: AppErrorCode;
  fieldErrors?: Record<string, string>;

  constructor(code: AppErrorCode, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export const notFound = (what = "Élément") => new AppError("NOT_FOUND", `${what} introuvable.`);
export const forbidden = () => new AppError("FORBIDDEN", "Vous n'avez pas l'autorisation d'effectuer cette action.");

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError;
}
