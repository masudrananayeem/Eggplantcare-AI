interface Env {
  FIREBASE_PROJECT_ID: string;\n  FIREBASE_AUTH_VERIFY_URL?: string;\n  FIREBASE_AUTH_VERIFY_TOKEN?: string;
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

// Verify Firebase ID token signature against Google's published Secure Token certificates.
async function authenticate(request:Request,env:Env):Promise<AuthUser|null>{
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if(!token || !env.FIREBASE_PROJECT_ID) return null;
  const parts=token.split(".");
  if(parts.length!==3) return null;
  try{
    const header=JSON.parse(atobUrl(parts[0]));
    const payload=JSON.parse(atobUrl(parts[1]));
    if(header.alg!=="RS256" || !header.kid || payload.aud!==env.FIREBASE_PROJECT_ID || payload.iss!==`https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}` || !payload.sub || payload.exp*1000<Date.now() || payload.iat*1000>Date.now()+60000) return null;
    const certResponse=await fetch("https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com");
    if(!certResponse.ok)return null;
    const certs=await certResponse.json() as Record<string,string>;
    const cert=pemToDer(certs[header.kid]); if(!cert)return null;
    const key=await crypto.subtle.importKey("spki",cert,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    const signature=Uint8Array.from(atobUrl(parts[2]),c=>c.charCodeAt(0));
    const signed=new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,signature,signed);
    if(!valid)return null;
    // Firebase custom claims can grant admin; alternatively issue `admin: true` as a custom claim.
    return {uid:payload.sub,email:payload.email,admin:payload.admin===true};
  }catch{return null;}
}
function atobUrl(value:string){return atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"="));}
function pemToDer(pem?:string):ArrayBuffer|null{
  if(!pem)return null;
  const bytes=Uint8Array.from(atob(pem.replace(/-----BEGIN CERTIFICATE-----|-----END CERTIFICATE-----|\s/g,"")),c=>c.charCodeAt(0));
  // Certificate public key extraction requires X.509 parsing; Workers WebCrypto does not import X.509 directly.
  // Use an RSA JWK endpoint / Firebase Admin token verification service for production deployments.
  // This function intentionally returns null until a proper certificate-to-SPKI converter is configured.
  return null;
}
