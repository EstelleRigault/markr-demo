import { createHash, timingSafeEqual } from "node:crypto";
import type { Readable } from "node:stream";
import Fastify, { LogController, type FastifyReply, type FastifyRequest } from "fastify";
import { config } from "./config.js";
import { documents, records, registry, requestDuration } from "./metrics.js";
import { DocumentError, ResultsParser, type Scan } from "./parse.js";
import type { Store } from "./store.js";

const NOT_FOUND = { error: "Not found" };
type TestParams = { Params: { testId: string } };

async function readDocument(body: Readable): Promise<Scan[]> {
  const parser = new ResultsParser();
  let problem: unknown = null;
  let received = 0;
  for await (const chunk of body as AsyncIterable<Buffer>) {
    received += chunk.length;
    if (received > config.maxUploadBytes) {
      throw new DocumentError(`The document is larger than ${config.maxUploadBytes / 1024 / 1024} MB`);
    }
    // After a problem, keep reading without parsing so the sender gets our answer
    // instead of a dropped connection.
    if (problem) continue;
    try {
      parser.write(chunk);
    } catch (error) {
      problem = error;
    }
  }
  if (problem) throw problem;
  return parser.finish();
}

function isStaff(request: FastifyRequest): boolean {
  const hash = (value: string) => createHash("sha256").update(value).digest();
  const given = /^Bearer (.+)$/.exec(request.headers.authorization ?? "")?.[1] ?? "";
  return timingSafeEqual(hash(given), hash(config.staffPasscode));
}

export function buildApp(store: Store) {
  const app = Fastify({
    logger: { level: config.logLevel },
    // Fastify's own request logs include full addresses. Ours record only the route.
    logController: new LogController({ disableRequestLogging: true }),
    routerOptions: { ignoreTrailingSlash: true, maxParamLength: 2000 },
  });

  // Hand /import the raw stream, whatever type it claims to be.
  app.addContentTypeParser("*", (_request, payload, done) => done(null, payload));

  app.addHook("onResponse", async (request, reply) => {
    const route = request.routeOptions.url ?? "unknown";
    const ms = Math.round(reply.elapsedTime * 10) / 10;
    requestDuration.observe({ method: request.method, route, status: reply.statusCode }, ms / 1000);
    if (route !== "/healthz") request.log.info({ method: request.method, route, status: reply.statusCode, ms }, "request");
  });

  app.setNotFoundHandler((_request, reply) => reply.code(404).send(NOT_FOUND));
  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    const clientError = error.statusCode !== undefined && error.statusCode < 500;
    if (!clientError) request.log.error({ err: error }, "request failed");
    // The brief asks for 400 on any kind of import failure.
    if (request.routeOptions.url === "/import") {
      return reply.code(400).send({ error: clientError ? "Invalid request" : "The results could not be saved" });
    }
    return reply.code(clientError ? error.statusCode! : 503).send({
      error: clientError ? "Invalid request" : "The service is temporarily unavailable",
    });
  });

  /** Answers "304 Not Modified" when the caller already has this version. */
  const unchanged = (request: FastifyRequest, reply: FastifyReply, tag: string): boolean => {
    const etag = `"${tag}"`;
    reply.header("ETag", etag).header("Cache-Control", "no-cache");
    const held = request.headers["if-none-match"]?.split(",").map((value) => value.trim().replace(/^W\//, ""));
    return held?.includes(etag) ?? false;
  };

  app.post("/import", async (request, reply) => {
    const type = (request.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
    let scans: Scan[];
    try {
      if (type !== "text/xml+markr") throw new DocumentError("Expected Content-Type: text/xml+markr");
      scans = await readDocument((request.body as Readable | undefined) ?? request.raw);
    } catch (error) {
      if (!(error instanceof DocumentError)) throw error;
      documents.inc({ outcome: "rejected" });
      // Values from the document could be about a student, so log only that it happened.
      request.log.warn("document rejected");
      return reply.code(400).send({ error: error.message });
    }

    try {
      await store.import(scans);
    } catch (error) {
      documents.inc({ outcome: "failed" });
      throw error;
    }

    documents.inc({ outcome: "accepted" });
    const differences = new Map<string, number>();
    for (const scan of scans) {
      records.inc({ summary_check: scan.check });
      if (scan.check === "differs") differences.set(scan.testId, (differences.get(scan.testId) ?? 0) + 1);
    }
    for (const [test_id, count] of differences) {
      request.log.warn({ test_id, count }, "summary marks differ from the tallied answers");
    }
    return { imported: scans.length };
  });

  app.get("/tests", async () => ({ tests: await store.tests() }));

  app.get<TestParams>("/results/:testId/aggregate", async (request, reply) => {
    const snapshot = await store.snapshot(request.params.testId);
    return snapshot ? snapshot.aggregate : reply.code(404).send(NOT_FOUND);
  });

  app.get<TestParams>("/results/:testId/histogram", async (request, reply) => {
    const snapshot = await store.snapshot(request.params.testId);
    return snapshot ? snapshot.histogram : reply.code(404).send(NOT_FOUND);
  });

  // Everything below is ours rather than the brief's.

  app.get<TestParams>("/results/:testId/live", async (request, reply) => {
    const snapshot = await store.snapshot(request.params.testId);
    if (!snapshot) return reply.code(404).send(NOT_FOUND);
    if (unchanged(request, reply, `v${snapshot.version}`)) return reply.code(304).send();
    return { ...snapshot, activity: await store.activity(snapshot.test_id) };
  });

  app.get<{ Querystring: { ids?: string | string[]; limit?: string } }>("/tests/overview", async (request) => {
    const { ids, limit } = request.query;
    const wanted = ids === undefined
      ? await store.recentlyUpdated(Math.min(Math.max(Number(limit) || 12, 1), 50))
      : [ids].flat().slice(0, 50);
    const snapshots = await Promise.all(wanted.map((id) => store.snapshot(id)));
    return { tests: snapshots.filter((snapshot) => snapshot !== null) };
  });

  app.get("/scans/summary", async () => ({ tests: await store.scanTotals() }));

  app.post<{ Body: { query?: unknown; test_id?: unknown; needs_checking?: unknown } | null }>(
    // A POST keeps student numbers and names out of addresses, and so out of logs.
    "/scans/search",
    async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      if (!isStaff(request)) {
        await new Promise((resolve) => setTimeout(resolve, 400)); // slows down guessing
        return reply.code(401).send({ error: "That passcode isn't right" });
      }
      const text = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 200) : "");
      return store.searchScans({
        query: text(request.body?.query),
        testId: text(request.body?.test_id),
        needsChecking: request.body?.needs_checking === true,
      });
    },
  );

  app.get("/healthz", async () => {
    await store.ping();
    return { status: "ok" };
  });

  app.get("/metrics", async (_request, reply) => {
    reply.header("Content-Type", registry.contentType);
    return registry.metrics();
  });

  return app;
}
