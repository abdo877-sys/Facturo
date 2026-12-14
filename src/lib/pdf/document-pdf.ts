import { PdfDocument, hexToRgb, measureText, wrapText, type PdfPage, type RGB } from "./pdf-writer.ts";
import { formatMoney, formatQuantity, type Cents } from "../domain/money.ts";
import { formatDateFR } from "../domain/dates.ts";

/** Données nécessaires pour produire le PDF d'une facture ou d'un devis (indépendantes de la base). */
export type DocumentPdfData = {
  kind: "INVOICE" | "QUOTE";
  number: string | null;
  issueDate: string;
  secondaryDate: string | null;
  currency: string;
  primaryColor: string;
  watermark?: string | null; // « BROUILLON », « ANNULÉE »…
  company: {
    name: string;
    legalName?: string | null;
    address?: string | null;
    city?: string | null;
    country?: string | null;
    phone?: string | null;
    email?: string | null;
    taxId?: string | null;
    tradeRegister?: string | null;
    bankDetails?: string | null;
    footer?: string | null;
    logo?: Uint8Array | null;
  };
  client: {
    name: string;
    contactName?: string | null;
    address?: string | null;
    city?: string | null;
    phone?: string | null;
    email?: string | null;
    taxId?: string | null;
  };
  lines: { description: string; quantity: number; unitPriceCents: Cents; discountPercent: number; taxRate: number; subtotalCents: Cents }[];
  totals: {
    subtotalCents: Cents;
    discountCents: Cents;
    taxBreakdown: { rate: number; taxCents: Cents }[];
    taxCents: Cents;
    totalCents: Cents;
    paidCents?: Cents;
    balanceCents?: Cents;
  };
  notes?: string | null;
  terms?: string | null;
};

const MARGIN = 40;
const DARK: RGB = [0.11, 0.12, 0.16];
const MUTED: RGB = [0.42, 0.44, 0.5];
const BORDER: RGB = [0.86, 0.87, 0.9];
const LIGHT: RGB = [0.965, 0.97, 0.98];
const WHITE: RGB = [1, 1, 1];
const FOOTER_TOP = 790;

// Colonnes du tableau : désignation, quantité, prix unitaire, remise, TVA, total HT.
const COLS = {
  desc: { x: MARGIN + 8, w: 232 },
  qty: { right: 330 },
  price: { right: 410 },
  disc: { right: 452 },
  tax: { right: 492 },
  total: { right: 555 - 8 },
};

