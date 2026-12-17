// Genere les icones de l'app et du site, puis une planche de controle.
//   cd scripts/brand && npm install && npm run icons
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { ROOT, BRAND, iconOn, logoPng } from "./logo.mjs";

const ASSETS = ROOT + "mobile/assets/";
const IMG = ROOT + "public/img/";
const SHEET = ROOT + "data/refonte/etape6-planche-icones.png";

// Petites tailles : le logo prend plus de place, sinon il devient illisible.
const icons = [
  // [fichier, taille, options, description]
  [ASSETS + "icon.png", 1024, { bg: BRAND.green, ratio: 0.6 }, "iOS / icone principale"],
  [ASSETS + "android-icon-foreground.png", 1024, { ratio: 0.6 }, "Android adaptive : premier plan (zone sure 66 %)"],
  [ASSETS + "android-icon-background.png", 1024, { bg: BRAND.green, ratio: 0 }, "Android adaptive : fond"],
  [ASSETS + "android-icon-monochrome.png", 1024, { ratio: 0.6, color: "#FFFFFF" }, "Android 13 : monochrome"],
  [ASSETS + "splash-icon.png", 1024, { ratio: 0.6 }, "Splash (fond vert dans app.json)"],
  [ASSETS + "notification-icon.png", 96, { ratio: 0.92, color: "#FFFFFF" }, "Notification Android"],
  [ASSETS + "favicon.png", 48, { bg: BRAND.green, ratio: 0.9 }, "Favicon de l'app web"],
  [IMG + "favicon-32.png", 32, { bg: BRAND.green, ratio: 0.92 }, "Favicon du site"],
  [IMG + "apple-touch-icon.png", 180, { bg: BRAND.green, ratio: 0.66 }, "apple-touch-icon"],
];

const out = {};
for (const [file, size, opts] of icons) {
  const buf =
    opts.ratio === 0
      ? await sharp({ create: { width: size, height: size, channels: 3, background: opts.bg } }).png().toBuffer()
      : await iconOn(size, opts);
  writeFileSync(file, buf);
  out[file] = buf;
  const meta = await sharp(buf).metadata();
  console.log(`${file.replace(ROOT, "")}  ${meta.width}x${meta.height}  alpha=${meta.hasAlpha}`);
}

// ---------------------------------------------------------------------------
// Planche de controle : chaque icone sur un damier (transparence visible),
// les masques iOS / Android appliques, et les petites tailles a taille reelle.
// ---------------------------------------------------------------------------
const W = 1800;
const H = 1180;
const layers = [];

function label(x, y, text, size = 22, color = "#14211C", weight = 600) {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  layers.push({
    input: Buffer.from(
      `<svg width="${W}" height="60" xmlns="http://www.w3.org/2000/svg"><text x="0" y="${size + 4}" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}">${esc}</text></svg>`
    ),
    left: x,
    top: y,
  });
}

