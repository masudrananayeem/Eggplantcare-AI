import { createRemoteJWKSet, importPKCS8, jwtVerify, SignJWT } from "jose";

interface Env {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL?: string;
  FIREBASE_PRIVATE_KEY?: string;
  AI_INFERENCE_URL?: string;
  AI_INFERENCE_TOKEN?: string;
  ALLOWED_ORIGINS?: string;
  MAX_IMAGE_BYTES?: string;
  ENVIRONMENT?: string;
}
type Prediction = { classId: string; disease: string; confidence: number };
const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
const MAX_DEFAULT = 8 * 1024 * 1024;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const corsOrigin = allowed.includes(origin) ? origin : "";
    const cors = {
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/health" && request.method === "GET") {
        return json({
          ok: true,
          service: "eggplantcare-api",
          aiConfigured: Boolean(env.AI_INFERENCE_URL),
          databaseConfigured: Boolean(env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY),
          environment: env.ENVIRONMENT || "production"
        }, 200, cors);
      }

      if (url.pathname === "/api/scans" && request.method === "POST") {
        const user = await authenticate(request, env);
        if (!user) return json({ code: "UNAUTHORIZED", message: "Please sign in to analyze a leaf." }, 401, cors);

        const contentLength = Number(request.headers.get("Content-Length") || 0);
        const configuredMax = Number(env.MAX_IMAGE_BYTES || MAX_DEFAULT);
        const maxBytes = Number.isFinite(configuredMax) && configuredMax > 0
          ? Math.max(1024, Math.min(configuredMax, 20 * 1024 * 1024))
          : MAX_DEFAULT;
        if (contentLength && contentLength > Math.ceil(maxBytes * 1.4) + 8192) {
          return json({ code: "IMAGE_TOO_LARGE", message: "Image exceeds the configured size limit." }, 413, cors);
        }

        const contentType = request.headers.get("Content-Type") || "";
        if (!contentType.toLowerCase().includes("application/json")) {
          return json({ code: "INVALID_CONTENT_TYPE", message: "Send the image as application/json." }, 415, cors);
        }

        let body: { imageBase64?: string; mimeType?: string; imagePath?: string };
        try {
          body = await request.json() as typeof body;
        } catch {
          return json({ code: "INVALID_JSON", message: "Request body must be valid JSON." }, 400, cors);
        }

        if (typeof body.imageBase64 !== "string" || typeof body.mimeType !== "string") {
          return json({ code: "INVALID_IMAGE", message: "Image data and MIME type are required." }, 400, cors);
        }
        if (!["image/jpeg", "image/png", "image/webp"].includes(body.mimeType)) {
          return json({ code: "UNSUPPORTED_IMAGE", message: "Only JPEG, PNG and WebP images are supported." }, 415, cors);
        }
        if (typeof body.imagePath !== "string" ||
            !body.imagePath.startsWith(`leaf-images/${user.uid}/`) ||
            body.imagePath.includes("..") ||
            body.imagePath.split("/").length !== 3) {
          return json({ code: "INVALID_IMAGE_PATH", message: "Image path is not owned by the signed-in account." }, 400, cors);
        }
        const base64 = body.imageBase64.replace(/^data:image\/[^;]+;base64,/i, "");
        if (!base64 || base64.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) {
          return json({ code: "INVALID_IMAGE", message: "Image data is not valid base64." }, 400, cors);
        }
        const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
        const estimatedBytes = Math.floor(base64.length * 3 / 4) - padding;
        if (estimatedBytes <= 0 || estimatedBytes > maxBytes) {
          return json({ code: "IMAGE_TOO_LARGE", message: "Image must be non-empty and within the configured size limit." }, 413, cors);
        }
        if (!hasExpectedSignature(base64, body.mimeType)) {
          return json({ code: "IMAGE_MIME_MISMATCH", message: "The file content does not match its image type." }, 415, cors);
        }
        if (!env.AI_INFERENCE_URL) {
          return json({ code: "AI_NOT_CONFIGURED", message: "AI model integration is not configured yet. Ask the administrator to connect the trained model." }, 503, cors);
        }

        const predictions = await infer(base64, body.mimeType, env);
        const primary = predictions[0];
        const result = {
          id: crypto.randomUUID(),
          ...primary,
          topPredictions: predictions,
          createdAt: new Date().toISOString(),
          imagePath: body.imagePath,
          status: "completed" as const
        };
        await saveScanToFirestore(result, user.uid, env);
        return json({ result }, 200, cors);
      }

      // Scan records are written by the authenticated Worker. These legacy
      // routes intentionally do not return fake empty data.
      if (url.pathname === "/api/scans" && request.method === "GET") {
        return json({ code: "USE_FIREBASE_HISTORY", message: "Scan history is loaded securely from Firestore by the frontend." }, 501, cors);
      }
      if (url.pathname === "/api/dashboard" && request.method === "GET") {
        return json({ code: "USE_FIREBASE_DASHBOARD", message: "Dashboard statistics are calculated from the signed-in user's Firestore records." }, 501, cors);
      }
      if (url.pathname.startsWith("/api/admin/")) {
        return json({ code: "ADMIN_API_NOT_IMPLEMENTED", message: "Admin reporting currently uses Firebase custom-claim protected Firestore reads." }, 501, cors);
      }
      return json({ code: "NOT_FOUND", message: "Route not found." }, 404, cors);
    } catch (error) {
      console.error("API error", error);
      const message = error instanceof Error ? error.message : "Unexpected server error.";
      if (message.includes("Inference service returned")) {
        return json({ code: "INFERENCE_FAILED", message: "The AI model service could not complete this analysis. Try again later." }, 502, cors);
      }
      if (error instanceof Error && error.name === "TimeoutError") {
        return json({ code: "INFERENCE_TIMEOUT", message: "The AI model took too long to respond. Please try again." }, 504, cors);
      }
      return json({ code: "INTERNAL_ERROR", message: "An unexpected server error occurred." }, 500, cors);
    }
  }
};

