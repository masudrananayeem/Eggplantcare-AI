import { createRemoteJWKSet, jwtVerify } from "jose";
import { ApiError } from "./errors";
import { CONTRACT_V2, normalizeInference, parseClassOrder, type NormalizedInference } from "./contract";
import { ALLOWED_IMAGE_TYPES, bytesToBase64, hasExpectedSignature, isOwnedLeafImagePath, sha256Hex } from "./image";
import { createFirestoreDocument, deleteFirestoreDocument, downloadStorageObject, FsInt, getFirestoreStrings, type GoogleEnv } from "./google";

interface RateLimiter { limit(options: { key: string }): Promise<{ success: boolean }> }

export interface Env extends GoogleEnv {
  AI_INFERENCE_URL?: string;
  AI_INFERENCE_TOKEN?: string;
  AI_MODEL_INFO_URL?: string;
  AI_EXPLAIN_URL?: string;
  AI_TIMEOUT_MS?: string;
  ALLOWED_ORIGINS?: string;
  MAX_IMAGE_BYTES?: string;
  CLASS_ORDER?: string;
  ENVIRONMENT?: string;
  /** Optional Cloudflare rate-limit binding (see wrangler.toml). */
  SCAN_RATE_LIMITER?: RateLimiter;
}

const MAX_DEFAULT = 8 * 1024 * 1024;
const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const cors: Record<string, string> = {
      "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    if (allowed.includes(origin)) cors["Access-Control-Allow-Origin"] = origin;
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        return json({
          ok: true,
          service: "eggplantcare-api",
          aiConfigured: Boolean(env.AI_INFERENCE_URL),
          databaseConfigured: Boolean(env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY),
          storageConfigured: Boolean(env.FIREBASE_STORAGE_BUCKET && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY),
          rateLimited: Boolean(env.SCAN_RATE_LIMITER),
          classOrder: parseClassOrder(env.CLASS_ORDER),
          contractVersion: CONTRACT_V2,
          environment: env.ENVIRONMENT || "production"
        }, 200, cors);
      }

      if (url.pathname === "/api/model" && request.method === "GET") {
        return json(await getModelInfo(env), 200, { ...cors, "Cache-Control": "public, max-age=300" });
      }

      if (url.pathname === "/api/scans" && request.method === "POST") {
        return json(await createScan(request, env), 200, cors);
      }

      const scanMatch = url.pathname.match(/^\/api\/scans\/([A-Za-z0-9_-]{1,64})$/);
      const explainMatch = url.pathname.match(/^\/api\/scans\/([A-Za-z0-9_-]{1,64})\/explain$/);
      if (explainMatch && request.method === "POST") {
        return json(await explainScan(request, env, explainMatch[1]), 200, cors);
      }
      if (scanMatch && request.method === "DELETE") {
        return json(await deleteScan(request, env, scanMatch[1]), 200, cors);
      }

      if (url.pathname === "/api/scans" && request.method === "GET") {
        return json({ code: "USE_FIREBASE_HISTORY", message: "Scan history is loaded securely from Firestore by the frontend." }, 501, cors);
      }
      if (url.pathname.startsWith("/api/admin/")) {
        return json({ code: "ADMIN_API_NOT_IMPLEMENTED", message: "Admin reporting uses Firebase custom-claim protected Firestore reads." }, 501, cors);
      }
      return json({ code: "NOT_FOUND", message: "Route not found." }, 404, cors);
    } catch (error) {
      if (error instanceof ApiError) return json({ code: error.code, message: error.message }, error.status, cors);
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        return json({ code: "INFERENCE_TIMEOUT", message: "The AI model took too long to respond. Please try again." }, 504, cors);
      }
      console.error("Unhandled API error", error);
      return json({ code: "INTERNAL_ERROR", message: "An unexpected server error occurred." }, 500, cors);
    }
  }
};

function maxImageBytes(env: Env) {
  const configured = Number(env.MAX_IMAGE_BYTES || MAX_DEFAULT);
  return Number.isFinite(configured) && configured > 0 ? Math.max(1024, Math.min(configured, 20 * 1024 * 1024)) : MAX_DEFAULT;
}

