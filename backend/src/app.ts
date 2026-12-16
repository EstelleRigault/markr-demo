import { createHash, timingSafeEqual } from "node:crypto";
import { finished } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";
import Fastify, { LogController, type FastifyError, type FastifyRequest } from "fastify";
import { config } from "./config.js";
import { countUsage, documents, records, registry, requestDuration } from "./metrics.js";
import { DocumentError, parseResults, type Scan } from "./parse.js";
import type { Store } from "./store.js";

const NOT_FOUND = { error: "Not found" };
type TestParams = { Params: { testId: string } };

const isOurFault = (error: FastifyError) => (error.statusCode ?? 500) >= 500;

export function buildApp(store: Store) {
  const app = Fastify({
    // Postgres can quote the row it was saving in an error, and that could include a student.
    logger: { level: config.logLevel, redact: ["err.detail", "err.where"] },
    requestTimeout: 5 * 60 * 1000,
    // Fastify's own request logs include full addresses. Ours record only the route.
    logController: new LogController({ disableRequestLogging: true }),
    routerOptions: { ignoreTrailingSlash: true, maxParamLength: 2000 },
  });

  // Give /import the document as it was sent, whatever type it claims to be.
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_request, body, done) => done(null, body));

  app.addHook("onResponse", async (request, reply) => {
    const route = request.routeOptions.url ?? "unknown";
    const ms = Math.round(reply.elapsedTime * 10) / 10;
    requestDuration.observe({ method: request.method, route, status: reply.statusCode }, ms / 1000);
    if (route !== "/healthz") request.log.info({ method: request.method, route, status: reply.statusCode, ms }, "request");
  });

  app.setNotFoundHandler((_request, reply) => reply.code(404).send(NOT_FOUND));
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (!isOurFault(error)) return reply.code(error.statusCode!).send({ error: "Invalid request" });
    request.log.error({ err: error }, "request failed");
    return reply.code(503).send({ error: "The service is temporarily unavailable" });
  });

  // ---- The brief's endpoints ----

  app.post("/import", {
    bodyLimit: config.maxUploadMb * 1024 * 1024,
    // The brief asks for a 400 on any kind of failure, even when it's our fault.
    errorHandler: async (error, request, reply) => {
      if (isOurFault(error)) {
        documents.inc({ outcome: "failed" });
        request.log.error({ err: error }, "import failed");
        return reply.code(400).send({ error: "The results could not be saved" });
      }
      documents.inc({ outcome: "rejected" });
      if (error.code !== "FST_ERR_CTP_BODY_TOO_LARGE") return reply.code(400).send({ error: "Invalid request" });
      // Let the sender finish first, ignoring the rest. If we hung up early they'd see a lost connection, not the reason.
      request.raw.resume();
      await finished(request.raw).catch(() => undefined);
      return reply.code(400).send({ error: `The document is larger than ${config.maxUploadMb} MB` });
    },
  }, async (request, reply) => {
    let scans: Scan[];
    try {
      const type = request.headers["content-type"]?.split(";")[0]?.trim().toLowerCase();
      if (type !== "text/xml+markr") throw new DocumentError("Expected Content-Type: text/xml+markr");
      scans = parseResults((request.body as Buffer | undefined) ?? Buffer.alloc(0));
    } catch (error) {
      if (!(error instanceof DocumentError)) throw error;
      documents.inc({ outcome: "rejected" });
      // The message could include a student's details, so log only that it happened.
      request.log.warn("document rejected");
      return reply.code(400).send({ error: error.message });
    }

    await store.import(scans);

    documents.inc({ outcome: "accepted" });
    const differences = new Map<string, number>();
    for (const { check, testId } of scans) {
      records.inc({ summary_check: check });
      if (check === "differs") differences.set(testId, (differences.get(testId) ?? 0) + 1);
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

  // ---- Our additions, for the website ----

  /** Everything the dashboard shows. If the browser already has this version, the reply is an empty 304. */
  app.get<TestParams>("/results/:testId/live", async (request, reply) => {
    const snapshot = await store.snapshot(request.params.testId);
    if (!snapshot) return reply.code(404).send(NOT_FOUND);
    const etag = `"v${snapshot.version}"`;
    reply.header("ETag", etag).header("Cache-Control", "no-cache");
    if (request.headers["if-none-match"] === etag) return reply.code(304).send();
    return { ...snapshot, activity: await store.activity(snapshot.test_id) };
  });

  /** For the Tally Room: overall totals, with the newest tests or, with ?page=, part of the full list. */
  app.get<{ Querystring: { limit?: string; page?: string } }>("/tally", async (request) => {
    const limit = Math.min(Math.max(Math.trunc(Number(request.query.limit)) || 10, 1), 50);
    const page = Math.min(Math.trunc(Number(request.query.page)) || 0, 100_000);
    return store.tally(limit, page > 0 ? page : null);
  });

  app.get("/scans/summary", async () => ({ tests: await store.scanTotals() }));

  // A POST keeps student numbers and names out of addresses, and so out of logs.
  app.post<{ Body: { query?: unknown; test_id?: unknown; needs_checking?: unknown } | null }>(
    "/scans/search",
    async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      if (!isStaff(request)) {
        await sleep(400); // slows down guessing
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

  /** Counts a page view or a click. The totals appear in /metrics. */
  app.post<{ Body: { event?: unknown; name?: unknown } | null }>("/usage", async (request, reply) => {
    countUsage(request.body?.event, request.body?.name);
    return reply.code(204).send();
  });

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

function isStaff(request: FastifyRequest): boolean {
  const given = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
  // Comparing hashes takes the same time however close a guess is.
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(given), hash(config.staffPasscode));
}
