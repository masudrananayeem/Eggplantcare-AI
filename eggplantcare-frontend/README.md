# EggplantCare AI — frontend monorepo (v9)

Web app and admin console for the BI-EDE thesis prototype (*Investigating Background Sensitivity and Cross-Domain Generalization in Eggplant Disease Classification Using Deep Learning Ensembles*, FYDP SP26D01849, Daffodil International University). Both are deployed to **Cloudflare Pages**; the API lives in the separate **eggplantcare-backend** repo.

বাংলা A–Z deploy নির্দেশনা: **[DEPLOY_GUIDE_BN.md](./DEPLOY_GUIDE_BN.md)**

| Folder | What it is |
|---|---|
| `apps/web` | Grower app (English/বাংলা): analyze a leaf (camera, photo check, active-model strip), occlusion map, history, disease guide, how it works, **About the model** (active model, thesis results, H1–H3, efficiency, project), profile |
| `apps/admin` | Admin console (`admin: true` claim): **Overview** (exact totals, service status, latest records with model) and **Models** (register, test, activate, retire, change history) |
| `packages/shared` | API client, Firebase, `thesis.ts` / `thesis.bn.ts` (classes, verified results, project info — English and Bangla), model display helpers |
| `tests` | Translation completeness, thesis content and result consistency, review flags, CSV |

## Develop

```bash
cp .env.example .env      # VITE_API_BASE_URL + Firebase web config
pnpm install
pnpm dev:web              # http://localhost:5173
pnpm dev:admin            # http://localhost:5174
pnpm test && pnpm build
```

## Cloudflare Pages (two projects from this repo)

| | web | admin |
|---|---|---|
| Build command | `pnpm --filter @eggplant/web build` | `pnpm --filter @eggplant/admin build` |
| Output directory | `apps/web/dist` | `apps/admin/dist` |
| Root directory | repo root | repo root |

Environment variables for both: `NODE_VERSION=22`, `PNPM_VERSION=9.15.0`, `VITE_API_BASE_URL`, `VITE_FIREBASE_*` (see `.env.example`). SPA routing (`_redirects`) and security headers (`_headers`) are in each app's `public/` folder.

After deploying, add both `*.pages.dev` origins to the Worker's `ALLOWED_ORIGINS` and to Firebase Authentication → Authorized domains.

## Where to edit content

- Class texts, thesis results, project/team details: `packages/shared/src/thesis.ts` and `thesis.bn.ts` (keep both in step — tests check the structure).
- Other UI strings: `apps/web/src/i18n.tsx` (every English key needs a Bangla translation; a test enforces it).
- Which model the app uses: **admin console → Models** (no code change, no redeploy).

## License

MIT for the source code (see `LICENSE`).
