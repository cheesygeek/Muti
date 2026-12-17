# Visuels de marque Muti

Tous les visuels sont générés par script à partir de `branding/muti-logo.png`
(jamais modifié) et de la palette de `mobile/src/theme.ts`.

```bash
cd scripts/brand
npm install
npm run icons   # icônes app + site, planche de contrôle dans data/refonte/
npm run og      # public/img/og-muti.png (partage social)
npm run store   # store/ : captures de l'app + visuels iOS / Android + feature graphic
```

- `logo.mjs` : détourage du logo (le fond dégradé connu est soustrait pixel par pixel).
- `render.mjs` : rendu HTML → PNG avec le Chrome installé (playwright-core).
- `store.mjs` : demande `npm run build:server` et l'app web exportée (`web-dist/`).
  Il lance son propre serveur sur une base jetable (`data/store/`) remplie par
  `store-data.mjs` avec des personnes fictives (e-mails @example.com).
  `npm run store -- compose` refait l'habillage sans recapturer.
