import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter type 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function sdRoundedRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const scale = size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / scale;
      const v = (y + 0.5) / scale;

      // Fond dégradé sombre élégant (#09090b -> #064e3b)
      const gradT = clamp01(u * 0.45 + v * 0.75);
      let r = lerp(12, 16, gradT);
      let g = lerp(14, 34, gradT);
      let b = lerp(20, 30, gradT);
      let a = 255;

      // Halo émeraude subtil au centre
      const glow = Math.exp(-((u - 0.5) ** 2 + (v - 0.46) ** 2) * 5.2);
      r = lerp(r, 16, glow * 0.65);
      g = lerp(g, 185, glow * 0.45);
      b = lerp(b, 129, glow * 0.35);

      if (!maskable) {
        // Pour apple-touch-icon et icônes standards, on garde un fond plein carré
        // (iOS applique automatiquement le masque squircle à apple-touch-icon).
      }

      // Carte centrale arrondie verte émeraude (#10b981 -> #059669)
      const cardDist = sdRoundedRect(u, v, 0.5, 0.5, 0.29, 0.29, 0.11);
      if (cardDist < 0.012) {
        const alpha = clamp01(1 - (cardDist + 0.004) / 0.014);
        const ct = clamp01((u - 0.2) * 0.8 + (v - 0.2) * 0.8);
        const cr = lerp(34, 5, ct);
        const cg = lerp(197, 150, ct);
        const cb = lerp(94, 105, ct);
        r = lerp(r, cr, alpha);
        g = lerp(g, cg, alpha);
        b = lerp(b, cb, alpha);
      }

      // Symbole Euro (€) net au centre
      // Anneau ouvert à droite + deux barres horizontales
      const cx = 0.52;
      const cy = 0.5;
      const ringDist = Math.abs(sdCircle(u, v, cx, cy, 0.135)) - 0.024;
      const angle = Math.atan2(v - cy, u - cx);
      const inOpening = Math.abs(angle) < 0.72; // ouverture droite du €
      const euroArc = inOpening ? 1 : ringDist;

      const bar1 = sdSegment(u, v, 0.34, 0.46, 0.56, 0.46) - 0.022;
      const bar2 = sdSegment(u, v, 0.34, 0.54, 0.54, 0.54) - 0.022;

      const euroDist = Math.min(euroArc, bar1, bar2);
      if (euroDist < 0.008) {
        const ea = clamp01(1 - (euroDist + 0.002) / 0.01);
        r = lerp(r, 255, ea);
        g = lerp(g, 255, ea);
        b = lerp(b, 255, ea);
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = a;
    }
  }

  return encodePng(size, size, rgba);
}

const outDir = path.resolve(process.cwd(), "public", "icons");
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, "icon-192.png"), renderIcon(192));
fs.writeFileSync(path.join(outDir, "icon-512.png"), renderIcon(512, true));
fs.writeFileSync(path.join(outDir, "apple-touch-icon.png"), renderIcon(180));

console.log("Icônes PWA générées dans public/icons/");
