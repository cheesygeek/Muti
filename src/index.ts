import express from "express";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import { migrate } from "./db/migrate.js";
import { chatRouter } from "./routes/chat.js";
import { adminRouter } from "./routes/admin.js";
import { devRouter } from "./routes/dev.js";
import { whatsappRouter } from "./routes/whatsappWebhook.js";
import { mobileAuthRouter } from "./routes/mobileAuth.js";
import { mobileApiRouter } from "./routes/mobileApi.js";
import { adminAuth } from "./middleware/adminAuth.js";
import { startLateLoanCheckJob } from "./jobs/lateLoanCheck.js";
import { startLoanReminderJob } from "./jobs/loanReminderJob.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

migrate();

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Doit etre monte avant express.static pour proteger /admin.html : sinon les
// fichiers statiques repondraient avant que ce middleware ne s'execute.
app.use(["/admin.html", "/api/admin"], adminAuth);

// Page d'accueil Muti (statique) sur "/", declaree avant express.static.
const publicDir = join(__dirname, "..", "public");
app.get("/", (_req, res) => {
  res.sendFile(join(publicDir, "landing.html"));
});

// App web Muti : export statique de l'app Expo (mobile/, `npm run build:web`),
// servie sous /app (experiments.baseUrl dans mobile/app.json). Elle partage le
// code des apps iOS/Android. Absente en dev tant qu'elle n'est pas construite.
const webDist = join(__dirname, "..", "web-dist");
const hasWebApp = existsSync(join(webDist, "index.html"));
if (hasWebApp) {
  app.use("/app", express.static(webDist));
}

app.use(express.static(publicDir));

app.use("/api/chat", chatRouter);
app.use("/api/admin", adminRouter);
app.use("/api/dev", devRouter);
app.use("/webhook/whatsapp", whatsappRouter);
app.use("/api/mobile/auth", mobileAuthRouter);
app.use("/api/mobile", mobileApiRouter);

// Application a page unique sous /app : toute URL /app/... (ex: /app/login)
// renvoie index.html, le routeur cote client prend le relais. Sans build web,
// on renvoie vers le chat de simulation.
app.get(/^\/app(\/.*)?$/, (_req, res) => {
  if (hasWebApp) return res.sendFile(join(webDist, "index.html"));
  res.redirect("/chat.html");
});

startLateLoanCheckJob();
startLoanReminderJob();

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
app.listen(port, () => {
  console.log(`Muti prototype en ecoute sur http://localhost:${port}`);
});
