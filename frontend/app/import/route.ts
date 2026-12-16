import { forward } from "@/lib/backend";

export const dynamic = "force-dynamic";

export const POST = (request: Request) => forward(request, "/import");