async function checker(size) {
  const cell = Math.max(4, Math.round(size / 16));
  const svg = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="p" width="${cell * 2}" height="${cell * 2}" patternUnits="userSpaceOnUse"><rect width="${cell * 2}" height="${cell * 2}" fill="#8E9491"/><rect width="${cell}" height="${cell}" fill="#6F7572"/><rect x="${cell}" y="${cell}" width="${cell}" height="${cell}" fill="#6F7572"/></pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function masked(buf, size, shape) {
  const r = shape === "circle" ? size / 2 : Math.round(size * 0.2237);
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><rect width="${size}" height="${size}" rx="${r}" ry="${r}" fill="#fff"/></svg>`
  );
  return sharp(await sharp(buf).resize(size, size).png().toBuffer())
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

async function place(buf, x, y, size, { checkerBg = false, bg } = {}) {
  if (checkerBg) layers.push({ input: await checker(size), left: x, top: y });
  if (bg) layers.push({ input: await sharp({ create: { width: size, height: size, channels: 3, background: bg } }).png().toBuffer(), left: x, top: y });
  layers.push({ input: await sharp(buf).resize(size, size, { kernel: size < 64 ? "nearest" : "lanczos3" }).png().toBuffer(), left: x, top: y });
}

label(40, 24, "Muti — planche de controle des icones (etape 6)", 30, "#0B4F3F", 800);

// Ligne 1 : grandes icones, 240 px
const S = 240;
const row1 = 100;
const cols = [40, 330, 620, 910, 1200, 1490];
await place(out[ASSETS + "icon.png"], cols[0], row1, S);
label(cols[0], row1 + S + 8, "icon.png (brut)", 20);
layers.push({ input: await masked(out[ASSETS + "icon.png"], S, "squircle"), left: cols[1], top: row1 });
label(cols[1], row1 + S + 8, "masque iOS", 20);
// Adaptive Android = fond + premier plan, masque cercle
const adaptive = await sharp(out[ASSETS + "android-icon-background.png"])
  .composite([{ input: out[ASSETS + "android-icon-foreground.png"] }])
  .png()
  .toBuffer();
layers.push({ input: await masked(adaptive, S, "circle"), left: cols[2], top: row1 });
label(cols[2], row1 + S + 8, "Android adaptive", 20);
await place(out[ASSETS + "android-icon-foreground.png"], cols[3], row1, S, { checkerBg: true });
// zone sure 66 %
const safe = Math.round(S * 0.66);
layers.push({
  input: Buffer.from(
    `<svg width="${S}" height="${S}" xmlns="http://www.w3.org/2000/svg"><circle cx="${S / 2}" cy="${S / 2}" r="${safe / 2}" fill="none" stroke="#B3261E" stroke-width="2" stroke-dasharray="6 5"/></svg>`
  ),
  left: cols[3],
  top: row1,
});
label(cols[3], row1 + S + 8, "1er plan, zone sure 66 %", 20);
await place(out[ASSETS + "android-icon-monochrome.png"], cols[4], row1, S, { bg: "#3A3F3D" });
label(cols[4], row1 + S + 8, "monochrome", 20);
await place(out[ASSETS + "splash-icon.png"], cols[5], row1, S, { bg: BRAND.green });
label(cols[5], row1 + S + 8, "splash sur #0B4F3F", 20);

// Ligne 2 : transparences sur damier
const row2 = 430;
label(40, row2, "Fichiers transparents, sur damier :", 24, "#5C6B65");
await place(out[ASSETS + "splash-icon.png"], 40, row2 + 44, 200, { checkerBg: true });
label(40, row2 + 252, "splash-icon.png");
await place(out[ASSETS + "android-icon-monochrome.png"], 300, row2 + 44, 200, { checkerBg: true });
label(300, row2 + 252, "monochrome.png");
await place(out[ASSETS + "notification-icon.png"], 560, row2 + 44, 200, { checkerBg: true });
label(560, row2 + 252, "notification-icon 96 (agrandie)");

// Ligne 3 : tailles reelles
const row3 = 780;
label(40, row3, "Tailles reelles :", 24, "#5C6B65");
const real = [
  [IMG + "apple-touch-icon.png", 180, "apple-touch-icon 180"],
  [ASSETS + "notification-icon.png", 96, "notification 96"],
  [ASSETS + "favicon.png", 48, "favicon 48"],
  [IMG + "favicon-32.png", 32, "favicon-32"],
];
let x = 40;
for (const [file, size, text] of real) {
  await place(out[file], x, row3 + 50, size, file.includes("notification") ? { bg: "#3A3F3D" } : {});
  label(x, row3 + 50 + 190, text, 18);
  x += Math.max(size, 150) + 60;
}
// Notification telle qu'affichee dans la barre d'etat (24 dp ~ 24 px)
const bar = 900;
layers.push({ input: await sharp({ create: { width: 360, height: 48, channels: 3, background: "#202124" } }).png().toBuffer(), left: bar, top: row3 + 50 });
label(bar + 16, row3 + 58, "12:30", 22, "#FFFFFF", 600);
layers.push({ input: await sharp(out[ASSETS + "notification-icon.png"]).resize(24, 24).png().toBuffer(), left: bar + 100, top: row3 + 62 });
label(bar, row3 + 108, "barre d'etat Android (24 px)", 18);
// Onglet navigateur
layers.push({ input: await sharp({ create: { width: 360, height: 44, channels: 3, background: "#E8EAED" } }).png().toBuffer(), left: bar, top: row3 + 150 });
layers.push({ input: await sharp(out[IMG + "favicon-32.png"]).resize(16, 16).png().toBuffer(), left: bar + 14, top: row3 + 164 });
label(bar + 40, row3 + 158, "Muti — Prets de 30 jours…", 18, "#202124", 400);
label(bar, row3 + 202, "onglet navigateur (16 px)", 18);

mkdirSync(ROOT + "data/refonte", { recursive: true });
await sharp({ create: { width: W, height: H, channels: 3, background: BRAND.cream } })
  .composite(layers)
  .png()
  .toFile(SHEET);
console.log("planche :", SHEET.replace(ROOT, ""));
