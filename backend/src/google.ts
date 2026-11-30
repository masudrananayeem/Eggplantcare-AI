/**
 * Server-only Google Cloud access for the Worker (service-account OAuth):
 *  - read the leaf image the user uploaded to Firebase Storage
 *  - write the scan record to Firestore
 * Credentials never reach the browser.
 */
import { importPKCS8, SignJWT } from "jose";
import { ApiError } from "./errors";

export interface GoogleEnv {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  FIREBASE_STORAGE_BUCKET?: string;
}

const SCOPES = [
  "https://www.googleapis.com/auth/datastore",
  "https://www.googleapis.com/auth/devstorage.read_only"
].join(" ");

let tokenCache: { key: string; token: string; expiresAt: number } | null = null;

export async function getAccessToken(env: GoogleEnv): Promise<string> {
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new ApiError(503, "DATABASE_NOT_CONFIGURED", "Server database credentials are not configured.");
  }
  const key = env.FIREBASE_CLIENT_EMAIL;
  if (tokenCache && tokenCache.key === key && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;

  const privateKey = await importPKCS8(env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"), "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({ scope: SCOPES })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(env.FIREBASE_CLIENT_EMAIL)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey);

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion })
  });
  if (!response.ok) {
    console.error("Google OAuth token request failed", response.status);
    throw new ApiError(503, "DATABASE_AUTH_FAILED", "The server could not authenticate with the database.");
  }
  const payload = await response.json() as { access_token?: string; expires_in?: number };
  if (!payload.access_token) throw new ApiError(503, "DATABASE_AUTH_FAILED", "The server could not authenticate with the database.");
  tokenCache = { key, token: payload.access_token, expiresAt: Date.now() + Math.max(60, payload.expires_in || 3600) * 1000 };
  return payload.access_token;
}

/**
 * Downloads the exact object the scan refers to. Reading the image from Storage
 * (instead of trusting a second copy sent by the browser) guarantees that the
 * saved record and the analyzed pixels are the same file.
 */
export async function downloadStorageObject(env: GoogleEnv, path: string, maxBytes: number) {
  if (!env.FIREBASE_STORAGE_BUCKET) {
    throw new ApiError(503, "STORAGE_NOT_CONFIGURED", "Server image storage access is not configured.");
  }
  const token = await getAccessToken(env);
  const base = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(env.FIREBASE_STORAGE_BUCKET)}/o/${encodeURIComponent(path)}`;
  const metaResponse = await fetch(base, { headers: { Authorization: `Bearer ${token}` } });
  if (metaResponse.status === 404) throw new ApiError(404, "IMAGE_NOT_FOUND", "The uploaded image was not found. Please upload it again.");
  if (!metaResponse.ok) {
    console.error("Storage metadata request failed", metaResponse.status);
    throw new ApiError(502, "STORAGE_READ_FAILED", "The uploaded image could not be read.");
  }
  const meta = await metaResponse.json() as { size?: string; contentType?: string; generation?: string };
  const size = Number(meta.size);
  if (!Number.isFinite(size) || size <= 0 || size > maxBytes) {
    throw new ApiError(413, "IMAGE_TOO_LARGE", "Image must be non-empty and within the size limit.");
  }
  // Pin the generation so a concurrent overwrite cannot swap the pixels.
  const mediaUrl = `${base}?alt=media${meta.generation ? `&generation=${encodeURIComponent(meta.generation)}` : ""}`;
  const mediaResponse = await fetch(mediaUrl, { headers: { Authorization: `Bearer ${token}` } });
  if (!mediaResponse.ok) {
    console.error("Storage download failed", mediaResponse.status);
    throw new ApiError(502, "STORAGE_READ_FAILED", "The uploaded image could not be read.");
  }
  const bytes = new Uint8Array(await mediaResponse.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > maxBytes) {
    throw new ApiError(413, "IMAGE_TOO_LARGE", "Image must be non-empty and within the size limit.");
  }
  return { bytes, contentType: String(meta.contentType || "") };
}

/** Marks a number that must be stored as a Firestore integer. */
export class FsInt { constructor(public readonly value: number) {} }

type FsValue = Record<string, unknown>;
export function toFirestoreValue(value: unknown): FsValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (value instanceof FsInt) return { integerValue: String(Math.trunc(value.value)) };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Cannot store a non-finite number");
    return { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object") {
    return { mapValue: { fields: toFirestoreFields(value as Record<string, unknown>) } };
  }
  throw new Error(`Unsupported Firestore value type: ${typeof value}`);
}
export function toFirestoreFields(data: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) fields[key] = toFirestoreValue(value);
  }
  return fields;
}

/** Creates a document; fails with 409 if the ID already exists (idempotent retries). */
export async function createFirestoreDocument(env: GoogleEnv, collection: string, id: string, data: Record<string, unknown>) {
  const token = await getAccessToken(env);
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents/${collection}?documentId=${encodeURIComponent(id)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: toFirestoreFields(data) })
  });
  if (response.status === 409) {
    throw new ApiError(409, "SCAN_ALREADY_SAVED", "This image was already analyzed. Open Scan history to see the saved result.");
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Firestore write failed", response.status, detail.slice(0, 500));
    throw new ApiError(502, "DATABASE_WRITE_FAILED", "Could not save the scan record. Please try again.");
  }
}

function documentUrl(env: GoogleEnv, collection: string, id: string) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents/${collection}/${encodeURIComponent(id)}`;
}

/** Reads top-level string fields of a document; null if it does not exist. */
export async function getFirestoreStrings(env: GoogleEnv, collection: string, id: string): Promise<Record<string, string> | null> {
  const token = await getAccessToken(env);
  const response = await fetch(documentUrl(env, collection, id), { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) return null;
  if (!response.ok) {
    console.error("Firestore read failed", response.status);
    throw new ApiError(502, "DATABASE_READ_FAILED", "Could not read the scan record. Please try again.");
  }
  const body = await response.json() as { fields?: Record<string, { stringValue?: string }> };
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(body.fields || {})) {
    if (typeof value?.stringValue === "string") out[key] = value.stringValue;
  }
  return out;
}

export async function deleteFirestoreDocument(env: GoogleEnv, collection: string, id: string) {
  const token = await getAccessToken(env);
  const response = await fetch(`${documentUrl(env, collection, id)}?currentDocument.exists=true`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` }
  });
  if (response.status === 404) throw new ApiError(404, "SCAN_NOT_FOUND", "This scan no longer exists.");
  if (!response.ok) {
    console.error("Firestore delete failed", response.status);
    throw new ApiError(502, "DATABASE_WRITE_FAILED", "Could not delete the scan record. Please try again.");
  }
}
