import { deflateSync } from "node:zlib";
import { HELVETICA_BOLD_WIDTHS, HELVETICA_WIDTHS } from "./font-metrics.ts";
import { decodePng, detectImageType, parseJpeg } from "./images.ts";

/**
 * Générateur PDF minimal, sans dépendance : texte (Helvetica / Helvetica-Bold, encodage WinAnsi,
 * accents français inclus), rectangles, traits et images PNG/JPEG. Suffisant pour des factures
 * professionnelles multipages. Les coordonnées de l'API partent du coin HAUT-gauche, en points (1/72 pouce).
 */

export type FontName = "regular" | "bold";
export type Align = "left" | "right" | "center";

export const A4 = { width: 595.28, height: 841.89 };

/* ---------------------------------------------------------------- Encodage */

const CP1252_EXTRA: Record<number, number> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
  0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91,
  0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98,
  0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

/** Convertit une chaîne Unicode en octets cp1252 (caractères non représentables remplacés par « ? »). */
export function encodeWinAnsi(text: string): number[] {
  const out: number[] = [];
  for (const ch of text.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x202f || cp === 0x2009 || cp === 0x00a0) out.push(0x20); // espaces fines / insécables
    else if (cp === 0x2011 || cp === 0x2010) out.push(0x2d);
    else if (cp >= 0x20 && cp <= 0x7e) out.push(cp);
    else if (cp >= 0xa1 && cp <= 0xff) out.push(cp);
    else if (CP1252_EXTRA[cp]) out.push(CP1252_EXTRA[cp]);
    else if (cp === 0x09) out.push(0x20);
    else out.push(0x3f);
  }
  return out;
}

function pdfString(bytes: number[]): string {
  let s = "(";
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) s += "\\" + String.fromCharCode(b);
    else if (b < 0x20 || b > 0x7e) s += "\\" + b.toString(8).padStart(3, "0");
    else s += String.fromCharCode(b);
  }
  return s + ")";
}

export function measureText(text: string, font: FontName, size: number): number {
  const widths = font === "bold" ? HELVETICA_BOLD_WIDTHS : HELVETICA_WIDTHS;
  let w = 0;
  for (const b of encodeWinAnsi(text)) w += widths[b - 32] ?? 556;
  return (w * size) / 1000;
}

/** Découpe un texte en lignes tenant dans `maxWidth` (respecte les retours à la ligne). */
export function wrapText(text: string, font: FontName, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, "\n").split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureText(candidate, font, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      // Mot plus long que la largeur : découpe caractère par caractère.
      if (measureText(word, font, size) > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (measureText(chunk + ch, font, size) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else chunk += ch;
        }
        current = chunk;
      } else current = word;
    }
    lines.push(current);
  }
  return lines;
}

/* ---------------------------------------------------------------- Couleurs */

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return [0, 0, 0];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();
const rgbOp = (c: RGB, stroke = false) => `${fmt(c[0])} ${fmt(c[1])} ${fmt(c[2])} ${stroke ? "RG" : "rg"}`;

/* ---------------------------------------------------------------- Page */

export class PdfPage {
  readonly width: number;
  readonly height: number;
  ops: string[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  text(
    text: string,
    x: number,
    y: number,
    opts: { font?: FontName; size?: number; color?: RGB; align?: Align } = {},
  ): void {
    const { font = "regular", size = 10, color = [0.1, 0.1, 0.12], align = "left" } = opts;
    if (!text) return;
    const w = measureText(text, font, size);
    const dx = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    this.ops.push(
      `BT /${font === "bold" ? "F2" : "F1"} ${fmt(size)} Tf ${rgbOp(color)} ${fmt(dx)} ${fmt(this.height - y)} Td ${pdfString(encodeWinAnsi(text))} Tj ET`,
    );
  }

  /** Texte pivoté (filigrane). */
  rotatedText(text: string, cx: number, cy: number, angleDeg: number, opts: { font?: FontName; size?: number; color?: RGB } = {}) {
    const { font = "bold", size = 60, color = [0.9, 0.9, 0.9] } = opts;
    const w = measureText(text, font, size);
    const a = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const x = cx - (w / 2) * cos;
    const y = this.height - cy - (w / 2) * sin;
    this.ops.push(
      `BT /${font === "bold" ? "F2" : "F1"} ${fmt(size)} Tf ${rgbOp(color)} ${fmt(cos)} ${fmt(sin)} ${fmt(-sin)} ${fmt(cos)} ${fmt(x)} ${fmt(y)} Tm ${pdfString(encodeWinAnsi(text))} Tj ET`,
    );
  }

  rect(x: number, y: number, w: number, h: number, opts: { fill?: RGB; stroke?: RGB; lineWidth?: number } = {}): void {
    const parts: string[] = ["q"];
    if (opts.fill) parts.push(rgbOp(opts.fill));
    if (opts.stroke) parts.push(rgbOp(opts.stroke, true), `${fmt(opts.lineWidth ?? 0.5)} w`);
    parts.push(`${fmt(x)} ${fmt(this.height - y - h)} ${fmt(w)} ${fmt(h)} re`);
    parts.push(opts.fill && opts.stroke ? "B" : opts.fill ? "f" : "S", "Q");
    this.ops.push(parts.join(" "));
  }

  line(x1: number, y1: number, x2: number, y2: number, opts: { color?: RGB; width?: number } = {}): void {
    const { color = [0.8, 0.8, 0.82], width = 0.5 } = opts;
    this.ops.push(
      `q ${rgbOp(color, true)} ${fmt(width)} w ${fmt(x1)} ${fmt(this.height - y1)} m ${fmt(x2)} ${fmt(this.height - y2)} l S Q`,
    );
  }

  image(ref: ImageRef, x: number, y: number, w: number, h: number): void {
    this.ops.push(`q ${fmt(w)} 0 0 ${fmt(h)} ${fmt(x)} ${fmt(this.height - y - h)} cm /${ref.name} Do Q`);
  }
}

/* ---------------------------------------------------------------- Document */

export type ImageRef = { name: string; width: number; height: number };

type ImageObject = {
  name: string;
  dict: string;
  data: Uint8Array;
  smask?: { dict: string; data: Uint8Array };
};

export class PdfDocument {
  private pages: PdfPage[] = [];
  private images: ImageObject[] = [];
  private title: string;

