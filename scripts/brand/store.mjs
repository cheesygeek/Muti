// Visuels stores : captures de l'app web + habillage, exports iOS / Android,
// et feature graphic Android.
//
//   cd scripts/brand && npm run store            # captures + habillage
//   cd scripts/brand && npm run store -- compose # habillage seul (captures existantes)
//
// Prerequis : le serveur compile (npm run build:server) et l'app web exportee
// (web-dist/) a la racine. Le script lance son propre serveur sur une base de
// demonstration jetable (data/store/), sans toucher a data/muti.db.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { ROOT, BRAND } from "./logo.mjs";
import { FONT, getBrowser, renderHtml, closeBrowser } from "./render.mjs";
import { bannerHtml } from "./og.mjs";
import { seed, addJustRepaid, ACCOUNTS, PASSWORD } from "./store-data.mjs";

const OUT = ROOT + "store/";
const CAPTURES = OUT + "captures/";
const DB_DIR = ROOT + "data/store/";
const PORT = 3010;
const BASE = `http://localhost:${PORT}`;

// Ecran capture, accroche (mot cle en or entre * *) et nom de fichier.
export const SCREENS = [
  { file: "01-accueil", title: "Un coup de pouce, *vite.*" },
  { file: "02-demande", title: "Demandez en *2 minutes.*" },
  { file: "03-preteur", title: "Prêtez, gagnez des *intérêts.*" },
  { file: "04-kyc", title: "Identité *vérifiée.*" },
  { file: "05-remboursement", title: "Remboursé. *Simple.*" },
];

// iPhone 6,9" : 430 x 932 points, @3x.
const PHONE = { width: 430, height: 932, scale: 3 };

// ---------------------------------------------------------------------------
// Captures
// ---------------------------------------------------------------------------
async function startServer() {
  rmSync(DB_DIR, { recursive: true, force: true });
  mkdirSync(DB_DIR, { recursive: true });
  const dbPath = DB_DIR + "store.db";
  const env = { ...process.env, DB_PATH: dbPath, PORT: String(PORT), NODE_ENV: "production" };
  // Aucun service externe : pas de cle Wave, Resend ni Twilio.
  for (const k of ["WAVE_API_KEY", "RESEND_API_KEY", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "JWT_SECRET"]) delete env[k];
  const proc = spawn("node", ["dist/index.js"], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  proc.stdout.on("data", (d) => (log += d));
  proc.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE + "/app/login")).ok) return { proc, dbPath };
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill();
  throw new Error("Le serveur de demo ne demarre pas :\n" + log);
}

