# EggplantCare AI — কীভাবে Run করে দেখবে

প্রথমে শুধু UI চালিয়ে দেখার জন্য Firebase বা AI model দরকার নেই। তবে real login, scan, prediction, history ও admin data-এর জন্য Firebase এবং Worker configure করতে হবে।

## ১. প্রয়োজনীয় software
- Node.js 20+: https://nodejs.org/
- VS Code (recommended)

Terminal-এ version check:
```bash
node -v
npm -v
```

pnpm install:
```bash
npm install -g pnpm
pnpm -v
```

## ২. ZIP extract
ZIP extract করে `eggplantcare-ai` folder-টি VS Code-এ open করো।

## ৩. User website চালাও
VS Code terminal:
```bash
cd frontend
```

`.env` তৈরি করো:
- Windows PowerShell: `Copy-Item .env.example .env`
- macOS/Linux: `cp .env.example .env`

তারপর:
```bash
pnpm install
pnpm dev:web
```

Browser: http://localhost:5173

Firebase credentials ছাড়া UI preview হবে। Sign-in করলে Firebase configuration লাগবে বলে message দেখাবে। Model endpoint ছাড়া prediction হবে না।

## ৪. Admin website চালাও
নতুন terminal:
```bash
cd frontend
pnpm dev:admin
```
Browser: http://localhost:5174

Admin login-এর জন্য Firebase user-এর server-controlled custom claim `admin: true` লাগবে। সাধারণ user account যথেষ্ট নয়।

প্রথম admin claim দিতে:
```bash
cd scripts
npm install
```
Firebase service-account JSON নিরাপদ জায়গায় রাখো (কখনো ZIP/GitHub-এ upload করবে না)। তারপর:
- PowerShell: `$env:GOOGLE_APPLICATION_CREDENTIALS="C:\\secure\\service-account.json"`
- macOS/Linux: `export GOOGLE_APPLICATION_CREDENTIALS="/secure/service-account.json"`

Firebase Authentication থেকে admin করতে চাওয়া user's UID নিয়ে:
```bash
npm run set-admin -- FIREBASE_USER_UID
```
তারপর admin user-কে sign out করে আবার sign in করতে হবে।

## ৫. Backend Worker চালাও
তৃতীয় terminal:
```bash
cd backend
npm install
```

Local vars copy:
- Windows PowerShell: `Copy-Item .dev.vars.example .dev.vars`
- macOS/Linux: `cp .dev.vars.example .dev.vars`

তারপর:
```bash
npm run dev
```

Health check: http://localhost:8787/api/health

`aiConfigured: false` দেখা গেলে model endpoint এখনো configure করা হয়নি—এটি স্বাভাবিক।

## ৬. Firebase configure
1. Firebase Console-এ project তৈরি করো।
2. Authentication → Sign-in method → Email/Password enable করো।
3. Firestore Database তৈরি করো।
4. Storage enable করো।
5. Project settings → Web App থেকে Firebase config নাও।
6. `frontend/.env`-এ `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` বসাও।
7. Firebase CLI install/login করে rules deploy করো:
```bash
npm install -g firebase-tools
firebase login
firebase use YOUR_FIREBASE_PROJECT_ID
firebase deploy --only firestore:rules,firestore:indexes,storage
```
8. Scan History query-এর composite index `firebase/firestore.indexes.json`-এ দেওয়া আছে। Rules ও index একসাথে deploy করো: `firebase deploy --only firestore:rules,firestore:indexes,storage`।

