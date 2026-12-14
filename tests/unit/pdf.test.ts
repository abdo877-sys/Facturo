import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync, inflateSync } from "node:zlib";
import { decodePng, detectImageType, parseJpeg } from "../../src/lib/pdf/images.ts";
import { encodeWinAnsi, measureText, wrapText, PdfDocument } from "../../src/lib/pdf/pdf-writer.ts";
import { renderDocumentPdf, pdfFileName, type DocumentPdfData } from "../../src/lib/pdf/document-pdf.ts";

/** Construit un PNG RGBA en mémoire (filtre 0) pour les tests. */
function makePng(width: number, height: number, rgba: number[]): Uint8Array {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw: number[] = [];
  for (let y = 0; y < height; y++) {
    raw.push(0);
    raw.push(...rgba.slice(y * width * 4, (y + 1) * width * 4));
  }
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", new Uint8Array(deflateSync(new Uint8Array(raw)))),
    chunk("IEND", new Uint8Array()),
  ];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const png = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    png.set(p, o);
    o += p.length;
  }
  return png;
}

const sample: DocumentPdfData = {
  kind: "INVOICE",
  number: "FAC-2026-0007",
  issueDate: "2026-12-13",
  secondaryDate: "2027-01-12",
  currency: "DJF",
  primaryColor: "#1c47f5",
  company: {
    name: "Djibouti Matériaux SARL",
    address: "Avenue 13, Quartier du Héron",
    city: "Djibouti",
    country: "Djibouti",
    phone: "+253 77 00 00 00",
    email: "contact@dm.dj",
    taxId: "NIF-123456",
    tradeRegister: "RCS-2020-B-1234",
    bankDetails: "Banque : BCIMR — IBAN DJ00 0000 0000 0000",
    footer: "Merci pour votre confiance.",
  },
  client: { name: "Café de la Place", contactName: "M. Ahmed", address: "Place Ménélik", city: "Djibouti" },
  lines: [
    { description: "Ciment 50 kg", quantity: 20, unitPriceCents: 185000, discountPercent: 0, taxRate: 10, subtotalCents: 3700000 },
    { description: "Livraison à Balbala (forfait)", quantity: 1, unitPriceCents: 500000, discountPercent: 10, taxRate: 10, subtotalCents: 450000 },
  ],
  totals: {
    subtotalCents: 4150000,
    discountCents: 50000,
    taxBreakdown: [{ rate: 10, taxCents: 415000 }],
    taxCents: 415000,
    totalCents: 4565000,
    paidCents: 1000000,
    balanceCents: 3565000,
  },
  notes: "Livraison prévue sous 48 heures.",
  terms: "Paiement à 30 jours. Pénalités de retard selon la réglementation en vigueur.",
};

test("encodage WinAnsi des accents et caractères spéciaux", () => {
  assert.deepEqual(encodeWinAnsi("é€"), [0xe9, 0x80]);
  assert.deepEqual(encodeWinAnsi("a b"), [0x61, 0x20, 0x62]);
  assert.deepEqual(encodeWinAnsi("日"), [0x3f]);
});

test("mesure et découpage du texte", () => {
  assert.ok(Math.abs(measureText("AAA", "regular", 10) - 20.01) < 1e-9);
  const lines = wrapText("Une désignation assez longue pour tenir sur plusieurs lignes du tableau", "regular", 9, 120);
  assert.ok(lines.length > 1);
  for (const l of lines) assert.ok(measureText(l, "regular", 9) <= 120);
  assert.deepEqual(wrapText("a\nb", "regular", 9, 100), ["a", "b"]);
});

test("lecture des images PNG (transparence) et JPEG", () => {
  const png = makePng(2, 1, [255, 0, 0, 255, 0, 0, 255, 128]);
  assert.equal(detectImageType(png), "png");
  const d = decodePng(png);
  assert.equal(d.width, 2);
  assert.deepEqual([...d.pixels], [255, 0, 0, 0, 0, 255]);
  assert.deepEqual([...(d.alpha ?? [])], [255, 128]);
  // En-tête JPEG minimal : SOI + SOF0 (hauteur 10, largeur 20, 3 composantes)
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x0a, 0x00, 0x14, 0x03]);
  assert.deepEqual(parseJpeg(jpeg), { width: 20, height: 10, components: 3 });
  assert.equal(detectImageType(new Uint8Array([1, 2, 3, 4])), null);
});

function pdfInfo(bytes: Uint8Array) {
  const text = Buffer.from(bytes).toString("latin1");
  const count = Number(/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(text)?.[1]);
  const startxref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
  return { text, count, startxref };
}

test("génération d'une facture PDF valide", () => {
  const bytes = renderDocumentPdf({ ...sample, company: { ...sample.company, logo: makePng(4, 4, Array(64).fill(200)) } });
  const { text, count, startxref } = pdfInfo(bytes);
  assert.ok(text.startsWith("%PDF-1.4"));
  assert.ok(text.trimEnd().endsWith("%%EOF"));
  assert.equal(count, 1);
  assert.equal(text.slice(startxref, startxref + 4), "xref", "la table xref est à la position annoncée");
  assert.match(text, /\/XObject << \/Im1/);
  // Le contenu des pages est compressé : on vérifie le texte après décompression.
  const streams = [...text.matchAll(/\/Filter \/FlateDecode >>\nstream\n/g)];
  const contents = streams.map((m) => {
    const start = m.index! + m[0].length;
    const len = Number(/\/Length (\d+)/.exec(text.slice(text.lastIndexOf("<<", m.index!), m.index!))?.[1]);
    return inflateSync(Buffer.from(bytes.subarray(start, start + len))).toString("latin1");
  });
  const all = contents.join("\n");
  assert.match(all, /\(FACTURE\)/);
  assert.match(all, /\(FAC-2026-0007\)/);
  assert.match(all, /\(Caf\\351 de la Place\)/);
  assert.match(all, /\(45 650 DJF\)/);
  assert.match(all, /\(Reste \\340 payer\)/);
});

test("une facture longue passe sur plusieurs pages", () => {
  const lines = Array.from({ length: 60 }, (_, i) => ({ ...sample.lines[0], description: `Article n°${i + 1}` }));
  const bytes = renderDocumentPdf({ ...sample, lines, watermark: "BROUILLON", number: null });
  assert.ok(pdfInfo(bytes).count >= 2);
});

test("devis et nom de fichier", () => {
  const bytes = renderDocumentPdf({ ...sample, kind: "QUOTE", number: "DEV-2026-0001" });
  assert.equal(pdfInfo(bytes).count, 1);
  assert.equal(pdfFileName("INVOICE", "FAC/2026 01"), "facture-FAC_2026_01.pdf");
  assert.equal(pdfFileName("QUOTE", null), "devis-brouillon.pdf");
  assert.ok(new PdfDocument().toBytes().length > 0);
});
