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
firebase deploy --only firestore:rules,storage
```
8. Firestore index error এলে Firebase Console-এর error link দিয়ে `userId` ascending + `createdAtMs` descending composite index তৈরি করো।

## ৭. নিজের AI model connect
তোমার Colab notebook বা dataset share করতে হবে না। নিজের model-serving HTTPS endpoint তৈরি হলে `backend/.dev.vars`-এ:
```env
FIREBASE_PROJECT_ID=your-firebase-project-id
AI_INFERENCE_URL=https://your-inference-endpoint.example/predict
AI_INFERENCE_TOKEN=your-secret-token
```
Endpoint JSON `{ "imageBase64": "...", "mimeType": "image/jpeg" }` নেবে এবং `{ "disease": "...", "classId": "...", "confidence": 0.95 }` ফেরত দেবে। অন্য format হলে Worker-এর `infer()` adapter বদলাতে হবে।

## ৮. সাধারণ সমস্যা
- `pnpm is not recognized`: pnpm install করে terminal restart করো।
- Port busy: Vite যে নতুন URL দেখায় সেটি open করো।
- `auth/operation-not-allowed`: Firebase-এ Email/Password enable করো।
- Firestore index error: Firebase Console-এ composite index তৈরি করো।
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
