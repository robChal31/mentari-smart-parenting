// Server-side API helpers (SSR / generateMetadata / server components).
// The browser talks to same-origin /api/v1/* (proxied by Next rewrites);
// the server talks directly to the API process via API_INTERNAL_URL.
import type {
  AgeGroupDto,
  CategoryDto,
  ChildDto,
  ContentDetailDto,
  ContentSummaryDto,
  LearningPathDto,
  ProductDto,
  ThreadDto,
  PaginationMeta,
} from "@mentari/shared";

/**
 * Where the Next.js server finds the NestJS API.
 *
 * `localhost` is a trap on Windows: it resolves to the IPv6 `::1` first, and
 * Node listens on IPv4 only (`app.listen(port, "0.0.0.0")` or plain `listen(port)`).
 * The connection is refused with no useful error, so the page dies with
 * "Tidak dapat terhubung ke server API" even though the API logged "ready".
 *
 * Pin the IPv4 loopback explicitly. A hostname that is not a loopback alias
 * (a container name, a real host) is passed through untouched.
 */
function normaliseInternalUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.hostname === "localhost" || url.hostname === "[::1]" || url.hostname === "::1") {
      url.hostname = "127.0.0.1";
    }
    return url.origin;
  } catch {
    return raw.replace(/\/+$/, "");
  }
}

const API_INTERNAL = normaliseInternalUrl(
  process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3001",
);

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta | null;
}

/**
 * Thrown when the upstream API is unreachable or answers with a non-OK /
 * malformed response. Server components let this bubble to `app/error.tsx`,
 * which renders an honest "something went wrong + retry" screen — instead of
 * a misleading empty state.
 */
export class ApiServerError extends Error {
  constructor(
    public status: number | null,
    message: string,
  ) {
    super(message);
    this.name = "ApiServerError";
  }
}

function parseApiBody(text: string): { success?: boolean; data?: unknown; meta?: PaginationMeta; error?: { message?: string } } | null {
  try {
    return JSON.parse(text) as ReturnType<typeof parseApiBody>;
  } catch {
    return null;
  }
}

/**
 * The API is restarted by `node --watch` on every recompile, so a server render
 * can hit a 2–4 s window where port 3001 is closed (ECONNREFUSED). Retry those
 * connection failures a few times — but never retry an HTTP error, since the
 * upstream already answered and repeating it changes nothing.
 *
 * Budget: 3 attempts, +200 ms then +500 ms ≈ 0.7 s of extra waiting on the
 * happy-after-restart path. No background polling and no unbounded loop, so it
 * cannot pile up connections against Supabase.
 */
const CONNECT_ATTEMPTS = 3;
const CONNECT_BACKOFF_MS = [200, 500];

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Turn a failed connection into a message that names the real cause: the exact
 * URL we dialled and the OS errno. The old generic text hid a host/port
 * mismatch, so a "the API says ready but the page fails" report carried zero
 * diagnostic information.
 */
function connectMessage(path: string, error: unknown): string {
  let code: string | undefined;
  if (error && typeof error === "object") {
    const err = error as { code?: unknown; cause?: unknown };
    if (typeof err.code === "string") code = err.code;
    const cause = err.cause as { code?: unknown; errors?: unknown[] } | undefined;
    if (!code && cause && typeof cause.code === "string") code = cause.code;
    if (!code && cause && Array.isArray(cause.errors)) {
      const first = cause.errors[0] as { code?: unknown } | undefined;
      if (first && typeof first.code === "string") code = first.code;
    }
  }
  const reason = code ? ` — ${code}` : "";
  return `Tidak dapat terhubung ke server API di ${API_INTERNAL}/api/v1${path}${reason}.`;
}

async function fetchWithRetry(url: string, init?: RequestInit): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < CONNECT_ATTEMPTS; attempt++) {
    try {
      return await fetch(url, init);
    } catch (error) {
      lastError = error;
      if (attempt < CONNECT_ATTEMPTS - 1) await sleep(CONNECT_BACKOFF_MS[attempt] ?? 500);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("API unreachable");
}

async function fetchServer<T>(path: string, init?: RequestInit): Promise<T | null> {
  let res: Response;
  try {
    res = await fetchWithRetry(`${API_INTERNAL}/api/v1${path}`, {
      cache: "no-store",
      ...init,
    });
  } catch (error) {
    throw new ApiServerError(null, connectMessage(path, error));
  }
  const body = parseApiBody(await res.text());
  if (res.status === 404) return null; // genuine "not found" — callers render 404
  if (!res.ok || !body || body.success !== true) {
    throw new ApiServerError(res.status, body?.error?.message ?? "Permintaan gagal.");
  }
  return body.data as T;
}

async function fetchServerPaginated<T>(path: string): Promise<Paginated<T>> {
  let res: Response;
  try {
    res = await fetchWithRetry(`${API_INTERNAL}/api/v1${path}`, { cache: "no-store" });
  } catch (error) {
    throw new ApiServerError(null, connectMessage(path, error));
  }
  const body = parseApiBody(await res.text());
  if (!res.ok || !body || body.success !== true || !Array.isArray(body.data)) {
    throw new ApiServerError(res.status, body?.error?.message ?? "Permintaan gagal.");
  }
  return { items: body.data as T[], meta: body.meta ?? null };
}

function qs(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

export const api = {
  categories: () => fetchServer<CategoryDto[]>("/categories"),
  ageGroups: () => fetchServer<AgeGroupDto[]>("/age-groups"),
  contents: (params: Record<string, string | undefined>) =>
    fetchServerPaginated<ContentSummaryDto>(`/contents${qs(params)}`),
  contentsFeatured: (limit = 4) => fetchServer<ContentSummaryDto[]>(`/contents/featured?limit=${limit}`),
  /**
   * Detail konten. `token` diteruskan supaya API bisa memutuskan utuh/potong:
   * tanpa token, API memotong body dan sisa isi tidak pernah sampai ke sini.
   */
  contentBySlug: (slug: string, token?: string | null) =>
    fetchServer<ContentDetailDto>(`/contents/${encodeURIComponent(slug)}`, {
      headers: token ? { authorization: `Bearer ${token}` } : undefined,
    }),
  search: (params: Record<string, string | undefined>) =>
    fetchServerPaginated<ContentSummaryDto>(`/search${qs(params)}`),
  products: (params: Record<string, string | undefined> = {}) =>
    fetchServer<ProductDto[]>(`/products${qs(params)}`),
  productBySlug: (slug: string) => fetchServer<ProductDto>(`/products/${encodeURIComponent(slug)}`),
  learningPaths: () => fetchServer<LearningPathDto[]>("/learning-paths"),
  learningPathBySlug: (slug: string) => fetchServer<LearningPathDto>(`/learning-paths/${encodeURIComponent(slug)}`),
  threads: (params: Record<string, string | undefined> = {}) =>
    fetchServerPaginated<ThreadDto>(`/community/threads${qs(params)}`),
  threadById: (id: string) => fetchServer<ThreadDto & { comments: import("@mentari/shared").CommentDto[] }>(`/community/threads/${id}`),
};

export { API_INTERNAL };
