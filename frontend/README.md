# Frontend workspace

From this directory:
- `pnpm install`
- `pnpm dev:web` → user app at localhost:5173
- `pnpm dev:admin` → admin app at localhost:5174
- `pnpm build` → type-check and build both apps

The `.env` file belongs in this `frontend/` directory, not inside `apps/web` or `apps/admin`.

Everything that must match the BI-EDE protocol (class names/order, out-of-scope list, photo instructions, model card text) lives in **`packages/shared/src/thesis.ts`**. Edit it there, not in individual pages.
