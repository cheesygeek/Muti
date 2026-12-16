# Muti — Prototype

Depot : [github.com/cheesygeek/Muti](https://github.com/cheesygeek/Muti)

Plateforme de micro-credit entre particuliers (Cote d'Ivoire, XOF) : les emprunteurs
demandent un pret de 30 jours (10 000 a 100 000 XOF), les preteurs les financent, la
plateforme prend des frais et fait office de marketplace + broker.

Muti existe sur trois canaux, tous branches sur le meme serveur et la meme API
(emprunteurs **et** preteurs y ont chacun leur espace) :

| Canal | Dossier | Comment |
|---|---|---|
| **Site web** | `public/landing.html` + `mobile/` (export web) | page d'accueil sur `/`, app sur `/app` |
| **App iOS** | `mobile/` | Expo / EAS Build |
| **App Android** | `mobile/` | Expo / EAS Build |

Le site web et les apps iOS/Android partagent **le meme code** (Expo + React
Native Web, dossier [mobile/](mobile/)).

Les notifications (rappels d'echeance, pret finance, pret rembourse) passent par
des **SMS Twilio**, des **notifications push** (Expo) et une **alerte dans l'app** —
voir [Rappel automatique avant echeance](#rappel-automatique-avant-echeance).

## Lancer le projet

Prerequis : Node.js 20+.

```bash
npm install
npm run dev
```

Le serveur demarre sur `http://localhost:3000` :

- `/` — page d'accueil Muti ([public/landing.html](public/landing.html) : simulateur de pret,
  fonctionnement, transparence, FAQ)
- `/app` — app web Muti (connexion, inscription emprunteur ou preteur, prets, financements) : export web de l'app Expo, voir
  [Site web et apps mobiles](#site-web-et-apps-mobiles) ; sans build web, `/app` renvoie vers la page d'accueil
- `/admin.html` — vue de suivi du pilote (utilisateurs, prets, frais collectes),
  protegee par `ADMIN_USERNAME` / `ADMIN_PASSWORD` (a definir dans `.env`, sinon
  impossible de s'y connecter meme en local)

La base de donnees SQLite est creee automatiquement dans `data/muti.db` au
premier lancement, les justificatifs KYC recus dans `data/kyc-uploads/`.

## Structure

```
src/
  db/          schema SQL, connexion SQLite, requetes par entite
  config/      regles de pret (fixes), frais (placeholders a valider), config Twilio
  lib/         utilitaires (normalisation des numeros de telephone, format XOF)
  notifications/ envoi de SMS (Twilio) et de notifications push (Expo)
  storage/     stockage des documents KYC
  services/    logique metier : demande de pret, financement, remboursement, retards
  routes/      endpoints Express (API mobile/web, authentification, admin, dev)
  jobs/        verification periodique des prets en retard
public/        page d'accueil (landing.html) + dashboard admin
mobile/        app Expo : iOS, Android et site web (export dans web-dist/)
```

## Points d'attention

- **Frais** ([src/config/fees.ts](src/config/fees.ts)) : pourcentages placeholder,
  non issus du document produit (qui ne fixe aucun taux). A valider avant tout
  pilote avec de vrais montants.
- **KYC** : demande desormais de vrais documents (photo ou PDF, jamais de texte).
  Emprunteur : piece d'identite **et** contrat de travail (deux fichiers).
  Preteur : piece d'identite seule. Stockes sur le
  disque (`data/kyc-uploads/`, jamais commite — voir `.gitignore`) et consultables
  depuis l'admin (liens "ID" / "Contrat" separes). Formats acceptes :
  JPEG/PNG/WebP/PDF, 10 Mo max (voir [src/storage/kycStorage.ts](src/storage/kycStorage.ts)).
  Le statut reste auto-verifie a la reception des fichiers : **aucune verification
  humaine du contenu**, ce n'est qu'une collecte de documents, pas un vrai controle KYC.
- **Notifications** : le SMS necessite un expediteur Twilio (`TWILIO_SMS_FROM` ou
  `TWILIO_MESSAGING_SERVICE_SID`) ; en Cote d'Ivoire, verifier les regles locales
  d'enregistrement des expediteurs SMS avant le lancement. Le push exige un build
  EAS (`eas init` pour renseigner l'identifiant de projet) — il ne fonctionne pas
  dans Expo Go sur Android ni sur le web.
- **Donnees historiques** : les tables `bot_sessions` et `chat_messages` de l'ancien
  canal WhatsApp ne sont plus utilisees ; elles ne sont pas supprimees des bases
  existantes (aucune perte de donnees), le nouveau schema ne les cree plus.

## Site web et apps mobiles

Tout est dans [mobile/](mobile/) (Expo SDK 57, Expo Router). Compte par e-mail + mot de
passe (comme Bara-kah), puis envoi des documents KYC, en tant qu'emprunteur ou preteur :
emprunteur = demande de pret et remboursement ; preteur = demandes ouvertes,
financement et suivi des prets finances.

```bash
# App web : construite dans web-dist/ puis servie par le serveur sur /app
npm run build:web
npm run build:server && npm start        # http://localhost:3000

# Apps iOS / Android en developpement (Expo Go ou simulateur)
cd mobile && npm ci && npx expo start    # puis i (iOS) ou a (Android)
```

`npm run build` (utilise par Railway) compile le serveur **et** le site web ;
le site appelle l'API sur sa propre origine. Les apps natives appellent l'URL
definie dans `mobile/app.json` (`extra.apiBaseUrl`).

**Builds de store (iOS / Android)** — via [EAS Build](https://docs.expo.dev/build/setup/)
(config dans [mobile/eas.json](mobile/eas.json)) :

```bash
npm install --global eas-cli && eas login
cd mobile
eas build --platform all --profile preview      # builds de test (APK Android, iOS interne)
eas build --platform all --profile production   # builds pour les stores
eas submit --platform all
```

Prerequis : compte Expo, Apple Developer Program (99 $/an) et Google Play Console
(25 $ une fois). Identifiants d'app : `com.muti.app` (iOS `bundleIdentifier` et
Android `package`, dans `mobile/app.json`) — **a verifier/changer avant la
premiere publication**, ils sont definitifs une fois l'app sur les stores.

## Tester le parcours de retard sans attendre 30 jours

Des endpoints dev (non proteges) permettent de forcer le passage en retard. Ils
n'existent que si le serveur est lance avec `NODE_ENV=development` (ex.
`NODE_ENV=development npm run dev`) ; en production ils repondent 404.

```bash
# Antidater l'echeance d'un pret
curl -X POST http://localhost:3000/api/dev/loans/<ID>/backdate -H "Content-Type: application/json" -d '{"daysAgo":1}'

# Declencher le controle de retard immediatement
curl -X POST http://localhost:3000/api/dev/run-late-check
```

## Connexion et comptes

Meme principe que Bara-kah : **e-mail + mot de passe** (12 caracteres minimum), plus
prenom, nom, numero de telephone (rappels SMS, non verifie) et profil emprunteur ou
preteur. Dans [src/routes/auth.ts](src/routes/auth.ts) :

- inscription, connexion, deconnexion, mot de passe oublie / reinitialisation par
  e-mail (lien valable 1 h), changement de mot de passe, confirmation d'e-mail
  (lien valable 24 h, non bloquante : simple bandeau tant qu'elle n'est pas faite) ;
- session = jeton d'acces JWT de 2 h + jeton de rafraichissement de 30 jours,
  a rotation (un jeton rejoue revoque toute la session) ; mots de passe hashes
  (bcrypt), jetons e-mail stockes sous forme de hash ; limitation de debit par IP ;
- apres l'inscription, l'utilisateur envoie ses documents KYC
  (`POST /api/mobile/kyc`) ; demander ou financer un pret exige ce dossier ;
- e-mails envoyes via **Resend** depuis `noreply@muti-pay.com` : creer un compte
  Resend, y ajouter le domaine `muti-pay.com` (entrees DNS a creer chez GoDaddy)
  puis definir `RESEND_API_KEY` sur Railway. Sans cle, le contenu des e-mails est
  ecrit dans les logs du serveur ;
- `JWT_SECRET` (32 caracteres minimum) est optionnel : sans lui, un secret aleatoire
  est genere une fois et conserve a cote de la base (`jwt-secret`, sur le volume).

**Anciens comptes** : ceux crees avant ce changement (numero de telephone seul) n'ont
ni e-mail ni mot de passe et ne peuvent plus se connecter. Au demarrage, leur numero
est mis de cote (`legacy:<id>:<numero>`) pour pouvoir etre reutilise ; rien n'est
supprime (prets, documents, historique restent visibles dans l'admin).

## Paiements Wave

L'argent circule par [Wave](https://docs.wave.com) (Checkout API pour encaisser, Payout API pour verser) :

| Etape | Qui paie | Ce qui se passe une fois le paiement confirme |
|---|---|---|
| Financement | le preteur paie le montant du pret | le pret est finance, Muti **verse** le montant a l'emprunteur |
| Remboursement | l'emprunteur paie capital + interets | le pret est solde, Muti **reverse** capital + 50 % de l'interet au preteur |

Les 30 % + 20 % restants de l'interet (marge Muti et fonds de reserve) restent chez Muti ; les frais Wave (cote Muti) en sont deduits.

- **Mode test (defaut).** Sans `WAVE_API_KEY`, un faux Wave integre est utilise : meme code, memes etapes, mais la page de paiement (`/mock-wave/...`) est une simulation, avec un bouton « Simuler un echec ». Aucun argent reel. Pour tester l'echec d'un versement, utiliser un emprunteur dont le numero se termine par `0666`. L'etat du faux Wave est en memoire (perdu au redemarrage).
- **Vrai Wave.** Ouvrir un compte Wave Business, creer une cle d'API (Developer > API keys), la mettre dans `WAVE_API_KEY` sur Railway. Si la signature des requetes est activee sur la cle, ajouter `WAVE_SIGNING_SECRET`. La liste blanche d'adresses IP du portail Wave n'est pas compatible avec l'IP variable de Railway : ne pas l'activer, ou prevoir une IP sortante fixe.
- **Confirmation.** Wave ne documente pas de webhook : le serveur interroge Wave quand l'utilisateur revient dans l'app, et toutes les minutes en tache de fond (`src/jobs/paymentReconcileJob.ts`). Chaque etape est idempotente (reference unique + cle d'idempotence Wave) : pas de double versement.
- **Reservation.** Pendant qu'un preteur paie (session Wave : 30 minutes), la demande est reservee ; il peut reprendre ou annuler son paiement. Si une demande est financee par un autre preteur malgre tout, le paiement en trop est rembourse via Wave.
- **Versement a l'emprunteur impossible** (numero invalide, compte bloque...) : le pret est annule et le preteur rembourse automatiquement. **Reversement au preteur en echec** : rien d'automatique, une ligne `[ALERTE]` apparait dans les logs Railway et le paiement est en statut `failed` dans la table `payments` : a traiter a la main. La page `/admin.html` liste les paiements Wave et met en evidence ceux a traiter.
- Tables et code : `payments` (schema.sql), `src/services/paymentService.ts`, `src/wave/` (client reel, faux Wave), `src/routes/mockWave.ts`.

**Avant l'argent reel**, a traiter : le numero de telephone n'est pas verifie a l'inscription (un versement irait au numero saisi) ; le cadre reglementaire BCEAO de l'activite ; les frais et plafonds Wave a confirmer avec Wave ; une vraie ecriture de rapprochement comptable.

## Rappel automatique avant echeance

Un job ([src/jobs/loanReminderJob.ts](src/jobs/loanReminderJob.ts), verifie toutes
les heures) previent les emprunteurs dont le pret arrive a echeance dans les
`REMINDER_DAYS_BEFORE_DUE` jours ([src/config/loanRules.ts](src/config/loanRules.ts),
2 jours par defaut), par trois canaux :

1. **Notification push** (app iOS/Android, si les notifications sont autorisees) ;
2. **SMS Twilio** (si `TWILIO_SMS_FROM` ou `TWILIO_MESSAGING_SERVICE_SID` est defini) ;
3. **Alerte dans l'app et sur le site** : un bandeau s'affiche sur l'accueil
   emprunteur pour tout pret en retard ou echeant sous 2 jours (calcule cote client).

Un pret est marque rappele (`reminder_sent_at`) des qu'au moins un canal serveur a
livre le message ; si aucun n'est disponible ou si tout echoue, le controle suivant
retente. Les preteurs recoivent aussi une notification push lorsque leur pret est
rembourse, et les emprunteurs lorsque leur demande est financee.

Pour tester sans attendre :

```bash
# Antidater l'echeance d'un pret pour la rapprocher (valeur negative = dans le futur)
curl -X POST http://localhost:3000/api/dev/loans/<ID>/backdate -H "Content-Type: application/json" -d '{"daysAgo":-1}'

# Declencher le controle de rappel immediatement
curl -X POST http://localhost:3000/api/dev/run-reminder-check
```

## Deploiement Railway

1. Sur [railway.app](https://railway.app) : **New Project → Deploy from GitHub repo**,
   choisir `cheesygeek/Muti`.
2. Ajouter un **Volume** au service, monte sur `/data` (persistance de la base
   SQLite et des documents KYC entre les redeploiements).
3. Variables d'environnement du service :
   - `DB_PATH=/data/muti.db`
   - `RESEND_API_KEY` (e-mails de verification et de mot de passe oublie) et, si
     besoin, `EMAIL_FROM` ; `JWT_SECRET` optionnel (voir [Connexion et comptes](#connexion-et-comptes))
   - `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` et `TWILIO_SMS_FROM` ou
     `TWILIO_MESSAGING_SERVICE_SID` (SMS de rappel, optionnel)
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD` (protegent `/admin.html`, qui donne acces
     a de vrais documents d'identite)
   - `PORT` : injecte automatiquement par Railway.
4. Railway detecte `npm run build` puis `npm start` (Nixpacks).

Les anciennes variables `TWILIO_WHATSAPP_FROM`, `PUBLIC_BASE_URL` et
`TWILIO_VERIFY_SERVICE_SID` ne sont plus utilisees et peuvent etre supprimees ; le webhook WhatsApp configure dans la Console
Twilio (Sandbox) peut etre retire.

## Logo

> **Renommage Soutraly → Muti** : le code, l'UI et le logo
> (monogramme « M ») sont renommes. Le site est servi sur **https://www.muti-pay.com**
> (domaine GoDaddy, CNAME `www` vers Railway ; `muti-pay.com` redirige vers `www`) ;
> l'ancienne adresse `soutraly-production.up.railway.app` reste active en parallele.
> Le depot GitHub (`cheesygeek/Muti`) et le service Railway (`Muti`) sont renommes ;
> le volume Railway `soutraly-volume` garde son ancien nom a dessein.
> Sur un deploiement existant, la variable `DB_PATH=/data/soutraly.db` continue de
> fonctionner ; seul le defaut local est devenu `./data/muti.db`.

Le logo est dans [branding/muti-logo.png](branding/muti-logo.png) (1280×1280,
source editable dans [branding/logo-source.html](branding/logo-source.html), regenerable
via Chrome headless : `Google Chrome --headless=new --screenshot=out.png --window-size=640,640 --force-device-scale-factor=2 file://.../logo-source.html`).

## Scripts

- `npm run dev` — serveur de developpement avec rechargement automatique
- `npm run build` — compile le serveur vers `dist/` (copie aussi `schema.sql`) puis construit le site web (`web-dist/`)
- `npm run build:server` / `npm run build:web` — chacune des deux etapes separement
- `npm start` — lance la version compilee
