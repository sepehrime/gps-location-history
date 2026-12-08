"""Unit tests for the CSV parsing in importer/import_csv.py."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "importer"))

from import_csv import clean_note, read_rows  # noqa: E402

SAMPLE = Path(__file__).resolve().parents[1] / "sample-data" / "NYC-Walk-gps-locations.csv"


def test_clean_note_strips_formula_escape():
    assert clean_note("'=SUM(A1)") == "=SUM(A1)"
    assert clean_note("'-ish near the park") == "-ish near the park"


def test_clean_note_keeps_other_text():
    assert clean_note("Rock 'n' roll") == "Rock 'n' roll"
    assert clean_note("'quoted'") == "'quoted'"
    assert clean_note("") is None


def test_read_rows_sample():
    rows = read_rows(SAMPLE)
    assert len(rows) == 16
    first = rows[0]
    assert first[0] == "2026-11-14T15:00:12.000Z"
    assert first[6] is None  # empty heading becomes NULL
    assert first[7] == "Start: Bethesda Terrace, Central Park"
    assert rows[8][7] == 'Grand Central, "Whispering Gallery"'
