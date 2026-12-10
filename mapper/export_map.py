"""Write an HTML map of all points in the gps_points table.

Usage: python mapper/export_map.py [output.html]   (default: maps/gps-map.html)
Connection: DATABASE_URL environment variable (default: postgresql:///gps_history).
The points are embedded in the page, so the output opens directly in a browser.
"""
import json
import os
import sys
from pathlib import Path

import psycopg

TEMPLATE = Path(__file__).with_name("map_template.html")
PLACEHOLDER = "/*__GPS_DATA__*/null"
DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / "maps" / "gps-map.html"

QUERY = """
SELECT json_build_object(
  'type', 'FeatureCollection',
  'features', coalesce(json_agg(json_build_object(
    'type', 'Feature',
    'geometry', ST_AsGeoJSON(geom)::json,
    'properties', json_build_object(
      'time', timestamp_utc, 'note', note,
      'accuracy_m', accuracy_m, 'speed_mps', speed_mps)
  ) ORDER BY timestamp_utc), '[]'::json))
FROM gps_points
"""


def fetch_geojson(conn):
    """Return all points as a GeoJSON FeatureCollection dict, sorted by time."""
    return conn.execute(QUERY).fetchone()[0]


def render_html(geojson):
    """Embed geojson in the map template and return the page text.

    "</" is escaped so a note containing "</script>" cannot end the script block.
    """
    data = json.dumps(geojson).replace("</", "<\\/")
    return TEMPLATE.read_text(encoding="utf-8").replace(PLACEHOLDER, data, 1)


def main(output):
    """Query the database and write the map to output."""
    url = os.environ.get("DATABASE_URL", "postgresql:///gps_history")
    with psycopg.connect(url) as conn:
        geojson = fetch_geojson(conn)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(render_html(geojson), encoding="utf-8")
    print(f"{output}: {len(geojson['features'])} points")


if __name__ == "__main__":
    main(Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_OUTPUT)
