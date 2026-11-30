# EggplantCare AI (v8) — ধাপে ধাপে চালানোর নির্দেশনা

এই project-এর চারটি অংশ:

| অংশ | কোথায় | কী করে |
|---|---|---|
| Web app (farmer/user) | `frontend/apps/web` | ছবি upload, ফলাফল, history, disease guide, model card |
| Admin app | `frontend/apps/admin` | মোট user/scan, class-wise count, model status |
| Backend API | `backend` (Cloudflare Worker) | login যাচাই, Storage থেকে ছবি পড়া, model ডাকা, Firestore-এ record লেখা |
| Model server | `inference-service` (Python) | তোমার ৩টি frozen model (ONNX) চালিয়ে probability average করে |

শুধু UI দেখতে Firebase বা model লাগবে না। Login, scan, history-র জন্য Firebase + Worker লাগবে। আসল prediction-এর জন্য Kaggle থেকে export করা frozen model bundle লাগবে।

---

## ১. প্রয়োজনীয় software
- Node.js 20+ এবং pnpm: `npm install -g pnpm`
- Python 3.10+ (model server-এর জন্য)
- VS Code (recommended)

## ২. শুধু UI চালাও (৫ মিনিট)
```bash
cd frontend
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
pnpm install
pnpm dev:web                  # http://localhost:5173
```
নতুন terminal-এ admin:
```bash
cd frontend
pnpm dev:admin                # http://localhost:5174
```
উপরে ডান কোণায় status দেখাবে: “API offline” (Worker চালু না থাকলে) বা “Model not connected”। এটা স্বাভাবিক — app কখনো ভুয়া result দেখায় না।

## ৩. Dummy model দিয়ে পুরো pipeline test (optional কিন্তু recommended)
**সতর্কতা:** dummy model-এর output অর্থহীন; শুধু প্রমাণ করে যে সব অংশ ঠিকভাবে জোড়া লাগছে। App-এ লাল “Test model” warning দেখাবে।

Terminal ১ — model server:
```bash
cd inference-service
pip install -r requirements-dev.txt
python tools/make_dummy_bundle.py bundle-dummy
```
macOS/Linux:
```bash
MODEL_BUNDLE_DIR=bundle-dummy ALLOW_DUMMY_BUNDLE=1 INFERENCE_TOKEN=localtoken uvicorn app.main:app --port 7860
```
Windows PowerShell:
```powershell
$env:MODEL_BUNDLE_DIR="bundle-dummy"; $env:ALLOW_DUMMY_BUNDLE="1"; $env:INFERENCE_TOKEN="localtoken"
uvicorn app.main:app --port 7860
```

Terminal ২ — Worker:
```bash
cd backend
npm install
cp .dev.vars.example .dev.vars
```
`.dev.vars`-এ লেখো:
```env
AI_INFERENCE_URL=http://127.0.0.1:7860/predict
AI_INFERENCE_TOKEN=localtoken
```
তারপর `npm run dev` → http://localhost:8787/api/health এবং http://localhost:8787/api/model খুলে দেখো। Web app-এর **About the model** পেজে dummy bundle-এর hash দেখাবে।

## ৪. Firebase setup
1. Firebase Console → নতুন project।
2. Authentication → Sign-in method → **Email/Password** enable।
3. Firestore Database ও Storage তৈরি করো।
4. Project settings → Web app → config values `frontend/.env`-এ বসাও (`VITE_FIREBASE_*`)।
5. Project root-এ `.firebaserc.example` কপি করে `.firebaserc` বানাও, project ID দাও। তারপর:
```bash
npm install -g firebase-tools
firebase login
firebase deploy --only firestore:rules,firestore:indexes,storage
```
নতুন index তিনটি build হতে কয়েক মিনিট লাগতে পারে; তখন history-তে “index” error দেখালে অপেক্ষা করো।

## ৫. Worker-এর জন্য service account (গুরুত্বপূর্ণ নতুন ধাপ)
v6-এ Worker নিজেই Storage থেকে ছবি পড়ে (browser-এর পাঠানো দ্বিতীয় কপি বিশ্বাস করে না)। তাই service account-এর **দুটি** IAM role লাগবে:
- **Cloud Datastore User** — Firestore-এ scan লেখার জন্য
- **Storage Object Viewer** — uploaded ছবি পড়ার জন্য

