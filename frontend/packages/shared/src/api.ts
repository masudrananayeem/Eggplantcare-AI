import type { DashboardStats, Explanation, HealthStatus, LiveModelInfo, ScanRecord, ScanResult } from "./types";
import { auth, db, storage } from "./firebase";
import { CLASS_ORDER } from "./thesis";
import type { User } from "firebase/auth";
import {
  collection, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, setDoc, startAfter, where,
  type QueryConstraint, type QueryDocumentSnapshot
} from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8787").replace(/\/$/, "");
export const PAGE_SIZE = 20;
export const MAX_SCAN_BYTES = 8 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export class ApiRequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 90_000): Promise<T> {
  const token = auth?.currentUser ? await auth.currentUser.getIdToken() : null;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...init.headers
      }
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && (error.name === "TimeoutError" || error.name === "AbortError");
    throw new ApiRequestError(timedOut ? "The server took too long to respond. Please try again." : "Could not reach the EggplantCare API. Check your connection.", 0, timedOut ? "CLIENT_TIMEOUT" : "NETWORK_ERROR");
  }
  const payload = await response.json().catch(() => ({})) as { message?: string; code?: string };
  if (!response.ok) throw new ApiRequestError(payload.message || `Request failed (${response.status})`, response.status, payload.code);
  return payload as T;
}

export function checkHealth() {
  return request<HealthStatus>("/api/health", {}, 10_000);
}

export function getLiveModelInfo() {
  return request<LiveModelInfo>("/api/model", {}, 15_000);
}

export function validateLeafImage(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) return "Please choose a JPG, PNG or WebP image.";
  if (file.size === 0 || file.size > MAX_SCAN_BYTES) return "Image must be non-empty and no bigger than 8 MB.";
  return null;
}

export type ScanStage = "uploading" | "analyzing";

/**
 * Uploads the original photo to the user's private Storage folder, then asks the
 * Worker to analyze THAT stored object. The image is not re-encoded or resized in
 * the browser, so the model receives exactly the file the user chose and the
 * server applies the frozen preprocessing.
 */
export async function analyzeLeaf(file: File, onStage?: (stage: ScanStage) => void): Promise<{ result: ScanResult }> {
  const currentUser = auth?.currentUser;
  if (!currentUser) throw new Error("Please sign in before analyzing a leaf.");
  if (!db || !storage) throw new Error("Firebase is not configured. Add your Firebase settings first.");
  const problem = validateLeafImage(file);
  if (problem) throw new Error(problem);

  const uid = currentUser.uid;
  const imageRef = ref(storage, `leaf-images/${uid}/${crypto.randomUUID()}-${safeName(file.name)}`);
  let uploaded = false;
  let requestStarted = false;
  try {
    onStage?.("uploading");
    await uploadBytes(imageRef, file, { contentType: file.type });
    uploaded = true;
    if (auth?.currentUser?.uid !== uid) throw new Error("Your sign-in session changed. Please try the scan again.");
    onStage?.("analyzing");
    requestStarted = true;
    const response = await request<{ result: ScanResult }>("/api/scans", {
      method: "POST",
      body: JSON.stringify({ imagePath: imageRef.fullPath })
    });
    if (auth?.currentUser?.uid !== uid) throw new Error("Your sign-in session changed before the scan completed.");
    return { result: response.result };
  } catch (error) {
    // The Worker is the only writer of scan documents. Remove the upload when the
    // scan definitely failed. A network failure after the request started may mean
    // the record was saved and only the response was lost, so keep the image then.
    const status = error instanceof ApiRequestError ? error.status : 0;
    const alreadySaved = error instanceof ApiRequestError && error.code === "SCAN_ALREADY_SAVED";
    if (uploaded && !alreadySaved && (!requestStarted || status >= 400)) {
      await deleteObject(imageRef).catch(() => undefined);
    }
    throw error;
  }
}

export type ScanCursor = QueryDocumentSnapshot;
/** @deprecated use ScanCursor */
export type MyScanCursor = ScanCursor;
/** @deprecated use ScanCursor */
export type AdminScanCursor = ScanCursor;