function hasExpectedSignature(base64: string, mimeType: string): boolean {
  try {
    const bytes = Uint8Array.from(atob(base64.slice(0, 32)), c => c.charCodeAt(0));
    if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (mimeType === "image/png") return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v);
    if (mimeType === "image/webp") return String.fromCharCode(...bytes.slice(0,4)) === "RIFF" && String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
    return false;
  } catch { return false; }
}

async function infer(imageBase64: string, mimeType: string, env: Env): Promise<Prediction[]> {
  const response = await fetch(env.AI_INFERENCE_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(env.AI_INFERENCE_TOKEN ? { Authorization: `Bearer ${env.AI_INFERENCE_TOKEN}` } : {}) },
    body: JSON.stringify({ imageBase64, mimeType }),
    signal: AbortSignal.timeout(45000)
  });
  if (!response.ok) throw new Error(`Inference service returned ${response.status}`);
  const raw = await response.json() as any;
  const source = Array.isArray(raw.topPredictions) ? raw.topPredictions : [raw];
  const predictions = source.slice(0, 5).map((item: any) => ({
    disease: String(item.disease || item.label || ""),
    classId: String(item.classId || item.class_id || ""),
    confidence: Number(item.confidence)
  })).filter((item: Prediction) =>
    item.disease && item.classId && Number.isFinite(item.confidence) && item.confidence >= 0 && item.confidence <= 1
  );
  if (!predictions.length) throw new Error("Invalid inference response");
  return predictions;
}

let firestoreTokenCache: { token: string; expiresAt: number } | null = null;

async function getFirestoreAccessToken(env: Env): Promise<string> {
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new Error("Firestore server credentials are not configured");
  }
  if (firestoreTokenCache && firestoreTokenCache.expiresAt > Date.now() + 60_000) {
    return firestoreTokenCache.token;
  }
  const privateKeyPem = env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n");
  const privateKey = await importPKCS8(privateKeyPem, "RS256");
  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/datastore"
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(env.FIREBASE_CLIENT_EMAIL)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey);

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  if (!tokenResponse.ok) throw new Error("Could not obtain Firestore access token");
  const tokenPayload = await tokenResponse.json() as { access_token?: string; expires_in?: number };
  if (!tokenPayload.access_token) throw new Error("Google OAuth response did not include an access token");
  firestoreTokenCache = {
    token: tokenPayload.access_token,
    expiresAt: Date.now() + Math.max(60, tokenPayload.expires_in || 3600) * 1000
  };
  return tokenPayload.access_token;
}

async function saveScanToFirestore(
  result: { id: string; disease: string; classId: string; confidence: number; topPredictions: Prediction[]; createdAt: string; imagePath: string; status: "completed" },
  uid: string,
  env: Env
) {
  const accessToken = await getFirestoreAccessToken(env);
  const createdAtMs = Date.parse(result.createdAt);
  const fields = {
    id: { stringValue: result.id },
    disease: { stringValue: result.disease },
    classId: { stringValue: result.classId },
    confidence: { doubleValue: result.confidence },
    topPredictions: {
      arrayValue: {
        values: result.topPredictions.map(item => ({
          mapValue: {
            fields: {
              classId: { stringValue: item.classId },
              disease: { stringValue: item.disease },
              confidence: { doubleValue: item.confidence }
            }
          }
        }))
      }
    },
    createdAt: { stringValue: result.createdAt },
    createdAtMs: { integerValue: String(createdAtMs) },
    imagePath: { stringValue: result.imagePath },
    status: { stringValue: result.status },
    userId: { stringValue: uid }
  };
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents/scans?documentId=${encodeURIComponent(result.id)}`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ fields })
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Firestore scan persistence failed", response.status, detail.slice(0, 500));
    throw new Error("Could not save the scan record. Please try again.");
  }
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
