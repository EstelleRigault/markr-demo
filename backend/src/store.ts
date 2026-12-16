import pg from "pg";
import type { Scan } from "./parse.js";
import { schema } from "./schema.js";
import { aggregate, histogram, type Aggregate, type Histogram, type ScoreCounts } from "./stats.js";

interface TestRow {
  test_id: string;
  student_count: number;
  marks_available: number;
}

export interface ScanTotals {
  test_id: string;
  marks_available: number;
  scans: number;
  students: number;
  merged: number;
  differs: number;
  unchecked: number;
}

export interface Snapshot {
  test_id: string;
  version: string;
  marks_available: number;
  aggregate: Aggregate;
  histogram: Histogram;
  scans: { scans: number; merged: number; differs: number };
}

export interface Activity {
  id: string;
  at: string;
  scans: number;
  new_students: number;
  raised: number;
  student_count: number;
  mean: number;
}

interface ScanSearch {
  query: string;
  testId: string;
  needsChecking: boolean;
}

const SEARCH_LIMIT = 50;
const CACHE_LIMIT = 2000;
const ACTIVITY_LIMIT = 120;
/** Below this many results, statistics could give away how one student did. */
const SMALL_GROUP = 5;

export class Store {
  private readonly pool: pg.Pool;
  private readonly cache = new Map<string, Snapshot>();

  constructor(databaseUrl: string, onIdleError: (error: Error) => void) {
    this.pool = new pg.Pool({
      connectionString: databaseUrl,
      max: 10,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    });
    // Without this, losing the database would crash the whole service.
    this.pool.on("error", onIdleError);
  }