async function createScan(request: Request, env: Env) {
  const user = await authenticate(request, env);
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "Please sign in to analyze a leaf.");

  if (env.SCAN_RATE_LIMITER) {
    const { success } = await env.SCAN_RATE_LIMITER.limit({ key: user.uid });
    if (!success) throw new ApiError(429, "RATE_LIMITED", "Too many scans in a short time. Please wait a minute and try again.");
  }

  if (Number(request.headers.get("Content-Length") || 0) > 4096) {
    throw new ApiError(413, "REQUEST_TOO_LARGE", "Send only the uploaded image path, not the image data.");
  }
  if (!(request.headers.get("Content-Type") || "").toLowerCase().includes("application/json")) {
    throw new ApiError(415, "INVALID_CONTENT_TYPE", "Send the request as application/json.");
  }
  const text = await request.text();
  if (text.length > 4096) throw new ApiError(413, "REQUEST_TOO_LARGE", "Send only the uploaded image path, not the image data.");
  let body: { imagePath?: unknown };
  try { body = JSON.parse(text) as typeof body; }
  catch { throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON."); }

  if (!isOwnedLeafImagePath(body.imagePath, user.uid)) {
    throw new ApiError(400, "INVALID_IMAGE_PATH", "Image path is not owned by the signed-in account.");
  }
  if (!env.AI_INFERENCE_URL) {
    throw new ApiError(503, "AI_NOT_CONFIGURED", "AI model integration is not configured yet. Ask the administrator to connect the trained model.");
  }
  const classOrder = parseClassOrder(env.CLASS_ORDER);
  const imagePath = body.imagePath;

  const { bytes, contentType } = await downloadStorageObject(env, imagePath, maxImageBytes(env));
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(contentType)) {
    throw new ApiError(415, "UNSUPPORTED_IMAGE", "Only JPEG, PNG and WebP images are supported.");
  }
  if (!hasExpectedSignature(bytes, contentType)) {
    throw new ApiError(415, "IMAGE_MIME_MISMATCH", "The file content does not match its image type.");
  }
  const [imageSha256, scanId] = await Promise.all([
    sha256Hex(bytes),
    // Deterministic ID: retrying the same upload cannot create duplicate records.
    sha256Hex(`${user.uid}/${imagePath}`).then(h => h.slice(0, 32))
  ]);

  const inference = await infer(bytesToBase64(bytes), contentType, env, classOrder);
  const createdAt = new Date().toISOString();
  const result = buildScanResult(scanId, inference, { createdAt, imagePath, imageSha256 });

  await createFirestoreDocument(env, "scans", scanId, {
    ...result,
    createdAtMs: new FsInt(Date.parse(createdAt)),
    inferenceMs: result.inferenceMs === null ? null : new FsInt(result.inferenceMs),
    model: result.model ? {
      ...result.model,
      seed: result.model.seed === undefined ? undefined : new FsInt(result.model.seed),
      inputSize: result.model.inputSize === undefined ? undefined : new FsInt(result.model.inputSize)
    } : null,
    userId: user.uid
  });
  return { result };
}

/**
 * On-demand occlusion map for one of the caller's scans. Nothing is stored.
 * The image is read from Storage again so the map is computed on exactly the analyzed file.
 */
