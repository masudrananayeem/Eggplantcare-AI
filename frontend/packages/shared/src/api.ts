import type { ScanResult, DashboardStats } from "./types";
import { auth, db, storage } from "./firebase";
import type { User } from "firebase/auth";
import { addDoc, collection, doc, getDocs, orderBy, query, setDoc, where } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";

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
  return request<{ ok: boolean; service: string; aiConfigured: boolean }>("/api/health");
}

export async function analyzeLeaf(file: File): Promise<{ result: ScanResult }> {
  const currentUser = auth?.currentUser;
  if (!currentUser) throw new Error("Please sign in before analyzing a leaf.");
  if (!db || !storage) throw new Error("Firebase is not configured. Add your Firebase settings first.");
  const base64 = await fileToBase64(file);
  const response = await request<{ result: ScanResult }>("/api/scans", {
    method: "POST",
    body: JSON.stringify({ imageBase64: base64, mimeType: file.type, fileName: file.name })
  });
  const uid = currentUser.uid;
  const imageRef = ref(storage, `leaf-images/${uid}/${Date.now()}-${safeName(file.name)}`);
  await uploadBytes(imageRef, file, { contentType: file.type });
  const imageUrl = await getDownloadURL(imageRef);
  const result = { ...response.result, imageUrl };
  await addDoc(collection(db, "scans"), {
    ...result,
    userId: uid,
    createdAt: result.createdAt,
    createdAtMs: Date.now()
  });
  return { result };
}

export async function getMyScans(): Promise<{ scans: ScanResult[] }> {
  if (!auth?.currentUser || !db) return { scans: [] };
  const q = query(collection(db, "scans"), where("userId", "==", auth.currentUser.uid), orderBy("createdAtMs", "desc"));
  const snapshot = await getDocs(q);
  return { scans: snapshot.docs.map(d => ({ ...d.data(), id: d.id } as ScanResult)) };
}

export async function getDashboardStats(): Promise<{ stats: DashboardStats }> {
  const { scans } = await getMyScans();
  const healthyScans = scans.filter(s => s.classId.toLowerCase() === "healthy").length;
  return { stats: { totalScans: scans.length, healthyScans, diseaseScans: scans.length - healthyScans, recentScans: scans.slice(0, 5) as any } };
}

async function requireAdmin() {
  const currentUser = auth?.currentUser;
  if (!currentUser || !db) throw new Error("Sign in with an administrator account.");
  const token = await currentUser.getIdTokenResult();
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
  const { getDoc } = await import("firebase/firestore");
  const snapshot = await getDoc(doc(db, "users", uid));
  return snapshot.exists() ? snapshot.data() as UserProfile : null;
}

export async function updateUserProfile(uid: string, details: Pick<UserProfile, "fullName" | "phone" | "location" | "farmSize" | "cropVariety" | "bio">) {
  if (!db) throw new Error("Firebase is not configured.");
  await setDoc(doc(db, "users", uid), { uid, email: auth?.currentUser?.email || "", role: "user", ...details, updatedAt: new Date().toISOString() }, { merge: true });
}

export async function getAdminOverview() {
  const database = await requireAdmin();
  const [usersSnapshot, scansSnapshot] = await Promise.all([
    getDocs(collection(database, "users")),
    getDocs(query(collection(database, "scans"), orderBy("createdAtMs", "desc")))
  ]);
  const counts = new Map<string, number>();
  scansSnapshot.docs.forEach(item => {
    const name = String(item.data().disease || "Unclassified");
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return {
    users: usersSnapshot.size,
    scans: scansSnapshot.size,
    diseaseBreakdown: [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a,b) => b.count-a.count)
  };
}

export async function getAdminScans() {
  const database = await requireAdmin();
  const snapshot = await getDocs(query(collection(database, "scans"), orderBy("createdAtMs", "desc")));
  return { scans: snapshot.docs.map(item => ({ ...item.data(), id: item.id } as ScanResult & { userId: string })) };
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
