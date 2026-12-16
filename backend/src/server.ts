import { setTimeout as sleep } from "node:timers/promises";
import { buildApp } from "./app.js";
import { config } from "./config.js";
import { Store } from "./store.js";

const store = new Store(config.databaseUrl, (error) => app.log.error({ err: error }, "database connection lost"));
const app = buildApp(store);

// The database may still be starting, so keep trying rather than giving up.
for (let attempt = 1; ; attempt += 1) {
  try {
    await store.prepare();
    break;
  } catch (error) {
    app.log.warn({ attempt, reason: (error as Error).message }, "waiting for the database");
    await sleep(Math.min(attempt * 500, 5000));
  }
}

await app.listen({ port: config.port, host: "0.0.0.0" });

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.once(signal, async () => {
    await app.close(); // finishes requests already under way
    await store.close();
    process.exit(0);
  });
}