## ৭. নিজের AI model connect
তোমার Colab notebook বা dataset share করতে হবে না। নিজের model-serving HTTPS endpoint তৈরি হলে `backend/.dev.vars`-এ এই values দাও:
```env
FIREBASE_PROJECT_ID=your-firebase-project-id
AI_INFERENCE_URL=https://your-inference-endpoint.example/predict
AI_INFERENCE_TOKEN=your-secret-token
FIREBASE_CLIENT_EMAIL=your-worker-writer@your-project.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"
```
`FIREBASE_CLIENT_EMAIL` ও `FIREBASE_PRIVATE_KEY` হলো server-only service-account credential। সংশ্লিষ্ট service account-কে Google Cloud IAM-এ **Cloud Datastore User** (`roles/datastore.user`) role দিতে হবে। Production-এ:
```bash
cd backend
npx wrangler secret put FIREBASE_CLIENT_EMAIL
npx wrangler secret put FIREBASE_PRIVATE_KEY
```
Local development-এ ignored `backend/.dev.vars` ব্যবহার করো। Real private key কখনো frontend `.env`, GitHub বা ZIP-এ রাখবে না। Worker inference-এর পর নিজেই Firestore scan record লিখবে; browser client-এর scan-create permission বন্ধ।

Endpoint JSON `{ "imageBase64": "...", "mimeType": "image/jpeg" }` নেবে এবং `{ "disease": "...", "classId": "...", "confidence": 0.95 }` ফেরত দেবে। অন্য format হলে Worker-এর `infer()` adapter বদলাতে হবে।

## ৮. সাধারণ সমস্যা
- `pnpm is not recognized`: pnpm install করে terminal restart করো।
- Port busy: Vite যে নতুন URL দেখায় সেটি open করো।
- `auth/operation-not-allowed`: Firebase-এ Email/Password enable করো।
- Firestore index error: project root থেকে `firebase deploy --only firestore:rules,firestore:indexes,storage` চালাও।
- `AI_NOT_CONFIGURED`: model endpoint configure করা হয়নি।
- `UNAUTHORIZED`: sign in করো এবং Worker-এর Firebase project ID ঠিক আছে কি না দেখো।

## গুরুত্বপূর্ণ
এটি উন্নত starter codebase; production launch-এর আগে admin Firestore aggregation, rate limiting, monitoring, image retention policy এবং end-to-end security testing সম্পূর্ণ করতে হবে।

## নতুন UI ও ফিচার (এই আপডেটে)

- Desktop-এ বাম পাশের sidebar-এর `Panel` আইকনে ক্লিক করলে sidebar ছোট icon rail-এ collapse হবে; আবার ক্লিক করলে পুরো menu খুলবে। উপরের header থেকেও একই কাজ করা যাবে। Mobile-এ ☰ দিয়ে menu খুলে X বা বাইরে tap করে বন্ধ করা যাবে।
- `How it works` পেজে ছবি তোলা থেকে ফলাফল দেখা পর্যন্ত ধাপে ধাপে নির্দেশনা আছে।
- `Create account`-এ Full name, Phone, District/Location, Farm size, Eggplant variety এবং Farm description যোগ করা হয়েছে।
- `My profile` পেজ থেকে এসব তথ্য পরে edit করে Firebase Firestore-এ save করা যাবে।
- Scan history-তে disease/class search এবং CSV export আছে।
- Disease library-তে search, Dashboard-এ recent activity, field checklist এবং quick links যোগ হয়েছে।

### নতুন profile field চালু করতে

আগের Firestore `users/{uid}` document-এ নতুন field স্বয়ংক্রিয়ভাবে যোগ হবে না; পুরোনো user প্রথমবার `My profile`-এ গিয়ে তথ্য পূরণ করে Save profile চাপলে field-গুলো সংরক্ষিত হবে। নতুন account তৈরি করলে signup form-এর তথ্য সরাসরি profile document-এ save হবে। Firestore rules deploy করা থাকতে হবে।

**গুরুত্বপূর্ণ:** UI ও profile saving কাজ করতে Firebase config এবং Firestore rules ঠিকভাবে সেট করতে হবে। বাস্তব AI prediction পেতে `AI_INFERENCE_URL`-এ আপনার trained model inference endpoint দিতে হবে; endpoint ছাড়া scan page কোনো ভুয়া prediction দেখাবে না।


## Deluxe UI update