function toScan(d: QueryDocumentSnapshot): ScanRecord {
  return { ...(d.data() as ScanRecord), id: d.id };
}

/** One bounded page of the signed-in user's scans, optionally filtered by class (server-side). */
export async function getMyScansPage(cursor?: ScanCursor, classId?: string) {
  if (!auth?.currentUser || !db) return { scans: [] as ScanRecord[], nextCursor: null as ScanCursor | null };
  const constraints: QueryConstraint[] = [where("userId", "==", auth.currentUser.uid)];
  if (classId) constraints.push(where("classId", "==", classId));
  constraints.push(orderBy("createdAtMs", "desc"));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(PAGE_SIZE));
  const snapshot = await getDocs(query(collection(db, "scans"), ...constraints));
  return {
    scans: snapshot.docs.map(toScan),
    nextCursor: snapshot.docs.length === PAGE_SIZE ? snapshot.docs[snapshot.docs.length - 1] : null
  };
}

/** Exact per-class totals via Firestore count aggregation; downloads only five recent records. */
export async function getDashboardStats(): Promise<{ stats: DashboardStats }> {
  if (!auth?.currentUser || !db) return { stats: { totalScans: 0, classCounts: {}, recentScans: [] } };
  const uid = auth.currentUser.uid;
  const scansRef = collection(db, "scans");
  const [total, recent, ...perClass] = await Promise.all([
    getCountFromServer(query(scansRef, where("userId", "==", uid))),
    getDocs(query(scansRef, where("userId", "==", uid), orderBy("createdAtMs", "desc"), limit(5))),
    ...CLASS_ORDER.map(id => getCountFromServer(query(scansRef, where("userId", "==", uid), where("classId", "==", id))))
  ]);
  return {
    stats: {
      totalScans: total.data().count,
      classCounts: Object.fromEntries(CLASS_ORDER.map((id, i) => [id, perClass[i].data().count])),
      recentScans: recent.docs.map(toScan)
    }
  };
}

/**
 * Deletes one of the signed-in user's scans: the Worker removes the record (after
 * checking ownership), then the browser removes the photo (owner-only Storage rule).
 */
export async function deleteMyScan(scanId: string): Promise<void> {
  if (!auth?.currentUser) throw new Error("Please sign in.");
  const { imagePath } = await request<{ deleted: boolean; imagePath: string | null }>(`/api/scans/${encodeURIComponent(scanId)}`, { method: "DELETE" }, 30_000);
  if (imagePath && storage) {
    await deleteObject(ref(storage, imagePath)).catch(error => {
      // Already gone is fine; anything else leaves an orphan image we cannot see any more.
      if ((error as { code?: string })?.code !== "storage/object-not-found") console.warn("Scan image could not be deleted", error);
    });
  }
}

/** On-demand occlusion map for one of the user's saved scans (computed server-side, not stored). */
export async function explainScan(scanId: string): Promise<Explanation> {
  const { explanation } = await request<{ explanation: Explanation }>(`/api/scans/${encodeURIComponent(scanId)}/explain`, { method: "POST" }, 150_000);
  return explanation;
}

/** Short-lived display URL for a private scan image (owner or admin per Storage rules). */
export async function getScanImageUrl(imagePath: string): Promise<string> {
  if (!storage) throw new Error("Firebase Storage is not configured.");
  return getDownloadURL(ref(storage, imagePath));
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
  profilePhotoUrl?: string;
  role: "user";
  createdAt: string;
  updatedAt?: string;
};
export type ProfileDetails = Pick<UserProfile, "fullName" | "phone" | "location" | "farmSize" | "cropVariety" | "bio">;

export const PROFILE_LIMITS: Record<keyof ProfileDetails, number> = {
  fullName: 100, phone: 30, location: 120, farmSize: 60, cropVariety: 80, bio: 1000
};
function cleanProfile(details: ProfileDetails): ProfileDetails {
  const out = {} as ProfileDetails;
  (Object.keys(PROFILE_LIMITS) as (keyof ProfileDetails)[]).forEach(key => {
    out[key] = String(details[key] ?? "").trim().slice(0, PROFILE_LIMITS[key]);
  });
  return out;
}

