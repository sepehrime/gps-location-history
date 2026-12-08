"""Import GPS Logger CSV exports into a PostGIS table, skipping points already stored.

Usage: python importer/import_csv.py data/*.csv
Connection: DATABASE_URL environment variable (default: postgresql:///gps_history).
"""
import csv
import os
import sys
from pathlib import Path

import psycopg

COLUMNS = ["timestamp_utc", "latitude", "longitude", "accuracy_m", "altitude_m",
           "speed_mps", "heading_deg", "note"]
FORMULA_CHARS = "=+-@\t\r"

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS gps_points (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  timestamp_utc timestamptz NOT NULL UNIQUE,
  latitude      double precision NOT NULL,
  longitude     double precision NOT NULL,
  accuracy_m    real,
  altitude_m    real,
  speed_mps     real,
  heading_deg   real,
  note          text,
  geom          geography(Point, 4326) NOT NULL,
  source_file   text NOT NULL,
  imported_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gps_points_geom_idx ON gps_points USING gist (geom);
"""

CREATE_STAGING = """
CREATE TEMP TABLE staging (
  timestamp_utc timestamptz NOT NULL,
  latitude double precision NOT NULL, longitude double precision NOT NULL,
  accuracy_m real, altitude_m real, speed_mps real, heading_deg real, note text
) ON COMMIT DROP
"""

INSERT_NEW = """
INSERT INTO gps_points (timestamp_utc, latitude, longitude, accuracy_m, altitude_m,
                        speed_mps, heading_deg, note, geom, source_file)
SELECT timestamp_utc, latitude, longitude, accuracy_m, altitude_m,
       speed_mps, heading_deg, note,
       ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography, %s
FROM staging
ON CONFLICT (timestamp_utc) DO NOTHING
"""


def clean_note(note):
    """Undo the export's spreadsheet escaping.

    note: note text from the CSV ("" when empty).
    Returns: the original note, or None when empty. A leading ' added before a formula
    character (= + - @ tab CR) is removed.
    """
    if not note:
        return None
    if note[0] == "'" and note[1:2] and note[1] in FORMULA_CHARS:
        return note[1:]
    return note


def read_rows(path):
    """Read a GPS Logger CSV.

    path: file path.
    Returns: list of tuples in COLUMNS order; empty cells become None, notes are cleaned.
    """
    with open(path, newline="", encoding="utf-8") as fh:
        rows = []
        for rec in csv.DictReader(fh):
            values = [rec[c] or None for c in COLUMNS[:-1]]
            rows.append((*values, clean_note(rec["note"])))
        return rows


def import_file(conn, path):
    """Load one CSV in a single transaction.

    conn: open psycopg connection. path: CSV file path.
    Returns: (rows read, rows newly inserted).
    """
    rows = read_rows(path)
    with conn.transaction(), conn.cursor() as cur:
        cur.execute(CREATE_STAGING)
        with cur.copy(f"COPY staging ({', '.join(COLUMNS)}) FROM STDIN") as copy:
            for row in rows:
                copy.write_row(row)
        cur.execute(INSERT_NEW, (Path(path).name,))
        return len(rows), cur.rowcount


def main(paths):
    """Create the schema if needed, then import each CSV and print a summary line per file."""
    url = os.environ.get("DATABASE_URL", "postgresql:///gps_history")
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute(SCHEMA)
        for path in paths:
            read, new = import_file(conn, path)
            print(f"{path}: {read} read, {new} new, {read - new} already present")


if __name__ == "__main__":
    main(sys.argv[1:])