async function session(email) {
  const res = await fetch(BASE + "/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Connexion impossible pour ${email} : ${res.status}`);
  return res.json();
}

async function openAs(email, path, { before } = {}) {
  const s = await session(email);
  const b = await getBrowser();
  const ctx = await b.newContext({
    viewport: { width: PHONE.width, height: PHONE.height },
    deviceScaleFactor: PHONE.scale,
    isMobile: true,
    hasTouch: true,
    locale: "fr-FR",
    reducedMotion: "no-preference",
  });
  await ctx.addInitScript(
    ([a, r, e, extra]) => {
      localStorage.setItem("muti_access_token", a);
      localStorage.setItem("muti_refresh_token", r);
      localStorage.setItem("muti_access_expires_at", e);
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
    },
    [s.accessToken, s.refreshToken, String(s.accessTokenExpiresAt), before ?? {}]
  );
  const page = await ctx.newPage();
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  // Pas d'anneau de focus du navigateur sur les captures (absent sur telephone).
  await page.addStyleTag({ content: "*:focus, *:focus-visible { outline: none !important; }" });
  return { page, ctx };
}

async function shoot(page, file) {
  // Laisse finir les animations d'entree.
  await page.waitForTimeout(1800);
  const text = await page.evaluate(() => document.body.innerText);
  if (/simulation|mode test/i.test(text)) throw new Error(`${file} : texte de simulation visible`);
  await page.screenshot({ path: CAPTURES + file + ".png" });
  console.log("capture", file);
}

async function capture() {
  if (!existsSync(ROOT + "web-dist/index.html")) throw new Error("web-dist/ manquant : exportez l'app web d'abord.");
  mkdirSync(CAPTURES, { recursive: true });
  const { proc, dbPath } = await startServer();
  try {
    const ids = seed(dbPath);

    // 1. Accueil emprunteur : montant disponible en heros.
    let { page, ctx } = await openAs(ACCOUNTS.borrower.email, "/app/home");
    await page.getByText("Demander un prêt").first().waitFor();
    await shoot(page, "01-accueil");
    await ctx.close();

    // 2. Demande de pret, montant saisi.
    ({ page, ctx } = await openAs(ACCOUNTS.borrower.email, "/app/loan-request"));
    const input = page.getByLabel("Montant souhaité en FCFA");
    await input.waitFor();
    await input.click();
    await input.pressSequentially("50000", { delay: 40 });
    await input.blur();
    await shoot(page, "02-demande");
    await ctx.close();

    // 3. Espace preteur.
    ({ page, ctx } = await openAs(ACCOUNTS.lender.email, "/app/lender"));
    await page.getByText("Demandes à financer").first().waitFor();
    await shoot(page, "03-preteur");
    await ctx.close();

    // 4. Verification d'identite.
    ({ page, ctx } = await openAs(ACCOUNTS.kyc.email, "/app/kyc"));
    await page.getByText("Vérifiez votre identité").first().waitFor();
    await shoot(page, "04-kyc");
    await ctx.close();

    // 5. Succes du remboursement : pret tout juste rembourse + note laissee par
    // l'app au lancement du paiement (voir mobile/src/successMoment.ts).
    const { loanId, due } = addJustRepaid(dbPath, ids.borrower, ids.lender, 60_000);
    const note = JSON.stringify({ kind: "repayment", loanId, amount: due, at: Date.now() });
    ({ page, ctx } = await openAs(ACCOUNTS.borrower.email, "/app/home", { before: { muti_pending_success: note } }));
    await page.getByText("Remboursement confirmé").first().waitFor();
    await shoot(page, "05-remboursement");
    await ctx.close();
  } finally {
    proc.kill();
  }
}

// ---------------------------------------------------------------------------
// Habillage
// ---------------------------------------------------------------------------
function titleHtml(t) {
  return t.replace(/\*(.+?)\*/g, '<em>$1</em>');
}

// Couleur du haut de la capture, pour la barre d'etat du cadre.
async function topColor(png) {
  const sharp = (await import("sharp")).default;
  const { data } = await sharp(png).extract({ left: 0, top: 0, width: 4, height: 4 }).raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = data;
  return { css: `rgb(${r},${g},${b})`, dark: 0.299 * r + 0.587 * g + 0.114 * b < 140 };
}

// w x h : taille CSS du visuel (rendu a l'echelle 3).
// phoneW : largeur du telephone ; il deborde en bas du visuel.
async function storeHtml(screen, { w, h, phoneW, titleSize, top }) {
  const png = readFileSync(CAPTURES + screen.file + ".png");
  const img = "data:image/png;base64," + png.toString("base64");
  const bar = await topColor(png);
  const ink = bar.dark ? "#fff" : "#14211C";
  const bezel = Math.round(phoneW * 0.032);
  const screenW = phoneW - 2 * bezel;
  const statusH = Math.round(screenW * 0.11);
  const radius = Math.round(phoneW * 0.14);
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin: 0; box-sizing: border-box; }
  html, body { width: ${w}px; height: ${h}px; background: ${BRAND.green}; overflow: hidden; }
  body { font-family: ${FONT}; -webkit-font-smoothing: antialiased; position: relative; }
  h1 { position: absolute; left: ${w * 0.08}px; right: ${w * 0.08}px; top: ${top}px;
       color: #fff; font-weight: 800; font-size: ${titleSize}px; line-height: 1.02;
       letter-spacing: -0.035em; text-align: center; }
  h1 em { font-style: normal; color: ${BRAND.gold}; white-space: nowrap; }
  .phone { position: absolute; left: 50%; transform: translateX(-50%);
           top: ${top + titleSize * 2.3}px; width: ${phoneW}px;
           padding: ${bezel}px; padding-bottom: 0; background: #0A0F0D;
           border-radius: ${radius}px ${radius}px 0 0;
           box-shadow: 0 0 0 ${Math.max(1, phoneW * 0.006)}px #2B3531, 0 ${w * 0.04}px ${w * 0.1}px rgba(0,0,0,.35); }
  .screen { width: ${screenW}px; border-radius: ${radius - bezel}px ${radius - bezel}px 0 0; overflow: hidden; background: ${bar.css}; position: relative; }
  .status { height: ${statusH}px; display: flex; align-items: center; justify-content: space-between;
            padding: ${statusH * 0.18}px ${screenW * 0.09}px 0; color: ${ink};
            font: 600 ${statusH * 0.36}px ${FONT}; }
  .island { position: absolute; top: ${statusH * 0.2}px; left: 50%; transform: translateX(-50%);
            width: ${screenW * 0.29}px; height: ${statusH * 0.6}px; border-radius: 999px; background: #000; }
  .icons { display: flex; gap: ${statusH * 0.12}px; align-items: center; }
  .icons i { display: block; background: currentColor; border-radius: 1.5px; }
  .screen img { display: block; width: 100%; }
  </style></head><body>
  <h1>${titleHtml(screen.title)}</h1>
  <div class="phone"><div class="screen">
    <div class="status"><span>9:41</span><span class="icons">
      <i style="width:${statusH * 0.08}px;height:${statusH * 0.16}px"></i>
      <i style="width:${statusH * 0.08}px;height:${statusH * 0.22}px"></i>
      <i style="width:${statusH * 0.08}px;height:${statusH * 0.28}px"></i>
      <i style="width:${statusH * 0.08}px;height:${statusH * 0.34}px"></i>
      <i style="width:${statusH * 0.58}px;height:${statusH * 0.3}px;margin-left:${statusH * 0.1}px;border-radius:${statusH * 0.08}px"></i>
    </span></div>
    <div class="island"></div>
    <img src="${img}" alt="">
  </div></div>
  </body></html>`;
}

const FORMATS = {
  // 1290 x 2796 (iPhone 6,9")
  ios: { w: 430, h: 932, phoneW: 356, titleSize: 48, top: 64 },
  // 1080 x 1920 (Android, 9:16)
  android: { w: 360, h: 640, phoneW: 276, titleSize: 36, top: 36 },
};

async function compose() {
  mkdirSync(OUT, { recursive: true });
  for (const screen of SCREENS) {
    for (const [name, f] of Object.entries(FORMATS)) {
      const buf = await renderHtml(await storeHtml(screen, f), { width: f.w, height: f.h, scale: 3 });
      writeFileSync(OUT + `${screen.file}-${name}.png`, buf);
      console.log("visuel", `${screen.file}-${name}.png`);
    }
  }
  // Feature graphic Google Play : 1024 x 500, meme style que l'image OG.
  writeFileSync(OUT + "feature-graphic-android.png", await renderHtml(await bannerHtml(1024, 500), { width: 1024, height: 500 }));
  console.log("visuel feature-graphic-android.png");
}

try {
  if (process.argv[2] !== "compose") await capture();
  await compose();
} finally {
  await closeBrowser();
}