  async prepare(): Promise<void> {
    await this.pool.query(schema);
  }

  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }

  close(): Promise<void> {
    return this.pool.end();
  }

  /** Saves a whole document or none of it. */
  async import(scans: Scan[]): Promise<void> {
    const results = mergeRescans(scans);
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const importId = await recordImport(client, scans.length);
      await lockTests(client, results);
      const newScans = await saveScans(client, importId, scans);
      const changes = await saveResults(client, results);
      await updateTotals(client, importId, newScans, changes);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async tests(): Promise<TestRow[]> {
    const { rows } = await this.pool.query<TestRow>(
      "SELECT test_id, student_count, marks_available FROM tests ORDER BY test_id",
    );
    return rows;
  }

  async scanTotals(): Promise<ScanTotals[]> {
    const { rows } = await this.pool.query<ScanTotals>(
      `SELECT test_id, marks_available, scan_count AS scans, student_count AS students,
              scan_count - student_count AS merged, differs_count AS differs, unchecked_count AS unchecked
       FROM tests ORDER BY test_id`,
    );
    return rows;
  }

  /**
   * Every statistic for a test, worked out once per version and then reused.
   * When nothing is new, all this costs is finding one row by its key.
   */
  async snapshot(testId: string): Promise<Snapshot | null> {
    if (testId.includes("\0")) return null; // Postgres can't store this character, so no test has it
    const { rows } = await this.pool.query<{ version: string }>("SELECT version FROM tests WHERE test_id = $1", [testId]);
    return rows[0] ? this.snapshotAt(testId, rows[0].version) : null;
  }

  /**
   * The whole exam season: overall totals, then some tests. Without a page that's the most
   * recently updated ones, and with a page it's that part of the full list. Small groups are left out.
   */
  async tally(limit: number, page: number | null) {
    const newResults = "SELECT COALESCE(sum(new_students), 0)::int FROM activity WHERE at > now() - interval '1 minute'";
    const totals = await this.pool.query<{ tests: number; listed: number; results: number; last_minute: number }>(
      `SELECT count(*)::int AS tests, count(*) FILTER (WHERE student_count >= $1)::int AS listed, COALESCE(sum(student_count), 0)::int AS results, (${newResults}) AS last_minute
       FROM tests`,
      [SMALL_GROUP],
    );
    const { rows } = await this.pool.query<{ test_id: string; version: string; last_minute: number }>(
      `SELECT test_id, version, (${newResults} AND activity.test_id = tests.test_id) AS last_minute
       FROM tests WHERE student_count >= $1
       ORDER BY ${page === null ? "updated_at DESC, test_id" : "length(test_id), test_id"} -- so 9 comes before 10
       LIMIT $2 OFFSET $3`,
      [SMALL_GROUP, limit, page === null ? 0 : (page - 1) * limit],
    );
    const board = await Promise.all(
      rows.map(async ({ test_id, version, last_minute }) => ({ ...(await this.snapshotAt(test_id, version))!, last_minute })),
    );
    return { ...totals.rows[0]!, page, board };
  }

  private async snapshotAt(testId: string, version: string): Promise<Snapshot | null> {
    const cached = this.cache.get(testId);
    if (cached?.version === version) return cached;

    // Postgres counts students per score, which is never more rows than there are
    // marks. One statement means the totals and the scores always agree.
    const { rows: [row] } = await this.pool.query<{
      version: string; marks_available: number; scans: number; merged: number; differs: number;
      scores: ScoreCounts;
    }>(
      `SELECT version, marks_available, scan_count AS scans, scan_count - student_count AS merged,
              differs_count AS differs,
              (SELECT json_agg(json_build_array(s.obtained, s.students) ORDER BY s.obtained)
               FROM (SELECT obtained, count(*)::int AS students FROM results
                     WHERE test_id = $1 GROUP BY obtained) s) AS scores
       FROM tests WHERE test_id = $1`,
      [testId],
    );
    if (!row?.scores) return null;
    const snapshot: Snapshot = {
      test_id: testId,
      version: row.version,
      marks_available: row.marks_available,
      aggregate: aggregate(row.scores, row.marks_available),
      histogram: histogram(row.scores, row.marks_available),
      scans: { scans: row.scans, merged: row.merged, differs: row.differs },
    };
    if (this.cache.size >= CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(testId, snapshot);
    return snapshot;
  }

  async activity(testId: string): Promise<Activity[]> {
    const { rows } = await this.pool.query<Activity>(
      `SELECT import_id AS id, at, scans, new_students, raised, student_count, mean
       FROM activity WHERE test_id = $1 ORDER BY import_id DESC LIMIT $2`,
      [testId, ACTIVITY_LIMIT],
    );
    return rows.reverse();
  }

  async searchScans({ query, testId, needsChecking }: ScanSearch) {
    const pattern = query.replace(/[\\%_]/g, "\\$&");
    const { rows } = await this.pool.query<{
      test_id: string; student_number: string; kept_obtained: number; kept_available: number; scans: {
        first_name: string | null; last_name: string | null; scanned_on: string | null;
        obtained: number; available: number; tallied_obtained: number | null;
        tallied_available: number | null; check_status: string;
      }[];
    }>(
      `WITH found AS (
         SELECT DISTINCT test_id, student_number FROM scans
         WHERE ($1 = '' OR student_number LIKE '%' || $1 || '%' OR last_name ILIKE $1 || '%')
           AND ($2 = '' OR test_id = $2)
           AND (NOT $3 OR check_status = 'differs')
         ORDER BY test_id, student_number LIMIT $4
       )
       SELECT f.test_id, f.student_number, r.obtained AS kept_obtained, r.available AS kept_available,
              json_agg(json_build_object(
                'first_name', s.first_name, 'last_name', s.last_name, 'scanned_on', s.scanned_on,
                'obtained', s.obtained, 'available', s.available,
                'tallied_obtained', s.tallied_obtained, 'tallied_available', s.tallied_available,
                'check_status', s.check_status) ORDER BY s.import_id, s.scanned_on) AS scans
       FROM found f
       JOIN results r USING (test_id, student_number)
       JOIN scans s USING (test_id, student_number)
       GROUP BY f.test_id, f.student_number, r.obtained, r.available
       ORDER BY f.test_id, f.student_number`,
      [pattern, testId, needsChecking, SEARCH_LIMIT + 1],
    );
    return {
      more: rows.length > SEARCH_LIMIT,
      students: rows.slice(0, SEARCH_LIMIT).map(({ scans, ...student }) => {
        const counted = scans.findIndex((scan) => scan.obtained === student.kept_obtained);
        const names = new Set(scans.map((s) => `${s.first_name ?? ""} ${s.last_name ?? ""}`.trim().toLowerCase()));
        return {
          ...student,
          names_differ: names.size > 1,
          scans: scans.map((scan, index) => ({ ...scan, counted: index === counted })),
        };
      }),
    };
  }
}

// The steps of an import, in order. They all run inside one transaction.

interface Result {
  testId: string;
  student: string;
  obtained: number;
  available: number;
}

interface ScanCounts {
  test_id: string;
  scans: number;
  differs: number;
  unchecked: number;
}

interface ResultChanges {
  test_id: string;
  new_students: number;
  raised: number;
  marks_gained: number;
}

/** Turns several scans of the same student into one result with the highest marks. */
function mergeRescans(scans: Scan[]): Result[] {
  const merged = new Map<string, Result>();
  for (const { testId, studentNumber, obtained, available } of scans) {
    const key = JSON.stringify([testId, studentNumber]);
    const best = merged.get(key);
    merged.set(key, {
      testId,
      student: studentNumber,
      obtained: Math.max(obtained, best?.obtained ?? 0),
      available: Math.max(available, best?.available ?? 0),
    });
  }
  return [...merged.values()];
}

async function recordImport(client: pg.PoolClient, records: number): Promise<string> {
  const { rows } = await client.query<{ id: string }>("INSERT INTO imports (records) VALUES ($1) RETURNING id", [records]);
  return rows[0]!.id;
}

/**
 * Creates or locks each test, always in the same order, so two imports for the
 * same test wait their turn instead of miscounting or blocking each other forever.
 */
async function lockTests(client: pg.PoolClient, results: Result[]): Promise<void> {
  const marks = new Map<string, number>();
  for (const { testId, available } of results) marks.set(testId, Math.max(marks.get(testId) ?? 0, available));
  await client.query(
    `INSERT INTO tests (test_id, marks_available)
     SELECT * FROM unnest($1::text[], $2::int[]) AS t(test_id, marks_available)
     ORDER BY test_id COLLATE "C"
     ON CONFLICT (test_id) DO UPDATE
       SET marks_available = GREATEST(tests.marks_available, EXCLUDED.marks_available)`,
    [[...marks.keys()], [...marks.values()]],
  );
}

/** Keeps every scan as it arrived. A scan we already hold is skipped. */
async function saveScans(client: pg.PoolClient, importId: string, scans: Scan[]): Promise<ScanCounts[]> {
  const column = <K extends keyof Scan>(name: K) => scans.map((scan) => scan[name]);
  const { rows } = await client.query<ScanCounts>(
    `WITH saved AS (
       INSERT INTO scans (import_id, fingerprint, test_id, student_number, first_name, last_name,
                          scanned_on, obtained, available, tallied_obtained, tallied_available, check_status)
       SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[],
                                $8::int[], $9::int[], $10::int[], $11::int[], $12::text[])
       ON CONFLICT (fingerprint) DO NOTHING
       RETURNING test_id, check_status
     )
     SELECT test_id, count(*)::int AS scans,
            count(*) FILTER (WHERE check_status = 'differs')::int AS differs,
            count(*) FILTER (WHERE check_status = 'unchecked')::int AS unchecked
     FROM saved GROUP BY test_id`,
    [
      importId, column("fingerprint"), column("testId"), column("studentNumber"), column("firstName"),
      column("lastName"), column("scannedOn"), column("obtained"), column("available"),
      column("talliedObtained"), column("talliedAvailable"), column("check"),
    ],
  );
  return rows;
}

/** Adds new results, and raises existing ones if a rescan scored higher. */
async function saveResults(client: pg.PoolClient, results: Result[]): Promise<ResultChanges[]> {
  const column = <K extends keyof Result>(name: K) => results.map((result) => result[name]);
  const { rows } = await client.query<ResultChanges>(
    `WITH incoming AS (
       SELECT * FROM unnest($1::text[], $2::text[], $3::int[], $4::int[])
         AS r(test_id, student_number, obtained, available)
     ), before AS (
       SELECT r.test_id, r.student_number, r.obtained
       FROM results r JOIN incoming USING (test_id, student_number)
     ), saved AS (
       INSERT INTO results (test_id, student_number, obtained, available)
       SELECT * FROM incoming
       ON CONFLICT (test_id, student_number) DO UPDATE
         SET obtained = GREATEST(results.obtained, EXCLUDED.obtained),
             available = GREATEST(results.available, EXCLUDED.available)
         WHERE results.obtained < EXCLUDED.obtained OR results.available < EXCLUDED.available
       RETURNING test_id, student_number, obtained
     )
     SELECT saved.test_id,
            count(*) FILTER (WHERE before.student_number IS NULL)::int AS new_students,
            count(*) FILTER (WHERE saved.obtained > before.obtained)::int AS raised,
            sum(saved.obtained - COALESCE(before.obtained, 0))::int AS marks_gained
     FROM saved LEFT JOIN before USING (test_id, student_number)
     GROUP BY saved.test_id`,
    [column("testId"), column("student"), column("obtained"), column("available")],
  );
  return rows;
}

/**
 * Moves each changed test on to a new version, and notes what happened for the Latest view.
 * Nothing about a test can change without a scan we haven't seen, so new scans tell us which to update.
 */
async function updateTotals(
  client: pg.PoolClient,
  importId: string,
  newScans: ScanCounts[],
  changes: ResultChanges[],
): Promise<void> {
  const changesByTest = new Map(changes.map((row) => [row.test_id, row]));
  const rows = newScans.map((scans) => ({ new_students: 0, raised: 0, marks_gained: 0, ...changesByTest.get(scans.test_id), ...scans }));
  const column = <K extends keyof (typeof rows)[number]>(name: K) => rows.map((row) => row[name]);
  await client.query(
    `UPDATE tests SET
       student_count = student_count + c.new_students,
       marks_total = marks_total + c.marks_gained,
       scan_count = scan_count + c.scans,
       differs_count = differs_count + c.differs,
       unchecked_count = unchecked_count + c.unchecked,
       version = version + 1,
       updated_at = now()
     FROM unnest($1::text[], $2::int[], $3::int[], $4::int[], $5::int[], $6::int[])
       AS c(test_id, new_students, marks_gained, scans, differs, unchecked)
     WHERE tests.test_id = c.test_id`,
    [column("test_id"), column("new_students"), column("marks_gained"), column("scans"), column("differs"), column("unchecked")],
  );
  await client.query(
    `INSERT INTO activity (test_id, import_id, scans, new_students, raised, student_count, mean)
     SELECT c.test_id, $1, c.scans, c.new_students, c.raised, t.student_count,
            t.marks_total * 100.0 / (t.student_count::bigint * t.marks_available)
     FROM unnest($2::text[], $3::int[], $4::int[], $5::int[]) AS c(test_id, scans, new_students, raised)
     JOIN tests t USING (test_id)`,
    [importId, column("test_id"), column("scans"), column("new_students"), column("raised")],
  );
}
