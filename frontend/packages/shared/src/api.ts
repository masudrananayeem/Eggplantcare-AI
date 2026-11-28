import type { ScanResult, DashboardStats } from "./types";
import { auth, db, storage } from "./firebase";
import type { User } from "firebase/auth";
import { collection, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, setDoc, startAfter, where, type QueryDocumentSnapshot } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8787").replace(/\/$/, "");

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = auth?.currentUser ? await auth.currentUser.getIdToken() : null;
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.message || `Request failed (${response.status})`);
    Object.assign(error, { status: response.status, code: payload.code });
    throw error;
  }
  return payload as T;
}

export async function checkHealth() {
  return request<{ ok: boolean; service: string; aiConfigured: boolean; databaseConfigured: boolean }>("/api/health");
}

export async function analyzeLeaf(file: File): Promise<{ result: ScanResult }> {
  const currentUser = auth?.currentUser;
  if (!currentUser) throw new Error("Please sign in before analyzing a leaf.");
  if (!db || !storage) throw new Error("Firebase is not configured. Add your Firebase settings first.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Please choose a JPG, PNG or WebP image.");
  if (file.size === 0 || file.size > 8 * 1024 * 1024) throw new Error("Image must be larger than 0 bytes and no bigger than 8 MB.");

  const uid = currentUser.uid;
  const imageRef = ref(storage, `leaf-images/${uid}/${crypto.randomUUID()}-${safeName(file.name)}`);
  let uploaded = false;
  let requestStarted = false;
  try {
    await uploadBytes(imageRef, file, { contentType: file.type });
    uploaded = true;
    if (auth?.currentUser?.uid !== uid) {
      throw new Error("Your sign-in session changed. Please try the scan again.");
    }
    const base64 = await fileToBase64(file);
    requestStarted = true;
    const response = await request<{ result: ScanResult }>("/api/scans", {
      method: "POST",
      body: JSON.stringify({
        imageBase64: base64,
        mimeType: file.type,
        imagePath: imageRef.fullPath
      })
    });
    if (auth?.currentUser?.uid !== uid) {
      throw new Error("Your sign-in session changed before the scan completed.");
    }
    return { result: response.result };
  } catch (error) {
    // The Worker is the only writer for scan documents. Clean up an upload if
    // inference/persistence fails; a failed cleanup is safe to retry manually.
    const status = typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: unknown }).status)
      : 0;
    // A transport failure after request start may mean the Worker committed the
    // document but its response was lost. Keep the image rather than break that record.
    if (uploaded && (!requestStarted || status >= 400)) {
      await deleteObject(imageRef).catch(() => undefined);
    }
    throw error;
  }
}

export type MyScanCursor = QueryDocumentSnapshot;

/** Loads a bounded page of the signed-in user's scans. */
export async function getMyScansPage(cursor?: MyScanCursor) {
  if (!auth?.currentUser || !db) return { scans: [] as ScanResult[], nextCursor: null as MyScanCursor | null };
  const uid = auth.currentUser.uid;
  let scansQuery = query(
    collection(db, "scans"),
    where("userId", "==", uid),
    orderBy("createdAtMs", "desc")
  );
  if (cursor) scansQuery = query(scansQuery, startAfter(cursor));
  scansQuery = query(scansQuery, limit(20));
  const snapshot = await getDocs(scansQuery);
  return {
    scans: snapshot.docs.map(d => ({ ...d.data(), id: d.id } as ScanResult)),
    nextCursor: snapshot.docs.length === 20 ? snapshot.docs[snapshot.docs.length - 1] : null
  };
}

/** Dashboard totals use Firestore aggregation; only five recent documents are downloaded. */
export async function getDashboardStats(): Promise<{ stats: DashboardStats }> {
  if (!auth?.currentUser || !db) {
    return { stats: { totalScans: 0, healthyScans: 0, diseaseScans: 0, recentScans: [] } };
  }
  const uid = auth.currentUser.uid;
  const scansRef = collection(db, "scans");
  const userScans = query(scansRef, where("userId", "==", uid));
  const healthyScansQuery = query(scansRef, where("userId", "==", uid), where("classId", "==", "healthy"));
  const recentQuery = query(scansRef, where("userId", "==", uid), orderBy("createdAtMs", "desc"), limit(5));
  const [totalSnapshot, healthySnapshot, recentSnapshot] = await Promise.all([
    getCountFromServer(userScans),
    getCountFromServer(healthyScansQuery),
    getDocs(recentQuery)
  ]);
  const totalScans = totalSnapshot.data().count;
  const healthyScans = healthySnapshot.data().count;
  return {
    stats: {
      totalScans,
      healthyScans,
      diseaseScans: Math.max(0, totalScans - healthyScans),
      recentScans: recentSnapshot.docs.map(d => ({ ...d.data(), id: d.id } as ScanResult & { userId: string }))
    }
  };
}

