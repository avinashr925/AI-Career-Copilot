const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "/api/v1";
const DEFAULT_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  status: number;
  code: string;
  isNetworkError: boolean;
  isTimeout: boolean;

  constructor(
    message: string,
    opts: { status?: number; code?: string; isNetworkError?: boolean; isTimeout?: boolean } = {}
  ) {
    super(message);
    this.name = "ApiError";
    this.status = opts.status ?? 0;
    this.code = opts.code ?? "API_ERROR";
    this.isNetworkError = opts.isNetworkError ?? false;
    this.isTimeout = opts.isTimeout ?? false;
  }
}

let inMemoryToken: string | null = null;

export function getApiBaseUrl(): string {
  return BASE_URL;
}

export function getAccessToken(): string | null {
  return inMemoryToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryToken = token;
}

export function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)cc_csrf_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function emitHealthEvent(healthy: boolean): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("cc:api-health", { detail: { healthy } }));
  }
}

let refreshPromise: Promise<string | null> | null = null;

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const csrf = getCsrfToken();
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(csrf ? { "X-CSRF-Token": csrf } : {}),
        },
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const text = await res.text();
      const parsed = text ? JSON.parse(text) : null;
      const newToken: string | undefined = parsed?.data?.accessToken;
      if (newToken) {
        setAccessToken(newToken);
        return newToken;
      }
      setAccessToken(null);
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export interface ApiFetchOptions extends RequestInit {
  timeoutMs?: number;
  _isRetry?: boolean;
}

export async function apiFetch<T>(endpoint: string, options: ApiFetchOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, _isRetry = false, signal: externalSignal, ...fetchOpts } = options;
  const token = getAccessToken();

  const method = (fetchOpts.method || "GET").toUpperCase();
  const csrf = getCsrfToken();

  const headers: Record<string, string> = {
    ...(fetchOpts.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(csrf && method !== "GET" && method !== "HEAD" && method !== "OPTIONS"
      ? { "X-CSRF-Token": csrf }
      : {}),
    ...(fetchOpts.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (externalSignal) {
    externalSignal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${endpoint}`, {
      ...fetchOpts,
      credentials: "include",
      headers,
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timer);
    if (err?.name === "AbortError") {
      throw new ApiError("Request timed out. The server took too long to respond.", {
        status: 0,
        code: "TIMEOUT",
        isTimeout: true,
      });
    }
    emitHealthEvent(false);
    throw new ApiError(
      "Unable to reach the API server. Please ensure the backend gateway is running.",
      { status: 0, code: "NETWORK_UNREACHABLE", isNetworkError: true }
    );
  } finally {
    clearTimeout(timer);
  }

  // Automatic single retry on 401 via refresh cookie (skip auth endpoints themselves)
  const isAuthEndpoint =
    endpoint.startsWith("/auth/login") ||
    endpoint.startsWith("/auth/register") ||
    endpoint.startsWith("/auth/refresh");

  if (res.status === 401 && !_isRetry && !isAuthEndpoint) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiFetch<T>(endpoint, { ...options, _isRetry: true });
    }
  }

  const rawText = await res.text();
  let data: any = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    if (res.status >= 502 && res.status <= 504) {
      emitHealthEvent(false);
      throw new ApiError(
        "The API gateway is temporarily unavailable. Please try again in a moment.",
        { status: res.status, code: "GATEWAY_UNAVAILABLE", isNetworkError: true }
      );
    }

    const message =
      data?.error?.message ||
      data?.message ||
      (res.status >= 500
        ? `Server error (${res.status}). Please try again.`
        : `Request failed (${res.status}).`);
    const code = data?.error?.code || `HTTP_${res.status}`;
    throw new ApiError(message, { status: res.status, code });
  }

  emitHealthEvent(true);
  return (data ?? {}) as T;
}