- Sidebar collapse/expand preference is remembered in the browser.
- Escape key closes the mobile navigation and account dialog.
- Sign-up now checks password confirmation.
- Sign-in includes Firebase password-reset email flow.
- Updated responsive visual system, focus indicators, motion-reduction support and card/table styling.

নোট: Password reset-এর জন্য Firebase Authentication-এ Email/Password provider এবং সঠিক authorized domain configure থাকতে হবে।


## ৯. নতুন Audit Fixes (V3)
- Scan History এখন login/logout হলে পুনরায় load হয়; loading/error state আলাদা দেখায়।
- Dashboard আর network/database error হলে ভুল করে empty history দেখায় না।
- API status এবং AI model status আলাদা দেখানো হয়।
- Profile page-এ ৫ MB পর্যন্ত JPG/PNG/WebP profile photo upload যুক্ত হয়েছে।
- Scan upload/save ব্যর্থ হলে আংশিক upload হওয়া Storage image cleanup করার চেষ্টা হয়।
- Firestore composite index ফাইল যুক্ত হয়েছে; deploy command উপরে দেওয়া।
- Firestore/Storage rules-এ profile এবং scan field validation আরও সীমিত করা হয়েছে।
- Worker image payload-এর content-type, base64 এবং JPEG/PNG/WebP signature যাচাই করে।
- Worker fake empty admin/dashboard data না দিয়ে স্পষ্ট 501 response দেয়; admin reporting এখন custom-claim protected Firestore reads ব্যবহার করে।
- Admin Preview Mode-এ Refresh data button দেখায় না; live mode-এ sign out এবং loading state আছে।

### Profile photo
My Profile → Change photo থেকে JPG/PNG/WebP (সর্বোচ্চ ৫ MB) upload করো। Firebase Storage enable এবং নতুন Storage Rules deploy করা থাকতে হবে।


## ১০. Production deployment সতর্কতা
- Cloudflare Worker-এর `ALLOWED_ORIGINS`-এ শুধু তোমার deployed web ও admin origin (যেমন `https://app.example.com,https://admin.example.com`) রাখবে; wildcard ব্যবহার করবে না।
- Frontend-এর দুই app-এ `VITE_API_BASE_URL` production Worker URL এবং সব `VITE_FIREBASE_*` variable configure করবে।
- Firebase rules/index deploy না করলে profile photo বা scan history query permission/index error দিতে পারে।
- Admin access দিতে `users` document-এর `role` field পরিবর্তন করলেই হবে না; service-account helper দিয়ে Firebase custom claim `admin: true` দিতে হবে, তারপর admin user sign out/in করবে।


## ১১. Image storage ও Cloudinary audit
এই codebase-এ Cloudinary SDK, upload preset বা Cloudinary API integration নেই। বর্তমানে scan image ও profile photo **Firebase Storage**-এ রাখা হয়। Scan image path `leaf-images/{uid}/{random-file}` এবং profile photo path `profile-images/{uid}/avatar`; Storage Rules user-owner access ও file size/type সীমা enforce করে। User-specific scan image-এর ক্ষেত্রে Firebase Storage রাখা হয়েছে কারণ private authenticated read দরকার। Cloudinary-তে public delivery URL ব্যবহার করলে URL ফাঁস হলে অন্যরাও image দেখতে পারে; তাই শুধু Cloudinary credentials বসিয়ে migration করা নিরাপদ হবে না। Cloudinary দরকার হলে authenticated/private delivery design ও migration plan আলাদাভাবে করতে হবে।

## ১২. Database write security update
- Browser client আর `scans` collection-এ create/update/delete করতে পারে না।
- Cloudflare Worker Firebase ID token যাচাই করে, AI inference result validate করে, তারপর server-only service account দিয়ে Firestore-এ scan document লেখে।
- User profile read/write owner-only; admin read custom claim `admin: true` দ্বারা সুরক্ষিত।
- Dashboard count aggregation ব্যবহার করে; scan history ২০টি করে cursor pagination-এ load হয়।
