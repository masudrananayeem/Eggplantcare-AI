# Deployment checklist

## Firebase
- Enable Email/Password sign-in.
- Create Firestore.
- Configure Storage if images should be retained.
- Deploy `firebase/firestore.rules` and `firebase/storage.rules`.
- Create the initial admin using Firebase Admin SDK custom claims (`admin: true`) or your trusted verification adapter's server-side role lookup.

## Cloudflare Worker
- Set `FIREBASE_PROJECT_ID`.
- Set `FIREBASE_AUTH_VERIFY_URL` to your trusted Firebase Admin token verifier.
- Set `FIREBASE_AUTH_VERIFY_TOKEN` as a secret.
- Set `AI_INFERENCE_URL` only after your model endpoint is ready.
- Set `AI_INFERENCE_TOKEN` if required.
- Update `ALLOWED_ORIGINS` with exact Pages URLs.
- Deploy with `npm run deploy`.

## Cloudflare Pages
Create two Pages projects:
- Web: root directory `frontend`, build command `pnpm --filter @eggplant/web build`, output `apps/web/dist`.
- Admin: root directory `frontend`, build command `pnpm --filter @eggplant/admin build`, output `apps/admin/dist`.

Set the same Firebase config and Worker API base URL in each Pages project's environment variables.

## Production hardening still required
- Add Firestore persistence to Worker or use authenticated client writes with strict rules.
- Add rate limiting and abuse protection.
- Add signed image upload flow for large-scale use.
- Add audit logs and admin role management.
- Add tests and monitoring.
