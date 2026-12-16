import { forward } from "@/lib/backend";

export const dynamic = "force-dynamic";

function pass(request: Request): Promise<Response> | Response {
  // Use the address as it was sent, so test IDs with unusual characters survive.
  const { pathname, search } = new URL(request.url);
  const path = pathname.slice("/api".length);
  if (!/^\/(tests|results|scans|tally|usage)(\/|$)/.test(path)) return Response.json({ error: "Not found" }, { status: 404 });
  return forward(request, path + search);
}

export const GET = pass;
export const POST = pass;