export function renderDocumentPdf(data: DocumentPdfData): Uint8Array {
  const label = data.kind === "INVOICE" ? "FACTURE" : "DEVIS";
  const doc = new PdfDocument(`${label} ${data.number ?? ""}`.trim());
  const primary = hexToRgb(data.primaryColor);
  const amount = (c: Cents) => formatMoney(c, data.currency, { pdfSafe: true }).replace(` ${data.currency}`, "");
  const money = (c: Cents) => formatMoney(c, data.currency, { pdfSafe: true });
  const right = 595.28 - MARGIN;

  const newPage = (): PdfPage => {
    const p = doc.addPage();
    if (data.watermark) p.rotatedText(data.watermark, 297, 430, 35, { size: 80, color: [0.93, 0.93, 0.94] });
    return p;
  };

  let page = newPage();

  /* ------------------------------------------------ En-tête : logo et émetteur */
  let y = MARGIN;
  if (data.company.logo) {
    const ref = doc.addImage(data.company.logo);
    if (ref) {
      const scale = Math.min(150 / ref.width, 60 / ref.height, 1);
      const w = ref.width * scale;
      const h = ref.height * scale;
      page.image(ref, MARGIN, y, w, h);
      y += h + 14;
    }
  }
  page.text(data.company.name, MARGIN, y + 10, { font: "bold", size: 13, color: DARK });
  y += 26;
  const companyLines = [
    data.company.legalName && data.company.legalName !== data.company.name ? data.company.legalName : null,
    data.company.address,
    [data.company.city, data.company.country].filter(Boolean).join(", ") || null,
    data.company.phone ? `Tél. : ${data.company.phone}` : null,
    data.company.email,
    data.company.taxId ? `NIF : ${data.company.taxId}` : null,
  ].filter((l): l is string => Boolean(l));
  for (const l of companyLines) {
    for (const wl of wrapText(l, "regular", 9, 230)) {
      page.text(wl, MARGIN, y, { size: 9, color: MUTED });
      y += 12;
    }
  }
  const leftBottom = y;

  /* ------------------------------------------------ Titre et références */
  page.text(label, right, MARGIN + 22, { font: "bold", size: 24, color: primary, align: "right" });
  let ry = MARGIN + 44;
  const refs: [string, string][] = [
    [data.kind === "INVOICE" ? "N° de facture" : "N° de devis", data.number ?? "Brouillon"],
    ["Date", formatDateFR(data.issueDate)],
  ];
  if (data.secondaryDate) refs.push([data.kind === "INVOICE" ? "Échéance" : "Valable jusqu'au", formatDateFR(data.secondaryDate)]);
  for (const [k, v] of refs) {
    page.text(k, right - 110, ry, { size: 9, color: MUTED, align: "right" });
    page.text(v, right, ry, { font: "bold", size: 9.5, color: DARK, align: "right" });
    ry += 14;
  }

  /* ------------------------------------------------ Bloc client */
  const boxX = 315;
  const boxW = right - boxX;
  const clientLines = [
    data.client.contactName ? `À l'attention de ${data.client.contactName}` : null,
    data.client.address,
    data.client.city,
    data.client.phone ? `Tél. : ${data.client.phone}` : null,
    data.client.email,
    data.client.taxId ? `NIF : ${data.client.taxId}` : null,
  ].filter((l): l is string => Boolean(l));
  const wrappedClient = clientLines.flatMap((l) => wrapText(l, "regular", 9, boxW - 24));
  const nameLines = wrapText(data.client.name, "bold", 11, boxW - 24);
  const boxY = Math.max(ry + 12, 150);
  const boxH = 30 + nameLines.length * 14 + wrappedClient.length * 12;
  page.rect(boxX, boxY, boxW, boxH, { fill: LIGHT, stroke: BORDER });
  page.text(data.kind === "INVOICE" ? "FACTURÉ À" : "CLIENT", boxX + 12, boxY + 16, { font: "bold", size: 7.5, color: MUTED });
  let cy = boxY + 32;
  for (const nl of nameLines) {
    page.text(nl, boxX + 12, cy, { font: "bold", size: 11, color: DARK });
    cy += 14;
  }
  for (const cl of wrappedClient) {
    page.text(cl, boxX + 12, cy, { size: 9, color: MUTED });
    cy += 12;
  }

  /* ------------------------------------------------ Tableau des lignes */
  y = Math.max(leftBottom, boxY + boxH) + 28;
  page.text(`Montants en ${data.currency}`, right, y - 8, { size: 7.5, color: MUTED, align: "right" });

  const tableHeader = (p: PdfPage, top: number) => {
    p.rect(MARGIN, top, right - MARGIN, 22, { fill: primary });
    const hy = top + 14.5;
    const o = { font: "bold" as const, size: 8, color: WHITE };
    p.text("DÉSIGNATION", COLS.desc.x, hy, o);
    p.text("QTÉ", COLS.qty.right, hy, { ...o, align: "right" });
    p.text("PRIX UNIT. HT", COLS.price.right, hy, { ...o, align: "right" });
    p.text("REM.", COLS.disc.right, hy, { ...o, align: "right" });
    p.text("TVA", COLS.tax.right, hy, { ...o, align: "right" });
    p.text("TOTAL HT", COLS.total.right, hy, { ...o, align: "right" });
    return top + 22;
  };

  y = tableHeader(page, y);
  const bottomLimit = FOOTER_TOP - 20;
  data.lines.forEach((line, index) => {
    const descLines = wrapText(line.description, "regular", 9, COLS.desc.w);
    const rowH = Math.max(1, descLines.length) * 11.5 + 10;
    if (y + rowH > bottomLimit) {
      page = newPage();
      y = tableHeader(page, MARGIN);
    }
    if (index % 2 === 1) page.rect(MARGIN, y, right - MARGIN, rowH, { fill: LIGHT });
    const ty = y + 15;
    descLines.forEach((dl, i) => page.text(dl, COLS.desc.x, ty + i * 11.5, { size: 9, color: DARK }));
    page.text(formatQuantity(line.quantity), COLS.qty.right, ty, { size: 9, color: DARK, align: "right" });
    page.text(amount(line.unitPriceCents), COLS.price.right, ty, { size: 9, color: DARK, align: "right" });
    page.text(line.discountPercent ? `${formatQuantity(line.discountPercent)} %` : "—", COLS.disc.right, ty, {
      size: 9,
      color: MUTED,
      align: "right",
    });
    page.text(`${formatQuantity(line.taxRate)} %`, COLS.tax.right, ty, { size: 9, color: MUTED, align: "right" });
    page.text(amount(line.subtotalCents), COLS.total.right, ty, { font: "bold", size: 9, color: DARK, align: "right" });
    y += rowH;
    page.line(MARGIN, y, right, y, { color: BORDER });
  });

  /* ------------------------------------------------ Totaux */
  const totalRows: { label: string; value: string; strong?: boolean; band?: boolean }[] = [];
  totalRows.push({ label: "Total HT", value: money(data.totals.subtotalCents) });
  if (data.totals.discountCents > 0) totalRows.push({ label: "dont remises", value: money(data.totals.discountCents) });
  if (data.totals.taxBreakdown.length === 0) totalRows.push({ label: "TVA", value: money(0) });
  for (const t of data.totals.taxBreakdown) totalRows.push({ label: `TVA ${formatQuantity(t.rate)} %`, value: money(t.taxCents) });
  totalRows.push({ label: "Total TTC", value: money(data.totals.totalCents), strong: true, band: true });
  if (data.kind === "INVOICE" && data.totals.paidCents !== undefined && data.totals.paidCents > 0) {
    totalRows.push({ label: "Déjà payé", value: money(data.totals.paidCents) });
    totalRows.push({ label: "Reste à payer", value: money(data.totals.balanceCents ?? 0), strong: true });
  }
  const totalsH = totalRows.length * 20 + 10;
  if (y + 16 + totalsH > bottomLimit) {
    page = newPage();
    y = MARGIN;
  }
  let ty = y + 16;
  const tx = 330;
  for (const row of totalRows) {
    if (row.band) page.rect(tx, ty - 4, right - tx, 24, { fill: primary });
    const color = row.band ? WHITE : row.strong ? DARK : MUTED;
    page.text(row.label, tx + 10, ty + 11.5, { font: row.strong ? "bold" : "regular", size: row.strong ? 10.5 : 9.5, color });
    page.text(row.value, right - 10, ty + 11.5, { font: row.strong ? "bold" : "regular", size: row.strong ? 10.5 : 9.5, color, align: "right" });
    ty += row.band ? 26 : 20;
  }
  y = ty + 10;

  /* ------------------------------------------------ Notes, conditions, coordonnées bancaires */
  const blocks: [string, string | null | undefined][] = [
    ["Notes", data.notes],
    [data.kind === "INVOICE" ? "Conditions de paiement" : "Conditions", data.terms],
    ["Coordonnées de paiement", data.kind === "INVOICE" ? data.company.bankDetails : null],
  ];
  for (const [title, body] of blocks) {
    if (!body) continue;
    const lines = wrapText(body, "regular", 9, right - MARGIN);
    const h = 16 + lines.length * 12;
    if (y + h > bottomLimit) {
      page = newPage();
      y = MARGIN;
    }
    page.text(title.toUpperCase(), MARGIN, y + 8, { font: "bold", size: 7.5, color: MUTED });
    y += 22;
    for (const l of lines) {
      page.text(l, MARGIN, y, { size: 9, color: DARK });
      y += 12;
    }
    y += 8;
  }

  /* ------------------------------------------------ Pied de page sur chaque page */
  const legal = [
    data.company.legalName || data.company.name,
    data.company.taxId ? `NIF ${data.company.taxId}` : null,
    data.company.tradeRegister ? `RCS ${data.company.tradeRegister}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const footerText = [legal, data.company.footer].filter(Boolean).join(" — ");
  const footerLines = wrapText(footerText, "regular", 7.5, 430);
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.line(MARGIN, FOOTER_TOP, right, FOOTER_TOP, { color: BORDER });
    footerLines.slice(0, 3).forEach((fl, j) => p.text(fl, MARGIN, FOOTER_TOP + 14 + j * 10, { size: 7.5, color: MUTED }));
    p.text(`Page ${i + 1}/${pages.length}`, right, FOOTER_TOP + 14, { size: 7.5, color: MUTED, align: "right" });
  });

  return doc.toBytes();
}

/** Nom de fichier sûr pour le téléchargement. */
export function pdfFileName(kind: "INVOICE" | "QUOTE", number: string | null): string {
  const base = `${kind === "INVOICE" ? "facture" : "devis"}-${number ?? "brouillon"}`;
  return `${base.replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`;
}

export { measureText };
