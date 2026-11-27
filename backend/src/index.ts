import { createRemoteJWKSet, jwtVerify } from "jose";
interface Env {
  FIREBASE_PROJECT_ID: string;
  AI_INFERENCE_URL?: string;
  AI_INFERENCE_TOKEN?: string;
  ALLOWED_ORIGINS?: string;
  MAX_IMAGE_BYTES?: string;
  ENVIRONMENT?: string;
}
type AuthUser = { uid: string; email?: string; admin: boolean };
type Prediction = { classId: string; disease: string; confidence: number };
const json = (data: unknown, status=200, headers: HeadersInit={}) => new Response(JSON.stringify(data), { status, headers: { "Content-Type":"application/json", ...headers } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "").split(",").map(s=>s.trim()).filter(Boolean);
    const corsOrigin = allowed.includes(origin) ? origin : (env.ENVIRONMENT === "development" ? origin : "");
    const cors = { "Access-Control-Allow-Origin": corsOrigin, "Access-Control-Allow-Methods":"GET,POST,OPTIONS", "Access-Control-Allow-Headers":"Content-Type,Authorization", "Vary":"Origin" };
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health" && request.method === "GET") return json({ok:true,service:"eggplantcare-api",aiConfigured:Boolean(env.AI_INFERENCE_URL)},200,cors);
      if (url.pathname === "/api/scans" && request.method === "POST") {
        const user = await authenticate(request,env);
        if (!user) return json({code:"UNAUTHORIZED",message:"Please sign in to analyze a leaf."},401,cors);
        const body = await request.json() as {imageBase64?:string;mimeType?:string;fileName?:string};
        if (!body.imageBase64 || !body.mimeType) return json({code:"INVALID_IMAGE",message:"Image data and MIME type are required."},400,cors);
        if (!["image/jpeg","image/png","image/webp"].includes(body.mimeType)) return json({code:"UNSUPPORTED_IMAGE",message:"Only JPEG, PNG and WebP images are supported."},415,cors);
        const max = Number(env.MAX_IMAGE_BYTES || 8388608);
        const estimatedBytes = Math.floor(body.imageBase64.length*3/4);
        if (estimatedBytes > max) return json({code:"IMAGE_TOO_LARGE",message:"Image exceeds the configured 8 MB limit."},413,cors);
        if (!env.AI_INFERENCE_URL) return json({code:"AI_NOT_CONFIGURED",message:"AI model integration is pending. Configure AI_INFERENCE_URL when your model-serving endpoint is ready."},503,cors);
        const prediction = await infer(body.imageBase64,body.mimeType,env);
        const result = {id:crypto.randomUUID(),...prediction,topPredictions:[prediction],createdAt:new Date().toISOString(),status:"completed"};
        // Persist scan metadata in Firestore using the user's Firebase client in the current starter.
        // Production persistence can be added here with a service-account-backed Firestore REST client.
        return json({result},200,cors);
      }
      if (url.pathname === "/api/scans" && request.method === "GET") {
        const user = await authenticate(request,env);
        if (!user) return json({code:"UNAUTHORIZED",message:"Sign in required."},401,cors);
        return json({scans:[]},200,cors);
      }
      if (url.pathname === "/api/dashboard" && request.method === "GET") {
        const user = await authenticate(request,env);
        if (!user) return json({code:"UNAUTHORIZED",message:"Sign in required."},401,cors);
        return json({stats:{totalScans:0,healthyScans:0,diseaseScans:0,recentScans:[]}},200,cors);
      }
      if (url.pathname.startsWith("/api/admin/")) {
        const user = await authenticate(request,env);
        if (!user) return json({code:"UNAUTHORIZED",message:"Sign in required."},401,cors);
        if (!user.admin) return json({code:"FORBIDDEN",message:"Administrator access required."},403,cors);
        if (url.pathname === "/api/admin/overview") return json({users:0,scans:0,diseaseBreakdown:[]},200,cors);
        if (url.pathname === "/api/admin/scans") return json({scans:[]},200,cors);
      }
      return json({code:"NOT_FOUND",message:"Route not found."},404,cors);
    } catch (error) {
      console.error("API error",error);
      return json({code:"INTERNAL_ERROR",message:"An unexpected server error occurred."},500,cors);
    }
  }
};

async function infer(imageBase64:string,mimeType:string,env:Env):Promise<Prediction>{
  const response = await fetch(env.AI_INFERENCE_URL!,{
    method:"POST",
    headers:{"Content-Type":"application/json",...(env.AI_INFERENCE_TOKEN?{Authorization:`Bearer ${env.AI_INFERENCE_TOKEN}`}:{})},
    body:JSON.stringify({imageBase64,mimeType})
  });
  if(!response.ok) throw new Error(`Inference service returned ${response.status}`);
  const raw = await response.json() as any;
  const disease = String(raw.disease || raw.label || "");
  const classId = String(raw.classId || raw.class_id || "");
  const confidence = Number(raw.confidence);
  if(!disease || !classId || !Number.isFinite(confidence) || confidence<0 || confidence>1) throw new Error("Invalid inference response");
  return {disease,classId,confidence};
}

// Verify Firebase ID tokens against Google's published Secure Token JWK set.
const firebaseJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
async function authenticate(request:Request,env:Env):Promise<AuthUser|null>{
  const authorization=request.headers.get("Authorization")||"";
  const token=authorization.startsWith("Bearer ")?authorization.slice(7):"";
  if(!token || !env.FIREBASE_PROJECT_ID)return null;
  try{
    const {payload}=await jwtVerify(token,firebaseJwks,{
      issuer:`https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience:env.FIREBASE_PROJECT_ID
    });
    if(typeof payload.sub!=="string" || !payload.sub)return null;
    return {uid:payload.sub,email:typeof payload.email==="string"?payload.email:undefined,admin:payload.admin===true};
  }catch{return null;}
}
