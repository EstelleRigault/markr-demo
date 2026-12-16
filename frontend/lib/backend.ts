import "server-only";

export const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:4567";

const REQUEST_HEADERS = ["content-type", "if-none-match", "authorization"];
const RESPONSE_HEADERS = ["content-type", "etag", "cache-control"];

function pick(headers: Headers, names: string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = headers.get(name);
    if (value) picked.set(name, value);
  }
  return picked;
}

/** Passes a browser request through to the API, so the browser only needs one address. */
export async function forward(request: Request, path: string): Promise<Response> {
  try {
    const response = await fetch(`${BACKEND_URL}${path}`, {
      method: request.method,
      headers: pick(request.headers, REQUEST_HEADERS),
      body: request.body,
      cache: "no-store",
      ...(request.body ? { duplex: "half" } : {}),
    } as RequestInit);
    return new Response(response.status === 304 ? null : response.body, {
      status: response.status,
      headers: pick(response.headers, RESPONSE_HEADERS),
    });
  } catch {
    return Response.json({ error: "The results service can't be reached" }, { status: 502 });
  }
}

export type Loaded<T> = { state: "ok"; data: T } | { state: "missing" } | { state: "offline" };

/** Fetches data while the server is building a page. */
export async function load<T>(path: string): Promise<Loaded<T>> {
  try {
    const response = await fetch(`${BACKEND_URL}${path}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (response.status === 404) return { state: "missing" };
    if (!response.ok) return { state: "offline" };
    return { state: "ok", data: (await response.json()) as T };
  } catch {
    return { state: "offline" };
  }
}
