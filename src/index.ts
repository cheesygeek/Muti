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

// Site web Muti : export statique de l'app Expo (mobile/, `npm run build:web`).
// Il partage le code de l'app iOS/Android. Absent en dev tant qu'il n'est pas
// construit : "/" retombe alors sur le chat de simulation WhatsApp.
const webDist = join(__dirname, "..", "web-dist");
const hasWebApp = existsSync(join(webDist, "index.html"));
if (hasWebApp) {
  app.use(express.static(webDist));
}

app.use(express.static(join(__dirname, "..", "public")));

app.use("/api/chat", chatRouter);
app.use("/api/admin", adminRouter);
app.use("/api/dev", devRouter);
app.use("/webhook/whatsapp", whatsappRouter);
app.use("/api/mobile/auth", mobileAuthRouter);
app.use("/api/mobile", mobileApiRouter);

// Application a page unique : toute autre URL GET (ex: /login, /home) renvoie
// index.html, le routeur cote client prend le relais. Doit rester apres les
// routes API/webhook pour ne pas les masquer.
app.get(/^\/(?!api\/|webhook\/).*/, (req, res, next) => {
  if (!req.accepts("html")) return next();
  if (hasWebApp) return res.sendFile(join(webDist, "index.html"));
  if (req.path === "/") return res.sendFile(join(__dirname, "..", "public", "chat.html"));
  next();
});

startLateLoanCheckJob();
startLoanReminderJob();

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
app.listen(port, () => {
  console.log(`Muti prototype en ecoute sur http://localhost:${port}`);
});
