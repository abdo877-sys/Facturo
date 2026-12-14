import nodemailer from "nodemailer";

/**
 * Envoi d'e-mails transactionnels (réinitialisation de mot de passe, rappels de paiement).
 * Si SMTP_HOST n'est pas défini, l'e-mail n'est pas envoyé : son contenu est écrit dans la console du serveur.
 * C'est volontaire en développement ; en production, configurez un vrai serveur SMTP.
 */
export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: { filename: string; content: Uint8Array; contentType: string }[];
};

let transporter: nodemailer.Transporter | null = null;

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST);
}

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT ?? 587);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
    });
  }
  return transporter;
}

export async function sendMail(msg: MailMessage): Promise<{ delivered: boolean }> {
  if (!mailConfigured()) {
    console.info(`[mail non envoyé — SMTP non configuré]\nÀ : ${msg.to}${msg.attachments?.length ? ` (${msg.attachments.length} pièce(s) jointe(s))` : ""}\nObjet : ${msg.subject}\n\n${msg.text}\n`);
    return { delivered: false };
  }
  await getTransporter().sendMail({
    from: process.env.SMTP_FROM ?? "Facturo <no-reply@facturo.dj>",
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    attachments: msg.attachments?.map((a) => ({ filename: a.filename, content: Buffer.from(a.content), contentType: a.contentType })),
  });
  return { delivered: true };
}

export function appUrl(path = ""): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}
