import pg from "pg";
import type { Scan } from "./parse.js";
import { schema } from "./schema.js";
import { aggregate, histogram, type Aggregate, type Histogram, type ScoreCounts } from "./stats.js";

export interface TestRow {
  test_id: string;
  student_count: number;
  marks_available: number;
}

export interface ScanTotals {
  test_id: string;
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
  scans: Omit<ScanTotals, "test_id">;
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

export interface ScanSearch {
  query: string;
  testId: string;
  needsChecking: boolean;
}

const SEARCH_LIMIT = 50;
const CACHE_LIMIT = 2000;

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
    const client = await this.pool.connect();
    try {
      // The lock stops two copies of the service creating tables at the same moment.
      await client.query("SELECT pg_advisory_lock(4567)");
      await client.query(schema);
    } finally {
      await client.query("SELECT pg_advisory_unlock(4567)").catch(() => undefined);
      client.release();
    }
  }

  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }

  close(): Promise<void> {
    return this.pool.end();
  }

  /** Saves a whole document or none of it. */
  async import(scans: Scan[]): Promise<void> {
    // Rescans of the same student become one result with the highest marks.
    const merged = new Map<string, { testId: string; student: string; obtained: number; available: number }>();
    const tests = new Map<string, number>();
    for (const scan of scans) {
      const key = JSON.stringify([scan.testId, scan.studentNumber]);
      const best = merged.get(key);
      if (best) {
        best.obtained = Math.max(best.obtained, scan.obtained);
        best.available = Math.max(best.available, scan.available);
      } else {
        merged.set(key, {
          testId: scan.testId,
          student: scan.studentNumber,
          obtained: scan.obtained,
          available: scan.available,
        });
      }
      tests.set(scan.testId, Math.max(tests.get(scan.testId) ?? 0, scan.available));
    }
    const results = [...merged.values()];
    const testIds = [...tests.keys()].sort();

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: [created] } = await client.query<{ id: string }>(
        "INSERT INTO imports (records) VALUES ($1) RETURNING id",
        [scans.length],
      );
      // This also locks each test, always in the same order, so two imports for
      // the same test wait their turn instead of miscounting or deadlocking.
      const { rows: marksRaised } = await client.query<{ test_id: string }>(
        `WITH incoming AS (
           SELECT * FROM unnest($1::text[], $2::int[]) AS t(test_id, marks_available)
         ), before AS (
           SELECT t.test_id, t.marks_available FROM tests t JOIN incoming USING (test_id)
         ), saved AS (
           INSERT INTO tests (test_id, marks_available)
           SELECT test_id, marks_available FROM incoming ORDER BY test_id COLLATE "C"
           ON CONFLICT (test_id) DO UPDATE
             SET marks_available = GREATEST(tests.marks_available, EXCLUDED.marks_available)
           RETURNING test_id, marks_available
         )
         SELECT saved.test_id FROM saved JOIN before USING (test_id)
         WHERE saved.marks_available > before.marks_available`,
        [testIds, testIds.map((id) => tests.get(id))],
      );

      const { rows: newScans } = await client.query<{
        test_id: string; scans: number; differs: number; unchecked: number;
      }>(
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
          created!.id,
          scans.map((s) => s.fingerprint),
          scans.map((s) => s.testId),
          scans.map((s) => s.studentNumber),
          scans.map((s) => s.firstName),
          scans.map((s) => s.lastName),
          scans.map((s) => s.scannedOn),
          scans.map((s) => s.obtained),
          scans.map((s) => s.available),
          scans.map((s) => s.talliedObtained),
          scans.map((s) => s.talliedAvailable),
          scans.map((s) => s.check),
        ],
      );

      const { rows: changes } = await client.query<{ test_id: string; new_students: number; raised: number }>(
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
                count(*) FILTER (WHERE saved.obtained > before.obtained)::int AS raised
         FROM saved LEFT JOIN before USING (test_id, student_number)
         GROUP BY saved.test_id`,
        [
          results.map((r) => r.testId),
          results.map((r) => r.student),
          results.map((r) => r.obtained),
          results.map((r) => r.available),
        ],
      );

      const scansByTest = new Map(newScans.map((row) => [row.test_id, row]));
      const changesByTest = new Map(changes.map((row) => [row.test_id, row]));
      const touched = [
        ...new Set([...scansByTest.keys(), ...changesByTest.keys(), ...marksRaised.map((row) => row.test_id)]),
      ];
      if (touched.length > 0) {
        await client.query(
          `UPDATE tests SET
             student_count = student_count + c.new_students,
             scan_count = scan_count + c.scans,
             differs_count = differs_count + c.differs,
             unchecked_count = unchecked_count + c.unchecked,
             version = version + 1,
             updated_at = now()
           FROM unnest($1::text[], $2::int[], $3::int[], $4::int[], $5::int[])
             AS c(test_id, new_students, scans, differs, unchecked)
           WHERE tests.test_id = c.test_id`,
          [
            touched,
            touched.map((id) => changesByTest.get(id)?.new_students ?? 0),
            touched.map((id) => scansByTest.get(id)?.scans ?? 0),
            touched.map((id) => scansByTest.get(id)?.differs ?? 0),
            touched.map((id) => scansByTest.get(id)?.unchecked ?? 0),
          ],
        );
        await client.query(
          `INSERT INTO activity (test_id, import_id, scans, new_students, raised, student_count, mean)
           SELECT c.test_id, $1, c.scans, c.new_students, c.raised, t.student_count,
                  (SELECT sum(r.obtained)::float8 FROM results r WHERE r.test_id = c.test_id)
                    * 100 / (t.student_count::float8 * t.marks_available)
           FROM unnest($2::text[], $3::int[], $4::int[], $5::int[]) AS c(test_id, scans, new_students, raised)
           JOIN tests t USING (test_id)`,
          [
            created!.id,
            touched,
            touched.map((id) => scansByTest.get(id)?.scans ?? 0),
            touched.map((id) => changesByTest.get(id)?.new_students ?? 0),
            touched.map((id) => changesByTest.get(id)?.raised ?? 0),
          ],
        );
      }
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
      `SELECT test_id, scan_count AS scans, student_count AS students,
              scan_count - student_count AS merged, differs_count AS differs, unchecked_count AS unchecked
       FROM tests ORDER BY test_id`,
    );
    return rows;
  }

  /** Changes whenever the snapshot would. Finding one row by its key is all a quiet dashboard costs. */
  async version(testId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ version: string }>(
      "SELECT version FROM tests WHERE test_id = $1",
      [testId],
    );
    return rows[0]?.version ?? null;
  }

  /** Every statistic for a test, worked out once per version and then reused. */
  async snapshot(testId: string): Promise<Snapshot | null> {
    const version = await this.version(testId);
    if (version === null) return null;
    const cached = this.cache.get(testId);
    if (cached?.version === version) return cached;

    // Postgres counts students per score, which is never more rows than there are
    // marks. One statement means the totals and the scores always agree.
    const { rows: [row] } = await this.pool.query<{
      version: string; marks_available: number; scans: number; students: number;
      differs: number; unchecked: number; scores: ScoreCounts;
    }>(
      `SELECT version, marks_available, scan_count AS scans, student_count AS students,
              differs_count AS differs, unchecked_count AS unchecked,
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
      scans: {
        scans: row.scans,
        students: row.students,
        merged: row.scans - row.students,
        differs: row.differs,
        unchecked: row.unchecked,
      },
    };
    if (this.cache.size >= CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(testId, snapshot);
    return snapshot;
  }

  async activity(testId: string, limit = 120): Promise<Activity[]> {
    const { rows } = await this.pool.query<Activity>(
      `SELECT import_id AS id, at, scans, new_students, raised, student_count, mean
       FROM activity WHERE test_id = $1 ORDER BY import_id DESC LIMIT $2`,
      [testId, limit],
    );
    return rows.reverse();
  }

  async recentlyUpdated(limit: number): Promise<string[]> {
    const { rows } = await this.pool.query<{ test_id: string }>(
      "SELECT test_id FROM tests ORDER BY updated_at DESC, test_id LIMIT $1",
      [limit],
    );
    return rows.map((row) => row.test_id);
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
