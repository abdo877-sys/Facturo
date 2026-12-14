import { inflateSync } from "node:zlib";

/** Lecture des images PNG et JPEG pour les intégrer dans un PDF (sans dépendance externe). */

export type ImageType = "png" | "jpeg";

export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  return null;
}

export type JpegInfo = { width: number; height: number; components: number };

export function parseJpeg(bytes: Uint8Array): JpegInfo {
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) throw new Error("JPEG invalide");
    let marker = bytes[i + 1];
    while (marker === 0xff) {
      i++;
      marker = bytes[i + 1];
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    if (marker === 0xd9) break;
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    const isSOF = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSOF) {
      const height = (bytes[i + 5] << 8) | bytes[i + 6];
      const width = (bytes[i + 7] << 8) | bytes[i + 8];
      const components = bytes[i + 9];
      if (!width || !height || ![1, 3, 4].includes(components)) throw new Error("JPEG non pris en charge");
      return { width, height, components };
    }
    i += 2 + length;
  }
  throw new Error("JPEG invalide : dimensions introuvables");
}

export type DecodedPng = {
  width: number;
  height: number;
  channels: 1 | 3; // gris ou RVB
  pixels: Uint8Array; // 8 bits par composante
  alpha: Uint8Array | null; // masque de transparence (null si opaque)
};

function readU32(b: Uint8Array, o: number) {
  return ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
}

function paeth(a: number, b: number, c: number) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

export function decodePng(bytes: Uint8Array): DecodedPng {
  if (detectImageType(bytes) !== "png") throw new Error("PNG invalide");
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let palette: Uint8Array | null = null;
  let trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (offset < bytes.length) {
    const length = readU32(bytes, offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = readU32(data, 0);
      height = readU32(data, 4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    offset += 12 + length;
  }
  if (!width || !height) throw new Error("PNG invalide");
  if (interlace !== 0) throw new Error("Les PNG entrelacés ne sont pas pris en charge. Réenregistrez l'image sans entrelacement.");
  const channelsByType: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const inChannels = channelsByType[colorType];
  if (!inChannels) throw new Error("Type de PNG non pris en charge");
  if (colorType === 3 ? ![1, 2, 4, 8].includes(bitDepth) : ![8, 16].includes(bitDepth))
    throw new Error("Profondeur de couleur PNG non prise en charge");

  const total = idat.reduce((s, c) => s + c.length, 0);
  const compressed = new Uint8Array(total);
  let p = 0;
  for (const c of idat) {
    compressed.set(c, p);
    p += c.length;
  }
  const raw = new Uint8Array(inflateSync(compressed));
  const bitsPerPixel = inChannels * bitDepth;
  const stride = Math.ceil((width * bitsPerPixel) / 8);
  const bpp = Math.max(1, bitsPerPixel / 8);
  const out = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const rawByte = raw[src + x];
      const a = x >= bpp ? out[dst + x - bpp] : 0;
      const b = y > 0 ? out[dst - stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[dst - stride + x - bpp] : 0;
      let v: number;
      switch (filter) {
        case 0: v = rawByte; break;
        case 1: v = rawByte + a; break;
        case 2: v = rawByte + b; break;
        case 3: v = rawByte + ((a + b) >> 1); break;
        case 4: v = rawByte + paeth(a, b, c); break;
        default: throw new Error("PNG corrompu (filtre inconnu)");
      }
      out[dst + x] = v & 0xff;
    }
  }

  const outChannels: 1 | 3 = colorType === 0 || colorType === 4 ? 1 : 3;
  const pixels = new Uint8Array(width * height * outChannels);
  const alpha = new Uint8Array(width * height);
  let hasAlpha = false;
  const sample = (row: number, index: number) => {
    // valeur 8 bits de la composante `index` (en unités de composante) sur la ligne `row`
    if (bitDepth === 8) return out[row * stride + index];
    if (bitDepth === 16) return out[row * stride + index * 2];
    const bitPos = index * bitDepth;
    const byte = out[row * stride + (bitPos >> 3)];
    const shift = 8 - bitDepth - (bitPos & 7);
    return (byte >> shift) & ((1 << bitDepth) - 1);
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let al = 255;
      if (colorType === 3) {
        const idx = sample(y, x);
        if (!palette || idx * 3 + 2 >= palette.length) throw new Error("PNG corrompu (palette)");
        pixels[i * 3] = palette[idx * 3];
        pixels[i * 3 + 1] = palette[idx * 3 + 1];
        pixels[i * 3 + 2] = palette[idx * 3 + 2];
        if (trns && idx < trns.length) al = trns[idx];
      } else if (colorType === 0) {
        pixels[i] = sample(y, x);
      } else if (colorType === 4) {
        pixels[i] = sample(y, x * 2);
        al = sample(y, x * 2 + 1);
      } else if (colorType === 2) {
        pixels[i * 3] = sample(y, x * 3);
        pixels[i * 3 + 1] = sample(y, x * 3 + 1);
        pixels[i * 3 + 2] = sample(y, x * 3 + 2);
      } else {
        pixels[i * 3] = sample(y, x * 4);
        pixels[i * 3 + 1] = sample(y, x * 4 + 1);
        pixels[i * 3 + 2] = sample(y, x * 4 + 2);
        al = sample(y, x * 4 + 3);
      }
      alpha[i] = al;
      if (al !== 255) hasAlpha = true;
    }
  }
  return { width, height, channels: outChannels, pixels, alpha: hasAlpha ? alpha : null };
}
