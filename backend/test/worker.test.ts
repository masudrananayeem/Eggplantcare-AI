/**
 * End-to-end test of POST /api/scans with every external service mocked:
 * Firebase token verification, Google OAuth, Cloud Storage, inference, Firestore.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("jose", async importOriginal => {
  const actual = await importOriginal<typeof import("jose")>();
  return {
    ...actual,
    createRemoteJWKSet: () => (() => undefined),
    jwtVerify: async (token: string) => {
      if (token !== "good-token") throw new Error("bad token");
      return { payload: { sub: "user-1" } };
    }
  };
});

const worker = (await import("../src/index")).default;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6]);
let privateKeyPem = "";
let calls: { url: string; init?: RequestInit }[] = [];
let inferenceBody: unknown;
let storedDoc: any;

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true, ["sign", "verify"]
  );
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  privateKeyPem = `-----BEGIN PRIVATE KEY-----\\n${der.toString("base64").match(/.{1,64}/g)!.join("\\n")}\\n-----END PRIVATE KEY-----\\n`;
});

const env = () => ({
  FIREBASE_PROJECT_ID: "demo-project",
  FIREBASE_STORAGE_BUCKET: "demo-project.firebasestorage.app",
  FIREBASE_CLIENT_EMAIL: "worker@demo-project.iam.gserviceaccount.com",
  FIREBASE_PRIVATE_KEY: privateKeyPem,
  AI_INFERENCE_URL: "https://infer.example/predict",
  ALLOWED_ORIGINS: "http://localhost:5173"
});

beforeEach(() => {
  calls = [];
  storedDoc = null;
  inferenceBody = {
    contractVersion: "bi-ede-inference/2",
    classOrder: ["healthy", "fungal", "mosaic_virus"],
    probabilities: [0.15, 0.25, 0.6],
    members: [{ name: "convnext_tiny", probabilities: [0.1, 0.2, 0.7] }],
    fusion: { method: "uniform_soft_voting" },
    model: { bundleId: "test-bundle", seed: 42, inputSize: 224, dummy: true },
    timingMs: 12
  };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "gtoken", expires_in: 3600 });
    if (url.includes("/storage/v1/b/") && url.includes("alt=media")) return new Response(JPEG);
    if (url.includes("/storage/v1/b/")) return Response.json({ size: String(JPEG.length), contentType: "image/jpeg", generation: "7" });
    if (url === "https://infer.example/predict") return Response.json(inferenceBody);
    if (url.startsWith("https://firestore.googleapis.com/")) {
      storedDoc = JSON.parse(String(init?.body));
      return Response.json({ name: "doc" });
    }
    return new Response("unexpected", { status: 500 });
  });
});

const post = (body: unknown, token = "good-token") => new Request("https://api.example/api/scans", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, Origin: "http://localhost:5173" },
  body: JSON.stringify(body)
});

describe("POST /api/scans", () => {
  it("analyzes the stored image and writes a traceable record", async () => {
    const res = await worker.fetch(post({ imagePath: "leaf-images/user-1/abc-leaf.jpg" }), env());
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173");
    const { result } = await res.json() as any;
    expect(result.classId).toBe("mosaic_virus");
    expect(result.disease).toBe("Mosaic Virus");
    expect(result.imageSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.id).toMatch(/^[a-f0-9]{32}$/);
    // Inference received the exact stored bytes.
    const inferCall = calls.find(c => c.url === "https://infer.example/predict")!;
    expect(JSON.parse(String(inferCall.init!.body)).imageBase64).toBe(Buffer.from(JPEG).toString("base64"));
    // Download pinned to generation.
    expect(calls.some(c => c.url.includes("alt=media&generation=7"))).toBe(true);
    // Firestore record typing.
    expect(storedDoc.fields.userId).toEqual({ stringValue: "user-1" });
    expect(storedDoc.fields.createdAtMs.integerValue).toMatch(/^\d+$/);
    expect(storedDoc.fields.model.mapValue.fields.seed).toEqual({ integerValue: "42" });
    expect(storedDoc.fields.probabilities.mapValue.fields.mosaic_virus).toEqual({ doubleValue: 0.6 });
  });

  it("rejects missing auth", async () => {
    const res = await worker.fetch(post({ imagePath: "leaf-images/user-1/a.jpg" }, "bad"), env());
    expect(res.status).toBe(401);
  });

  it("rejects another user's image path", async () => {
    const res = await worker.fetch(post({ imagePath: "leaf-images/user-2/a.jpg" }), env());
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("returns 503 when the model is not configured", async () => {
    const res = await worker.fetch(post({ imagePath: "leaf-images/user-1/a.jpg" }), { ...env(), AI_INFERENCE_URL: undefined });
    expect(res.status).toBe(503);
    expect((await res.json() as any).code).toBe("AI_NOT_CONFIGURED");
  });

  it("refuses to save an out-of-study class", async () => {
    inferenceBody = { classId: "early_blight", disease: "Early blight", confidence: 0.94 };
    const res = await worker.fetch(post({ imagePath: "leaf-images/user-1/a.jpg" }), env());
    expect(res.status).toBe(502);
    expect(storedDoc).toBeNull();
  });

  it("rejects bodies that still contain base64 image data", async () => {
    const res = await worker.fetch(post({ imagePath: "leaf-images/user-1/a.jpg", imageBase64: "x".repeat(5000) }), env());
    expect(res.status).toBe(413);
  });

  it("applies the optional rate limiter", async () => {
    const res = await worker.fetch(post({ imagePath: "leaf-images/user-1/a.jpg" }), {
      ...env(), SCAN_RATE_LIMITER: { limit: async () => ({ success: false }) }
    });
    expect(res.status).toBe(429);
  });
});

describe("GET /api/health", () => {
  it("reports configuration without secrets", async () => {
    const res = await worker.fetch(new Request("https://api.example/api/health"), env());
    const body = await res.json() as any;
    expect(body).toMatchObject({ ok: true, aiConfigured: true, databaseConfigured: true, storageConfigured: true, classOrder: ["healthy", "fungal", "mosaic_virus"] });
    expect(JSON.stringify(body)).not.toContain("PRIVATE KEY");
  });
});

describe("DELETE /api/scans/:id", () => {
  const del = (id: string, token = "good-token") => new Request(`https://api.example/api/scans/${id}`, {
    method: "DELETE", headers: { Authorization: `Bearer ${token}` }
  });
  const withDoc = (doc: Record<string, unknown> | null) => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "gtoken", expires_in: 3600 });
      if (url.startsWith("https://firestore.googleapis.com/") && (!init?.method || init.method === "GET")) {
        return doc ? Response.json({ fields: doc }) : new Response("{}", { status: 404 });
      }
      if (url.startsWith("https://firestore.googleapis.com/") && init?.method === "DELETE") return new Response("{}");
      return new Response("unexpected", { status: 500 });
    });
  };

  it("deletes the caller's own scan and returns the image path", async () => {
    withDoc({ userId: { stringValue: "user-1" }, imagePath: { stringValue: "leaf-images/user-1/a.jpg" } });
    const res = await worker.fetch(del("abc123"), env());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true, imagePath: "leaf-images/user-1/a.jpg" });
    expect(calls.some(c => c.init?.method === "DELETE" && c.url.includes("currentDocument.exists=true"))).toBe(true);
  });

  it("returns 404 for another user's scan and does not delete it", async () => {
    withDoc({ userId: { stringValue: "user-2" }, imagePath: { stringValue: "leaf-images/user-2/a.jpg" } });
    const res = await worker.fetch(del("abc123"), env());
    expect(res.status).toBe(404);
    expect(calls.some(c => c.init?.method === "DELETE")).toBe(false);
  });

  it("returns 404 for a missing scan", async () => {
    withDoc(null);
    expect((await worker.fetch(del("missing"), env())).status).toBe(404);
  });

  it("requires sign-in and a safe ID", async () => {
    withDoc(null);
    expect((await worker.fetch(del("abc", "bad"), env())).status).toBe(401);
    expect((await worker.fetch(del("../users"), env())).status).toBe(404);
  });
});

describe("POST /api/scans/:id/explain", () => {
  const explainBody = {
    method: "occlusion", grid: 7, targetClass: "mosaic_virus", baseProbability: 0.6, dummy: true, timingMs: 120.4,
    cells: [{ x: 0, y: 0, w: 0.5, h: 0.5, drop: 0.12 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5, drop: -0.02 }]
  };
  const stub = (doc: Record<string, unknown> | null, explain: unknown = explainBody) => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.startsWith("https://oauth2.googleapis.com/token")) return Response.json({ access_token: "gtoken", expires_in: 3600 });
      if (url.startsWith("https://firestore.googleapis.com/")) return doc ? Response.json({ fields: doc }) : new Response("{}", { status: 404 });
      if (url.includes("/storage/v1/b/") && url.includes("alt=media")) return new Response(JPEG);
      if (url.includes("/storage/v1/b/")) return Response.json({ size: String(JPEG.length), contentType: "image/jpeg", generation: "3" });
      if (url === "https://infer.example/explain") return Response.json(explain);
      return new Response("unexpected", { status: 500 });
    });
  };
  const req = (id = "abc", token = "good-token") => new Request(`https://api.example/api/scans/${id}/explain`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  const owned = { userId: { stringValue: "user-1" }, imagePath: { stringValue: "leaf-images/user-1/a.jpg" }, classId: { stringValue: "mosaic_virus" } };

  it("returns a validated map for the owner's scan, targeting the saved class", async () => {
    stub(owned);
    const res = await worker.fetch(req(), env());
    expect(res.status).toBe(200);
    const { explanation } = await res.json() as any;
    expect(explanation.cells).toHaveLength(2);
    expect(explanation.targetClass).toBe("mosaic_virus");
    const sent = JSON.parse(String(calls.find(c => c.url === "https://infer.example/explain")!.init!.body));
    expect(sent.targetClass).toBe("mosaic_virus");
    expect(sent.imageBase64).toBe(Buffer.from(JPEG).toString("base64"));
  });

  it("hides other users' scans", async () => {
    stub({ ...owned, userId: { stringValue: "user-2" } });
    expect((await worker.fetch(req(), env())).status).toBe(404);
    expect(calls.some(c => c.url.includes("/explain"))).toBe(false);
  });

  it("rejects malformed maps", async () => {
    stub(owned, { ...explainBody, cells: [{ x: 2, y: 0, w: 0.5, h: 0.5, drop: 0.1 }] });
    expect((await worker.fetch(req(), env())).status).toBe(502);
    stub(owned, { ...explainBody, targetClass: "white_mold" });
    expect((await worker.fetch(req(), env())).status).toBe(502);
  });
});
