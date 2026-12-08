# GPS Logger

A single-page app that records your GPS position in the browser's localStorage and exports it as CSV.

The whole app, including its styles and script, is the single file `index.html`.

## Running

Browsers only share location with pages loaded over `https://` (or from `localhost` on the same device). Opening the file straight from a phone's storage, or over plain `http://` on your local network, will not get a GPS fix; the page shows "This page must be opened over https://" instead.

## Importing CSV exports into PostGIS

`importer/import_csv.py` loads exported CSVs into a `gps_points` table (PostGIS `geography(Point, 4326)`).
Each export contains every saved point, so rows whose `timestamp_utc` is already stored are skipped;
importing the same file twice is safe.

Requirements: PostgreSQL with the PostGIS extension available (Postgres.app includes it) and [uv](https://docs.astral.sh/uv/).

```sh
createdb gps_history                     # once
uv run python importer/import_csv.py sample-data/NYC-Walk-gps-locations.csv
```

The script creates the extension, table and spatial index if they do not exist.
Set `DATABASE_URL` to use another database (default: `postgresql:///gps_history`).

Run the tests with `uv run pytest`.