  constructor(title = "Document") {
    this.title = title;
  }

  addPage(width = A4.width, height = A4.height): PdfPage {
    const page = new PdfPage(width, height);
    this.pages.push(page);
    return page;
  }

  get pageCount(): number {
    return this.pages.length;
  }

  getPages(): PdfPage[] {
    return this.pages;
  }

  /** Ajoute une image PNG ou JPEG. Retourne null si le format n'est pas pris en charge. */
  addImage(bytes: Uint8Array): ImageRef | null {
    const type = detectImageType(bytes);
    const name = `Im${this.images.length + 1}`;
    try {
      if (type === "jpeg") {
        const info = parseJpeg(bytes);
        const cs = info.components === 1 ? "/DeviceGray" : info.components === 4 ? "/DeviceCMYK /Decode [1 0 1 0 1 0 1 0]" : "/DeviceRGB";
        this.images.push({
          name,
          dict: `/Type /XObject /Subtype /Image /Width ${info.width} /Height ${info.height} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode`,
          data: bytes,
        });
        return { name, width: info.width, height: info.height };
      }
      if (type === "png") {
        const png = decodePng(bytes);
        const cs = png.channels === 1 ? "/DeviceGray" : "/DeviceRGB";
        const img: ImageObject = {
          name,
          dict: `/Type /XObject /Subtype /Image /Width ${png.width} /Height ${png.height} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /FlateDecode`,
          data: deflateSync(png.pixels),
        };
        if (png.alpha) {
          img.smask = {
            dict: `/Type /XObject /Subtype /Image /Width ${png.width} /Height ${png.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,
            data: deflateSync(png.alpha),
          };
        }
        this.images.push(img);
        return { name, width: png.width, height: png.height };
      }
    } catch {
      return null;
    }
    return null;
  }

  toBytes(): Uint8Array {
    const chunks: Uint8Array[] = [];
    const offsets: number[] = [];
    let length = 0;
    const enc = new TextEncoder();
    const push = (data: string | Uint8Array) => {
      const bytes = typeof data === "string" ? enc.encode(data) : data;
      chunks.push(bytes);
      length += bytes.length;
    };
    const objects: (string | { head: string; stream: Uint8Array })[] = [];
    const reserve = () => objects.push("") ; // retourne le nouveau nombre d'objets = numéro de l'objet

    const catalogNum = reserve();
    const pagesNum = reserve();
    const infoNum = reserve();
    const f1 = reserve();
    const f2 = reserve();
    objects[f1 - 1] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
    objects[f2 - 1] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";

    const xobjects: string[] = [];
    for (const img of this.images) {
      let smaskRef = "";
      if (img.smask) {
        const sNum = reserve();
        objects[sNum - 1] = { head: `<< ${img.smask.dict} /Length ${img.smask.data.length} >>`, stream: img.smask.data };
        smaskRef = ` /SMask ${sNum} 0 R`;
      }
      const iNum = reserve();
      objects[iNum - 1] = { head: `<< ${img.dict}${smaskRef} /Length ${img.data.length} >>`, stream: img.data };
      xobjects.push(`/${img.name} ${iNum} 0 R`);
    }
    const resources = `<< /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${xobjects.length ? ` /XObject << ${xobjects.join(" ")} >>` : ""} >>`;

    const pageNums: number[] = [];
    for (const page of this.pages) {
      const content = deflateSync(enc.encode(page.ops.join("\n")));
      const cNum = reserve();
      objects[cNum - 1] = { head: `<< /Length ${content.length} /Filter /FlateDecode >>`, stream: content };
      const pNum = reserve();
      objects[pNum - 1] =
        `<< /Type /Page /Parent ${pagesNum} 0 R /MediaBox [0 0 ${fmt(page.width)} ${fmt(page.height)}] /Resources ${resources} /Contents ${cNum} 0 R >>`;
      pageNums.push(pNum);
    }
    objects[catalogNum - 1] = `<< /Type /Catalog /Pages ${pagesNum} 0 R >>`;
    objects[pagesNum - 1] = `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageNums.length} >>`;
    const now = new Date();
    const d = now.toISOString().replace(/[-:T]/g, "").slice(0, 14);
    objects[infoNum - 1] = `<< /Producer (Facturo) /Title ${pdfString(encodeWinAnsi(this.title))} /CreationDate (D:${d}Z) >>`;

    push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    objects.forEach((obj, i) => {
      offsets.push(length);
      if (typeof obj === "string") push(`${i + 1} 0 obj\n${obj}\nendobj\n`);
      else {
        push(`${i + 1} 0 obj\n${obj.head}\nstream\n`);
        push(obj.stream);
        push("\nendstream\nendobj\n");
      }
    });
    const xref = length;
    push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
    for (const off of offsets) push(`${String(off).padStart(10, "0")} 00000 n \n`);
    push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogNum} 0 R /Info ${infoNum} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

    const out = new Uint8Array(length);
    let p = 0;
    for (const c of chunks) {
      out.set(c, p);
      p += c.length;
    }
    return out;
  }
}
