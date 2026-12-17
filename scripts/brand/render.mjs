// Rendu HTML -> PNG avec le Chrome installe sur la machine (playwright-core).
// Les visuels sont ecrits en HTML/CSS : plus simple a retoucher qu'un dessin
// pixel par pixel, et la typo est celle du site.
import { chromium } from "playwright-core";
import { logoPng } from "./logo.mjs";

// Pile typo de public/css/landing.css.
export const FONT =
  'ui-rounded, "SF Pro Rounded", "Avenir Next", "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';

let browser = null;
export async function getBrowser() {
  if (!browser) browser = await chromium.launch({ channel: "chrome" });
  return browser;
}
export async function closeBrowser() {
  if (browser) await browser.close();
  browser = null;
}

// Logo detoure en data URI, pour l'inclure dans le HTML.
export async function logoDataUri(size = 512, opts) {
  return "data:image/png;base64," + (await logoPng(size, opts)).toString("base64");
}

// Rend `html` (document complet) a width x height CSS px, avec un facteur
// d'echelle, et renvoie le PNG.
export async function renderHtml(html, { width, height, scale = 1 }) {
  const b = await getBrowser();
  const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const buf = await page.screenshot({ type: "png", omitBackground: false });
  await page.close();
  return buf;
}
