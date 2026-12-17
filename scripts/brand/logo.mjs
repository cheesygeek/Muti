// Detourage du logo Muti a partir de branding/muti-logo.png (jamais modifie).
//
// Le PNG source n'a pas de transparence : le dessin (anneau or, fleches or
// clair, M creme) est pose sur le degrade radial de branding/logo-source.html.
// Ce degrade etant connu, on le recalcule pour chaque pixel puis on "retire"
// le fond : alpha = part du dessin dans le pixel, couleur = dessin seul.
import sharp from "sharp";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const SOURCE = ROOT + "branding/muti-logo.png";

export const BRAND = {
  green: "#0B4F3F",
  gold: "#E8C15C",
  cream: "#FBF8F0",
};

// Degrade de logo-source.html : radial-gradient(circle at 50% 42%,
// #12664F 0%, #0B4F3F 62%, #093F32 100%), taille "farthest-corner".
const STOPS = [
  [0, [0x12, 0x66, 0x4f]],
  [0.62, [0x0b, 0x4f, 0x3f]],
  [1, [0x09, 0x3f, 0x32]],
];
function backgroundAt(x, y, w, h) {
  const cx = w * 0.5;
  const cy = h * 0.42;
  const far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
  const t = Math.min(1, Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / far);
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i];
    const [t0, c0] = STOPS[i - 1];
    if (t <= t1) {
      const f = (t - t0) / (t1 - t0);
      return c0.map((v, k) => v + (c1[k] - v) * f);
    }
  }
  return STOPS[STOPS.length - 1][1];
}

// Le logo est centre (anneau de rayon exterieur ~386 px dans le PNG 1280) :
// on recadre un carre de 784 px qui contient tout le dessin.
const CROP = 784;

let cache = null;

// Renvoie le logo detoure (RGBA, CROP x CROP) dans ses couleurs d'origine.
export async function extractLogo() {
  if (cache) return cache;
  const { data, info } = await sharp(SOURCE).raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels: ch } = info;

  // Rouge maximal dans un voisinage 7x7 : approxime la couleur pleine du
  // dessin pour les pixels de bord (anti-crenelage), ou le rouge est melange.
  const R = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) R[i] = data[i * ch];
  const rowMax = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let dx = -3; dx <= 3; dx++) {
        const xx = Math.min(w - 1, Math.max(0, x + dx));
        m = Math.max(m, R[y * w + xx]);
      }
      rowMax[y * w + x] = m;
    }
  const localMax = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let dy = -3; dy <= 3; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        m = Math.max(m, rowMax[yy * w + x]);
      }
      localMax[y * w + x] = m;
    }

  const x0 = (w - CROP) / 2;
  const y0 = (h - CROP) / 2;
  const out = Buffer.alloc(CROP * CROP * 4);
  for (let y = 0; y < CROP; y++)
    for (let x = 0; x < CROP; x++) {
      const sx = x + x0;
      const sy = y + y0;
      const i = sy * w + sx;
      const p = [data[i * ch], data[i * ch + 1], data[i * ch + 2]];
      const bg = backgroundAt(sx, sy, w, h);
      const full = localMax[i];
      let a = 0;
      if (full - bg[0] > 60) a = Math.min(1, Math.max(0, (p[0] - bg[0]) / (full - bg[0])));
      if (a < 0.02) a = 0;
      const o = (y * CROP + x) * 4;
      for (let k = 0; k < 3; k++) {
        const v = a > 0 ? (p[k] - (1 - a) * bg[k]) / a : 0;
        out[o + k] = Math.round(Math.min(255, Math.max(0, v)));
      }
      out[o + 3] = Math.round(a * 255);
    }
  cache = { data: out, size: CROP };
  return cache;
}

// Logo detoure en PNG, a la taille demandee (carre).
export async function logoPng(size, { color } = {}) {
  const { data, size: s } = await extractLogo();
  let buf = data;
  if (color) {
    // Silhouette unie (blanc pour Android monochrome et notifications).
    const rgb = hexToRgb(color);
    buf = Buffer.from(data);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = rgb[0];
      buf[i + 1] = rgb[1];
      buf[i + 2] = rgb[2];
    }
  }
  return sharp(buf, { raw: { width: s, height: s, channels: 4 } })
    .resize(size, size, { kernel: "lanczos3" })
    .png()
    .toBuffer();
}

export function hexToRgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

// Carre de cote `size`, fond uni (ou transparent si bg est null), logo centre
// occupant `ratio` du cote.
export async function iconOn(size, { bg = null, ratio = 0.6, color } = {}) {
  const logoSize = Math.round(size * ratio);
  const logo = await logoPng(logoSize, { color });
  const background = bg
    ? { r: hexToRgb(bg)[0], g: hexToRgb(bg)[1], b: hexToRgb(bg)[2], alpha: 1 }
    : { r: 0, g: 0, b: 0, alpha: 0 };
  let img = sharp({ create: { width: size, height: size, channels: 4, background } }).composite([
    { input: logo, gravity: "center" },
  ]);
  // Fond plein : on retire le canal alpha (les stores refusent la transparence).
  if (bg) img = img.flatten({ background: bg }).removeAlpha();
  return img.png().toBuffer();
}