Google Cloud Console → IAM & Admin → Service Accounts → account তৈরি → এই দুই role দাও → Keys → JSON key download। JSON ফাইলটি নিরাপদে রাখো; GitHub/ZIP-এ কখনো দেবে না।

`backend/.dev.vars` (local) বা `wrangler secret put` (production):
```env
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
FIREBASE_CLIENT_EMAIL=worker@your-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```
`FIREBASE_PROJECT_ID` ও `FIREBASE_STORAGE_BUCKET` `wrangler.toml`-এর `[vars]`-এও বসাও। `/api/health`-এ `databaseConfigured: true` ও `storageConfigured: true` দেখলে configuration ঠিক আছে (এটি live write test নয়)।

## ৬. Admin user বানাও
```bash
cd scripts
npm install
export GOOGLE_APPLICATION_CREDENTIALS="/secure/service-account.json"     # PowerShell: $env:GOOGLE_APPLICATION_CREDENTIALS="C:\secure\key.json"
npm run set-admin -- FIREBASE_USER_UID
```
তারপর ওই user sign out করে আবার sign in করবে।

## ৭. আসল thesis model connect করা (Stage 4 freeze-এর পরে)
1. **আগে freeze:** কোন checkpoint app-এ যাবে তা আগেই লিখে রাখো (যেমন T3 · best_challenge · seed 42 · uniform)। Field test result দেখে বাছাই করবে না।
2. **Kaggle-এ export:** `kaggle/export_app_bundle.py` Kaggle notebook-এ চালাও (CPU যথেষ্ট)। তোমার নিজের `build_model` ও deterministic `eval_transform` import করে দাও; parity image হিসেবে source validation split থেকে ২০–৫০টি ছবি দাও (কখনো test ছবি না)। `/kaggle/working/app_bundle` download করো।
3. Bundle-টি `inference-service/bundle/`-এ রাখো।
4. **Parity gate:** `python tools/check_parity.py bundle` → অবশ্যই `PASS` আসতে হবে। FAIL হলে preprocessing মেলেনি — app-এ connect করবে না।
5. **Deploy:** Docker image (free option: Hugging Face Space, Docker SDK, CPU)। Space secret-এ `INFERENCE_TOKEN` দাও।
6. Worker secret: `AI_INFERENCE_URL=https://<your-space>.hf.space/predict`, `AI_INFERENCE_TOKEN=<same token>`।
7. App-এর **About the model** পেজে bundle ID, seed, class order ও hash মিলিয়ে দেখো।

Free host কিছুক্ষণ ব্যবহার না হলে ঘুমিয়ে যায়; প্রথম scan-এ ৩০–৬০ সেকেন্ড লাগতে পারে।

## ৮. Production deploy
বিস্তারিত: `docs/DEPLOYMENT.md`। সংক্ষেপে — Worker `npm run deploy`; Cloudflare Pages-এ web (`apps/web/dist`) ও admin (`apps/admin/dist`) আলাদা project; `ALLOWED_ORIGINS`-এ শুধু তোমার দুই domain।

## ৯. Test চালানো
```bash
cd frontend && pnpm test && pnpm build      # 14 test + type-check + build
cd backend && npm test                      # 31 test
cd inference-service && python -m pytest    # 34 test
```
GitHub-এ push করলে `.github/workflows/ci.yml` এই তিনটি নিজে থেকে চালাবে।

## ১০. Thesis-এর সাথে মিল রাখতে যা edit করবে
ইংরেজি লেখা `frontend/packages/shared/src/thesis.ts`-এ, বাংলা লেখা পাশের `thesis.bn.ts`-এ — **দুটো একসাথে** বদলাবে (test দুটোর গঠন মিলিয়ে দেখে)। অ্যাপের বাকি বাংলা লেখা `frontend/apps/web/src/i18n.tsx`-এ।
- Pathologist-এর লিখিত উত্তর পাওয়ার পর Fungal/Mosaic class-এর বর্ণনা ও `studyNote` আপডেট করো।
- Stage 1-এ `deployment_input_spec.md` lock হলে `DEPLOYMENT_INPUT_SPEC.tips` বদলে `status: "locked"` করো।
- Stage 5-এর frozen result এলে তবেই `MODEL_CARD.evaluation` পূরণ করো (CI সহ)।
- Class-এর নাম/ক্রম বদলালে তিন জায়গায় একসাথে: `thesis.ts`, Worker-এর `CLASS_ORDER`, model bundle-এর `classOrder`।

