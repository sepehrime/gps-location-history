"""Unit tests for mapper/export_map.py."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "mapper"))

from export_map import PLACEHOLDER, render_html  # noqa: E402


def test_render_html_embeds_data_and_escapes_script_end():
    geojson = {"type": "FeatureCollection", "features": [
        {"type": "Feature", "geometry": {"type": "Point", "coordinates": [-73.97, 40.77]},
         "properties": {"time": "2026-11-14T15:00:12Z", "note": "</script><b>x</b>"}}]}
    html = render_html(geojson)
    assert PLACEHOLDER not in html
    assert "<\\/script><b>x<\\/b>" in html
    assert html.count("</script>") == 2  # only the template's Leaflet and inline script tags