async function explainScan(request: Request, env: Env, scanId: string) {
  const user = await authenticate(request, env);
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "Please sign in.");
  if (env.SCAN_RATE_LIMITER) {
    const { success } = await env.SCAN_RATE_LIMITER.limit({ key: user.uid });
    if (!success) throw new ApiError(429, "RATE_LIMITED", "Too many requests in a short time. Please wait a minute and try again.");
  }
  if (!env.AI_INFERENCE_URL) throw new ApiError(503, "AI_NOT_CONFIGURED", "AI model integration is not configured yet.");
  const classOrder = parseClassOrder(env.CLASS_ORDER);
  const record = await getFirestoreStrings(env, "scans", scanId);
  if (!record || record.userId !== user.uid || !isOwnedLeafImagePath(record.imagePath, user.uid)) {
    throw new ApiError(404, "SCAN_NOT_FOUND", "This scan was not found in your history.");
  }
  const { bytes, contentType } = await downloadStorageObject(env, record.imagePath, maxImageBytes(env));
  if (!hasExpectedSignature(bytes, contentType)) throw new ApiError(415, "IMAGE_MIME_MISMATCH", "The file content does not match its image type.");
  const target = classOrder.includes(record.classId) ? record.classId : undefined;

  const explainUrl = env.AI_EXPLAIN_URL || env.AI_INFERENCE_URL.replace(/\/predict\/?$/, "/explain");
  const timeout = Math.min(Math.max(Number(env.AI_TIMEOUT_MS) || 60_000, 5_000), 120_000) + 30_000;
  const response = await fetch(explainUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(env.AI_INFERENCE_TOKEN ? { Authorization: `Bearer ${env.AI_INFERENCE_TOKEN}` } : {}) },
    body: JSON.stringify({ imageBase64: bytesToBase64(bytes), mimeType: contentType, targetClass: target }),
    signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) {
    console.error("Explain service error", response.status);
    throw new ApiError(502, "EXPLAIN_FAILED", "The model service could not create the explanation map.");
  }
  let raw: unknown;
  try { raw = await response.json(); }
  catch { throw new ApiError(502, "INVALID_INFERENCE_RESPONSE", "The model service returned invalid JSON."); }
  return { explanation: normalizeExplanation(raw, classOrder) };
}

export function normalizeExplanation(raw: unknown, classOrder: string[]) {
  const bad = () => new ApiError(502, "INVALID_INFERENCE_RESPONSE", "The model service returned an invalid explanation.");
  const body = (raw || {}) as Record<string, unknown>;
  if (body.method !== "occlusion" || !Number.isInteger(body.grid) || typeof body.targetClass !== "string" || !classOrder.includes(body.targetClass)) throw bad();
  if (!Array.isArray(body.cells) || body.cells.length > 100) throw bad();
  const unit = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1.0001;
  const cells = body.cells.map(c => {
    const cell = (c || {}) as Record<string, unknown>;
    if (![cell.x, cell.y, cell.w, cell.h].every(unit) || typeof cell.drop !== "number" || !Number.isFinite(cell.drop) || Math.abs(cell.drop) > 1) throw bad();
    return { x: cell.x as number, y: cell.y as number, w: cell.w as number, h: cell.h as number, drop: cell.drop as number };
  });
  const base = Number(body.baseProbability);
  return {
    method: "occlusion" as const,
    grid: body.grid as number,
    targetClass: body.targetClass,
    baseProbability: Number.isFinite(base) ? base : null,
    cells,
    dummy: body.dummy === true,
    timingMs: Number.isFinite(Number(body.timingMs)) ? Math.round(Number(body.timingMs)) : null
  };
}

/**
 * Deletes the caller's own scan record. The browser then deletes the image itself
 * (Storage rules allow the owner to delete), so the Worker keeps read-only Storage access.
 */
async function deleteScan(request: Request, env: Env, scanId: string) {
  const user = await authenticate(request, env);
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "Please sign in.");
  const record = await getFirestoreStrings(env, "scans", scanId);
  // Same response for "missing" and "someone else's" so IDs cannot be probed.
  if (!record || record.userId !== user.uid) throw new ApiError(404, "SCAN_NOT_FOUND", "This scan was not found in your history.");
  await deleteFirestoreDocument(env, "scans", scanId);
  const imagePath = isOwnedLeafImagePath(record.imagePath, user.uid) ? record.imagePath : null;
  return { deleted: true, imagePath };
}

