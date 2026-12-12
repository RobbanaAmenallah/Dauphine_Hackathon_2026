/**
 * Typed HTTP client for the FastAPI application backend.
 * Never calls any LLM provider directly.
 *
 * Every request carries `Accept-Language` (the active interface locale) so the backend
 * returns server-computed texts in the right language. Errors keep their structured
 * `code` so the UI can translate them (see `useErrorText`).
 */
import { currentLocale } from "./i18n";

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  code: string;
  detail?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, detail?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("edu_access_token");
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem("edu_access_token", token);
  else localStorage.removeItem("edu_access_token");
}

export function authHeaders(extra?: HeadersInit): Headers {
  const hdrs = new Headers(extra || {});
  const token = getStoredToken();
  if (token) hdrs.set("Authorization", `Bearer ${token}`);
  hdrs.set("Accept-Language", currentLocale());
  return hdrs;
}

async function toApiError(res: Response): Promise<ApiError> {
  let payload: { detail?: unknown } | null = null;
  try {
    payload = await res.json();
  } catch {
    /* ignore */
  }
  const raw = payload?.detail;
  const detail = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined;
  const code = detail?.code ? String(detail.code) : res.status === 422 ? "validation_error" : `http_${res.status}`;
  const msg = detail?.message ? String(detail.message) : typeof raw === "string" ? raw : code;
  return new ApiError(res.status, code, msg, detail);
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & { json?: unknown; token?: string | null } = {}
): Promise<T> {
  const { json, token, headers, ...rest } = options;
  const hdrs = authHeaders(headers);
  if (token !== undefined) {
    if (token) hdrs.set("Authorization", `Bearer ${token}`);
    else hdrs.delete("Authorization");
  }
  let body = rest.body;
  if (json !== undefined) {
    hdrs.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...rest, headers: hdrs, body });
  } catch {
    throw new ApiError(0, "offline", "offline");
  }

  if (!res.ok) throw await toApiError(res);

  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return (await res.json()) as T;
  return (await res.text()) as unknown as T;
}

/** Multipart upload helper (keeps auth + language headers). */
export async function apiUpload<T = unknown>(path: string, form: FormData): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { method: "POST", headers: authHeaders(), body: form });
  } catch {
    throw new ApiError(0, "offline", "offline");
  }
  if (!res.ok) throw await toApiError(res);
  return (await res.json()) as T;
}

export async function downloadPdf(variantId: string, kind: "worksheet" | "correction" = "worksheet") {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/variants/${variantId}/pdf?kind=${kind}`, { headers: authHeaders() });
  } catch {
    throw new ApiError(0, "offline", "offline");
  }
  if (!res.ok) throw new ApiError(res.status, "pdf_failed", "pdf_failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const isAr = currentLocale() === "ar";
  const base = kind === "correction" ? (isAr ? "correction" : "corrige") : isAr ? "worksheet" : "fiche";
  a.download = `${base}-${variantId.slice(0, 8)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