export async function createUserProfile(user: User, details: ProfileDetails) {
  if (!db) throw new Error("Firebase is not configured.");
  const now = new Date().toISOString();
  await setDoc(doc(db, "users", user.uid), {
    uid: user.uid, email: user.email || "", ...cleanProfile(details), role: "user", createdAt: now, updatedAt: now
  });
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  if (!db) return null;
  const snapshot = await getDoc(doc(db, "users", uid));
  return snapshot.exists() ? snapshot.data() as UserProfile : null;
}

export async function updateUserProfile(uid: string, details: ProfileDetails) {
  if (!db) throw new Error("Firebase is not configured.");
  const profileRef = doc(db, "users", uid);
  const existing = await getDoc(profileRef);
  const now = new Date().toISOString();
  await setDoc(profileRef, {
    uid, email: auth?.currentUser?.email || "", ...cleanProfile(details), role: "user",
    createdAt: existing.exists() ? (existing.data().createdAt || now) : now,
    updatedAt: now
  }, { merge: true });
}

export async function uploadProfilePhoto(uid: string, file: File): Promise<string> {
  if (!auth?.currentUser || auth.currentUser.uid !== uid) throw new Error("Sign in to upload your profile photo.");
  if (!storage || !db) throw new Error("Firebase Storage is not configured.");
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("Profile photo must be JPG, PNG or WebP.");
  if (!file.size || file.size > 5 * 1024 * 1024) throw new Error("Profile photo must be smaller than 5 MB.");
  const photoRef = ref(storage, `profile-images/${uid}/avatar`);
  await uploadBytes(photoRef, file, { contentType: file.type });
  const url = await getDownloadURL(photoRef);
  const profileRef = doc(db, "users", uid);
  const existing = await getDoc(profileRef);
  const now = new Date().toISOString();
  await setDoc(profileRef, {
    uid, email: auth.currentUser.email || "", role: "user",
    createdAt: existing.exists() ? (existing.data().createdAt || now) : now,
    profilePhotoUrl: url, updatedAt: now
  }, { merge: true });
  return url;
}

/** Exact platform totals and per-class counts (count aggregations, no bulk download). */
export async function getAdminOverview() {
  const database = await requireAdmin();
  const usersRef = collection(database, "users");
  const scansRef = collection(database, "scans");
  const [usersCount, scansCount, ...perClass] = await Promise.all([
    getCountFromServer(usersRef),
    getCountFromServer(scansRef),
    ...CLASS_ORDER.map(id => getCountFromServer(query(scansRef, where("classId", "==", id))))
  ]);
  const classCounts = Object.fromEntries(CLASS_ORDER.map((id, i) => [id, perClass[i].data().count])) as Record<string, number>;
  const classified = Object.values(classCounts).reduce((a, b) => a + b, 0);
  return {
    users: usersCount.data().count,
    scans: scansCount.data().count,
    classCounts,
    /** Records whose classId is not one of the study classes (e.g. legacy data). */
    otherScans: Math.max(0, scansCount.data().count - classified)
  };
}

/** Newest scans across the platform, bounded page, optional class filter. */
export async function getAdminScansPage(cursor?: ScanCursor, classId?: string) {
  const database = await requireAdmin();
  const constraints: QueryConstraint[] = [];
  if (classId) constraints.push(where("classId", "==", classId));
  constraints.push(orderBy("createdAtMs", "desc"));
  if (cursor) constraints.push(startAfter(cursor));
  constraints.push(limit(PAGE_SIZE));
  const snapshot = await getDocs(query(collection(database, "scans"), ...constraints));
  return {
    scans: snapshot.docs.map(toScan),
    nextCursor: snapshot.docs.length === PAGE_SIZE ? snapshot.docs[snapshot.docs.length - 1] : null
  };
}

function safeName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(-80) || "leaf-image";
}