## ১১. সাধারণ সমস্যা
| Error | কারণ / সমাধান |
|---|---|
| `AI_NOT_CONFIGURED` | `AI_INFERENCE_URL` সেট হয়নি |
| `STORAGE_NOT_CONFIGURED` / `STORAGE_READ_FAILED` | `FIREBASE_STORAGE_BUCKET` ভুল বা service account-এর Storage Object Viewer role নেই |
| `DATABASE_WRITE_FAILED` | Cloud Datastore User role নেই / project ID ভুল |
| `INVALID_INFERENCE_RESPONSE` | model server ৩-class contract মানছে না (যেমন ভুল class order) |
| `INFERENCE_TIMEOUT` | free host ঘুমিয়ে ছিল — আবার চেষ্টা করো |
| `SCAN_ALREADY_SAVED` | একই upload দুবার পাঠানো হয়েছে; history-তে আগের result আছে |
| `UNAUTHORIZED` | sign in করো; Worker-এর `FIREBASE_PROJECT_ID` মিলিয়ে দেখো |
| Firestore index error | rules/indexes deploy করো, কয়েক মিনিট অপেক্ষা করো |
| `auth/operation-not-allowed` | Firebase-এ Email/Password enable করো |

## ১২. v7-এর নতুন ফিচার কোথায়
- **বাংলা/English:** উপরে ডান দিকের ভাষা বাটন। পছন্দ browser-এ মনে থাকে।
- **ছবি যাচাই:** ছবি বাছাইয়ের পর কম রেজোলিউশন, অন্ধকার বা অতিরিক্ত আলো হলে সতর্ক করে — ছবি বদলায় না।
- **ছবি তুলুন / গ্যালারি:** মোবাইলে সরাসরি পেছনের ক্যামেরা খোলে।
- **প্রিন্ট / PDF:** result-এর উপরে বাটন; browser-এর print dialog-এ “Save as PDF” বেছে নাও।
- **স্ক্যান মুছুন:** Scan history → Details → Delete scan। Record ও ছবি দুটোই মুছে যায়।
- **ফোনে install:** Chrome-এ “Add to Home screen”।

## ১৩. Licence
- Project-এর **source code** MIT License-এ (`LICENSE` ফাইল)। `Copyright` লাইনে চাইলে নিজের নাম বসাও।
- MIT শুধু কোডের জন্য। পাবলিক dataset (নিজস্ব CC BY 4.0 licence), তোমার মাঠের ছবি ও pathologist label, trained model weight এবং user-এর upload করা ছবি এর আওতায় নয়।

## ১৪. v8: “মডেল ছবির কোথায় দেখেছে” (occlusion map)
- Result-এর ছবির নিচে বাটন। চাপলে সার্ভার ছবিটিকে ৭×৭ ভাগে ভাগ করে একেকটি অংশ ঢেকে দেখে অনুমিত শ্রেণির probability কতটা কমে; যত বেশি কমে, ছবিতে তত গাঢ় লাল।
- এতে ৫০ বার করে তিনটি মডেল চলে, তাই free CPU সার্ভারে ১০–৬০ সেকেন্ড লাগতে পারে। ফল সংরক্ষিত হয় না।
- **Thesis-এ সতর্কতা:** এটা শুধু অ্যাপের জন্য ধারণা দেওয়ার ছবি। Thesis-এর Grad-CAM (§9.3) বা occlusion test (§9.2)-এর বিকল্প নয়, আর অ্যাপের user-ছবিতে বানানো ম্যাপ thesis-এর ফল হিসেবে ব্যবহার করা যাবে না।

