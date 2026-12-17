// Image de partage social de la landing (og:image / twitter:image).
//   cd scripts/brand && npm run og
// La "feature graphic" Android (1024 x 500) reprend la meme mise en page :
// voir bannerHtml(), appelee depuis store.mjs.
import { writeFileSync } from "node:fs";
import { ROOT, BRAND } from "./logo.mjs";
import { FONT, renderHtml, logoDataUri, closeBrowser } from "./render.mjs";

// w x h : taille CSS. Les tailles de texte suivent la largeur.
export async function bannerHtml(w, h) {
  const logo = await logoDataUri(512);
  const u = w / 1200;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin: 0; box-sizing: border-box; }
  html, body { width: ${w}px; height: ${h}px; background: ${BRAND.green}; overflow: hidden; }
  body { font-family: ${FONT}; color: #fff; -webkit-font-smoothing: antialiased;
         padding: ${72 * u}px ${80 * u}px; display: flex; flex-direction: column; position: relative; }
  .brand { display: flex; align-items: center; gap: ${18 * u}px; margin-bottom: ${28 * u}px; }
  .brand img { width: ${76 * u}px; height: ${76 * u}px; }
  .brand span { color: ${BRAND.gold}; font-weight: 800; font-size: ${52 * u}px; letter-spacing: -0.03em; }
  h1 { margin-top: auto; font-weight: 800; font-size: ${108 * u}px; line-height: 0.98; letter-spacing: -0.035em; }
  .label { margin-top: ${34 * u}px; font-weight: 600; font-size: ${22 * u}px; letter-spacing: 0.12em;
           text-transform: uppercase; color: ${BRAND.gold}; }
  /* Logo en filigrane a droite, coupe par le bord */
  .mark { position: absolute; right: ${-150 * u}px; top: 50%; transform: translateY(-50%);
          width: ${620 * u}px; height: ${620 * u}px; opacity: 0.14; }
  </style></head><body>
  <img class="mark" src="${logo}" alt="">
  <div class="brand"><img src="${logo}" alt=""><span>Muti</span></div>
  <h1>Empruntez.<br>Prêtez.<br>Remboursez.</h1>
  <div class="label">Micro-crédit entre particuliers</div>
  </body></html>`;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const out = ROOT + "public/img/og-muti.png";
  writeFileSync(out, await renderHtml(await bannerHtml(1200, 630), { width: 1200, height: 630 }));
  await closeBrowser();
  console.log(out.replace(ROOT, ""));
}