async function requireAdmin() {
  const currentUser = auth?.currentUser;
  if (!currentUser || !db) throw new Error("Sign in with an administrator account.");
  const token = await currentUser.getIdTokenResult(true);
  if (token.claims.admin !== true) throw new Error("Administrator permission is required.");
  return db;
}

export type UserProfile = {
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  location: string;
  farmSize: string;
  cropVariety: string;
  bio: string;
  profilePhotoUrl?: string;
  role: "user";
  createdAt: string;
  updatedAt?: string;
};

export async function createUserProfile(user: User, details: Omit<UserProfile, "uid" | "email" | "role" | "createdAt">) {
  if (!db) throw new Error("Firebase is not configured.");
  await setDoc(doc(db, "users", user.uid), {
    uid: user.uid,
    email: user.email || "",
    ...details,
    role: "user",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!db) return null;
  const snapshot = await getDoc(doc(db, "users", uid));
  return snapshot.exists() ? snapshot.data() as UserProfile : null;
}

export async function updateUserProfile(uid: string, details: Pick<UserProfile, "fullName" | "phone" | "location" | "farmSize" | "cropVariety" | "bio">) {
  if (!db) throw new Error("Firebase is not configured.");
  const profileRef = doc(db, "users", uid);
  const existing = await getDoc(profileRef);
  const now = new Date().toISOString();
  await setDoc(profileRef, {
    uid, email: auth?.currentUser?.email || "", ...details, role: "user",
    createdAt: existing.exists() ? (existing.data().createdAt || now) : now,
    updatedAt: now
  }, { merge: true });
}

export async function uploadProfilePhoto(uid: string, file: File): Promise<string> {
  if (!auth?.currentUser || auth.currentUser.uid !== uid) throw new Error("Sign in to upload your profile photo.");
  if (!storage || !db) throw new Error("Firebase Storage is not configured.");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Profile photo must be JPG, PNG or WebP.");
  if (!file.size || file.size > 5 * 1024 * 1024) throw new Error("Profile photo must be smaller than 5 MB.");
  const photoRef = ref(storage, `profile-images/${uid}/avatar`);
  await uploadBytes(photoRef, file, { contentType: file.type });
  const url = await getDownloadURL(photoRef);
  const profileRef = doc(db, "users", uid);
  const existing = await getDoc(profileRef);
  const now = new Date().toISOString();
  await setDoc(profileRef, {
    uid,
    email: auth.currentUser.email || "",
    role: "user",
    createdAt: existing.exists() ? (existing.data().createdAt || now) : now,
    profilePhotoUrl: url,
    updatedAt: now
  }, { merge: true });
  return url;
}

export type AdminScanCursor = QueryDocumentSnapshot;

/** Uses server-side count aggregations instead of downloading entire collections. */
export async function getAdminOverview() {
  const database = await requireAdmin();
  const usersRef = collection(database, "users");
  const scansRef = collection(database, "scans");
  const [usersCount, scansCount, sampleSnapshot] = await Promise.all([
    getCountFromServer(usersRef),
    getCountFromServer(scansRef),
    getDocs(query(scansRef, orderBy("createdAtMs", "desc"), limit(100)))
  ]);

  const counts = new Map<string, number>();
  sampleSnapshot.docs.forEach(item => {
    const name = String(item.data().disease || "Unclassified");
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return {
    users: usersCount.data().count,
    scans: scansCount.data().count,
    diseaseBreakdown: [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    sampleSize: sampleSnapshot.size
  };
}

/** Loads a bounded page of newest scans; pass the returned cursor for the next page. */
export async function getAdminScansPage(cursor?: AdminScanCursor) {
  const database = await requireAdmin();
  const scansRef = collection(database, "scans");
  let scansQuery = query(scansRef, orderBy("createdAtMs", "desc"));
  if (cursor) scansQuery = query(scansQuery, startAfter(cursor));
  scansQuery = query(scansQuery, limit(20));
  const snapshot = await getDocs(scansQuery);
  return {
    scans: snapshot.docs.map(item => ({ ...item.data(), id: item.id } as ScanResult & { userId: string })),
    nextCursor: snapshot.docs.length === 20 ? snapshot.docs[snapshot.docs.length - 1] : null
  };
}

function safeName(name: string) { return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "leaf-image"; }

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const value = String(reader.result);
      resolve(value.substring(value.indexOf(",") + 1));
    };
    reader.readAsDataURL(file);
  });
}