export function buildScanResult(
  id: string,
  inference: NormalizedInference,
  extra: { createdAt: string; imagePath: string; imageSha256: string }
) {
  return {
    id,
    classId: inference.classId,
    disease: inference.disease,
    confidence: inference.confidence,
    topPredictions: inference.topPredictions,
    probabilities: inference.probabilities,
    members: inference.members,
    fusionMethod: inference.fusionMethod,
    model: inference.model,
    contractVersion: inference.contractVersion,
    inferenceMs: inference.inferenceMs,
    createdAt: extra.createdAt,
    imagePath: extra.imagePath,
    imageSha256: extra.imageSha256,
    status: "completed" as const
  };
}

async function infer(imageBase64: string, mimeType: string, env: Env, classOrder: string[]): Promise<NormalizedInference> {
  const timeout = Math.min(Math.max(Number(env.AI_TIMEOUT_MS) || 60_000, 5_000), 120_000);
  const response = await fetch(env.AI_INFERENCE_URL!, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(env.AI_INFERENCE_TOKEN ? { Authorization: `Bearer ${env.AI_INFERENCE_TOKEN}` } : {})
    },
    body: JSON.stringify({ imageBase64, mimeType }),
    signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) {
    console.error("Inference service error", response.status);
    throw new ApiError(502, "INFERENCE_FAILED", "The AI model service could not complete this analysis. Try again later.");
  }
  let raw: unknown;
  try { raw = await response.json(); }
  catch { throw new ApiError(502, "INVALID_INFERENCE_RESPONSE", "The AI model service returned invalid JSON."); }
  return normalizeInference(raw, classOrder);
}

let modelInfoCache: { body: unknown; expiresAt: number } | null = null;

/** Public, non-sensitive model-card metadata from the inference service. */
async function getModelInfo(env: Env) {
  if (!env.AI_INFERENCE_URL) return { configured: false };
  if (modelInfoCache && modelInfoCache.expiresAt > Date.now()) return modelInfoCache.body;
  const infoUrl = env.AI_MODEL_INFO_URL || env.AI_INFERENCE_URL.replace(/\/predict\/?$/, "/model-info");
  try {
    const response = await fetch(infoUrl, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return { configured: true, reachable: false };
    const info = await response.json() as Record<string, unknown>;
    const body = { configured: true, reachable: true, info: sanitizeModelInfo(info) };
    modelInfoCache = { body, expiresAt: Date.now() + 5 * 60_000 };
    return body;
  } catch {
    return { configured: true, reachable: false };
  }
}

function sanitizeModelInfo(info: Record<string, unknown>) {
  const pick = (v: unknown, max = 160) => typeof v === "string" ? v.slice(0, max) : undefined;
  const members = Array.isArray(info.members) ? info.members.slice(0, 9).map(m => {
    const member = (m || {}) as Record<string, unknown>;
    return { name: pick(member.name, 60), sha256: pick(member.sha256, 64) };
  }) : [];
  const fusion = (info.fusion || {}) as Record<string, unknown>;
  const pre = (info.preprocessing || {}) as Record<string, unknown>;
  return {
    bundleId: pick(info.bundleId),
    dummy: info.dummy === true,
    regime: pick(info.regime, 20),
    checkpointPolicy: pick(info.checkpointPolicy, 40),
    seed: Number.isInteger(info.seed) ? info.seed : undefined,
    classOrder: Array.isArray(info.classOrder) ? info.classOrder.slice(0, 10).map(c => pick(c, 40)) : [],
    fusionMethod: pick(fusion.method, 60),
    inputSize: Number.isInteger(pre.inputSize) ? pre.inputSize : undefined,
    resizeMode: pick(pre.resizeMode, 30),
    manifestSha256: pick(info.manifestSha256, 64),
    freezeRecordSha256: pick(info.freezeRecordSha256, 64),
    members
  };
}

const firebaseJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
async function authenticate(request: Request, env: Env) {
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token || !env.FIREBASE_PROJECT_ID) return null;
  try {
    const { payload } = await jwtVerify(token, firebaseJwks, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID
    });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    return { uid: payload.sub, admin: payload.admin === true };
  } catch { return null; }
}
