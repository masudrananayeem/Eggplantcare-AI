import type { ScanResult, DashboardStats } from "./types";
import { auth } from "./firebase";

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
  const base64 = await fileToBase64(file);
  return request("/api/scans", {
    method: "POST",
    body: JSON.stringify({ imageBase64: base64, mimeType: file.type, fileName: file.name })
  });
}

export async function getMyScans(): Promise<{ scans: ScanResult[] }> {
  return request("/api/scans");
}

export async function getDashboardStats(): Promise<{ stats: DashboardStats }> {
  return request("/api/dashboard");
}

export async function getAdminOverview() {
  return request<{ users: number; scans: number; diseaseBreakdown: { name: string; count: number }[] }>("/api/admin/overview");
}

export async function getAdminScans() {
  return request<{ scans: (ScanResult & { userId: string })[] }>("/api/admin/scans");
}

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
