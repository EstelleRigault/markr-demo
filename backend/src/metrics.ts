import { collectDefaultMetrics, Counter, Histogram, Registry } from "prom-client";

export const registry = new Registry();
collectDefaultMetrics({ register: registry });

export const requestDuration = new Histogram({
  name: "markr_request_duration_seconds",
  help: "Time taken to answer requests",
  labelNames: ["method", "route", "status"],
  buckets: [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 10],
  registers: [registry],
});

export const documents = new Counter({
  name: "markr_documents_total",
  help: "Documents sent to /import, by outcome",
  labelNames: ["outcome"],
  registers: [registry],
});

export const records = new Counter({
  name: "markr_records_imported_total",
  help: "Records imported, by how their answers compared with their summary marks",
  labelNames: ["summary_check"],
  registers: [registry],
});

// Start every series at zero, so a graph shows "none yet" rather than nothing.
for (const outcome of ["accepted", "rejected", "failed"]) documents.inc({ outcome }, 0);
for (const summary_check of ["matched", "differs", "unchecked"]) records.inc({ summary_check }, 0);
