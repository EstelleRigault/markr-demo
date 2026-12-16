/** Safe to run on every start: it only creates what is missing. */
export const schema = `
-- One row per test. Running totals keep the test list fast however many results there are,
-- and "version" goes up whenever something a dashboard shows has changed.
CREATE TABLE IF NOT EXISTS tests (
  test_id         text COLLATE "C" PRIMARY KEY,
  marks_available integer NOT NULL,
  student_count   integer NOT NULL DEFAULT 0,
  marks_total     bigint  NOT NULL DEFAULT 0, -- every student's marks added up, for the average
  scan_count      integer NOT NULL DEFAULT 0,
  differs_count   integer NOT NULL DEFAULT 0,
  unchecked_count integer NOT NULL DEFAULT 0,
  version         bigint  NOT NULL DEFAULT 0,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- One row per student per test, holding their highest marks.
CREATE TABLE IF NOT EXISTS results (
  test_id        text COLLATE "C" NOT NULL REFERENCES tests,
  student_number text COLLATE "C" NOT NULL,
  obtained       integer NOT NULL,
  available      integer NOT NULL,
  PRIMARY KEY (test_id, student_number),
  CHECK (obtained >= 0 AND available > 0 AND obtained <= available)
);
CREATE INDEX IF NOT EXISTS results_by_score ON results (test_id, obtained);

-- A record of each document we accepted.
CREATE TABLE IF NOT EXISTS imports (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  received_at timestamptz NOT NULL DEFAULT now(),
  records     integer NOT NULL
);

-- Every scan as it arrived, for following up questions.
CREATE TABLE IF NOT EXISTS scans (
  fingerprint        text PRIMARY KEY,
  import_id          bigint NOT NULL REFERENCES imports,
  test_id            text COLLATE "C" NOT NULL REFERENCES tests,
  student_number     text COLLATE "C" NOT NULL,
  first_name         text,
  last_name          text,
  scanned_on         text,
  obtained           integer NOT NULL,
  available          integer NOT NULL,
  tallied_obtained   integer,
  tallied_available  integer,
  check_status       text NOT NULL CHECK (check_status IN ('matched', 'differs', 'unchecked'))
);
CREATE INDEX IF NOT EXISTS scans_by_student ON scans (test_id, student_number);
CREATE INDEX IF NOT EXISTS scans_to_check ON scans (test_id, student_number) WHERE check_status = 'differs';

-- What each import did to each test. Groups only, never individual students.
CREATE TABLE IF NOT EXISTS activity (
  test_id       text COLLATE "C" NOT NULL REFERENCES tests,
  import_id     bigint NOT NULL REFERENCES imports,
  at            timestamptz NOT NULL DEFAULT now(),
  scans         integer NOT NULL,
  new_students  integer NOT NULL,
  raised        integer NOT NULL,
  student_count integer NOT NULL,
  mean          double precision NOT NULL,
  PRIMARY KEY (test_id, import_id)
);
CREATE INDEX IF NOT EXISTS activity_by_time ON activity (at);
`;
