{
  const STORE_KEY = "gpsLogger.points";
  const $ = id => document.getElementById(id);
  let latest = null;                 // most recent GeolocationPosition

  // ---------- storage ----------
  function loadPoints() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
    catch { return []; }
  }
  function savePoints(points) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(points)); return true; }
    catch { return false; }
  }

  // ---------- quality gate ----------
  // Decide whether a GPS fix is good enough to save.
  // Return { ok: true } to save, or { ok: false, reason: "..." } to refuse.
  // coords has: latitude, longitude, accuracy (meters), altitude, speed, heading
  // lastPoint is the previously saved record (or undefined).
  function shouldSave(coords, lastPoint) {
    const MAX_ACCURACY_M = 100;  // reject fixes fuzzier than this
    const MIN_MOVE_M = 5;        // treat closer saves as duplicates...
    const DUP_WINDOW_MS = 60000; // ...but only within 1 minute of the last save

    if (coords.accuracy > MAX_ACCURACY_M) {
      return { ok: false, reason: `accuracy ${Math.round(coords.accuracy)} m is worse than ${MAX_ACCURACY_M} m. Wait a moment or move outside.` };
    }
    if (lastPoint) {
      const moved = distanceMeters(lastPoint, coords);
      const age = Date.now() - new Date(lastPoint.timestamp_utc).getTime();
      if (moved < MIN_MOVE_M && age < DUP_WINDOW_MS) {
        return { ok: false, reason: `only ${moved.toFixed(1)} m from your last save ${Math.round(age / 1000)} s ago (looks like a double tap).` };
      }
    }
    return { ok: true };
  }

  // Haversine distance between two {latitude, longitude} objects, in meters.
  function distanceMeters(a, b) {
    const R = 6371000, toRad = d => d * Math.PI / 180;
    const dLat = toRad(b.latitude - a.latitude), dLon = toRad(b.longitude - a.longitude);
    const h = Math.sin(dLat/2)**2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon/2)**2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // ---------- CSV ----------
  const COLUMNS = ["timestamp_utc","latitude","longitude","accuracy_m","altitude_m","speed_mps","heading_deg","note"];
  const csvCell = v => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  function toCSV(points) {
    const lines = [COLUMNS.join(",")];
    for (const p of points) lines.push(COLUMNS.map(c => csvCell(p[c])).join(","));
    return lines.join("\n") + "\n";
  }
  function fileName() {
    const d = new Date(), pad = n => String(n).padStart(2, "0");
    return `gps-log-${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}.csv`;
  }

  // ---------- UI ----------
  const fmt = (v, digits, unit) => (v === null || v === undefined || Number.isNaN(v)) ? "—" : v.toFixed(digits) + unit;
  function setStatus(text, cls) { $("status").textContent = text; $("status").className = "status " + (cls || ""); }
  function flash(text, warn) { $("msg").textContent = text; $("msg").className = "msg" + (warn ? " warn" : ""); }

  function render() {
    const points = loadPoints();
    $("count").textContent = points.length;
    if (!points.length) { $("list").innerHTML = '<div class="empty">Nothing saved yet.</div>'; return; }
    const rows = points.slice(-20).reverse().map(p => {
      const tr = document.createElement("tr");
      [new Date(p.timestamp_utc).toLocaleString(), p.latitude.toFixed(6) + ", " + p.longitude.toFixed(6), p.note || ""]
        .forEach(t => { const td = document.createElement("td"); td.textContent = t; tr.appendChild(td); });
      return tr;
    });
    const table = document.createElement("table");
    table.innerHTML = "<thead><tr><th>Time</th><th>Lat, Lon</th><th>Note</th></tr></thead>";
    const tb = document.createElement("tbody"); rows.forEach(r => tb.appendChild(r)); table.appendChild(tb);
    $("list").replaceChildren(table);
    if (points.length > 20) { const d = document.createElement("div"); d.className = "empty"; d.textContent = `Showing latest 20 of ${points.length}. All are in the CSV.`; $("list").appendChild(d); }
  }

  function onPosition(pos) {
    latest = pos;
    const c = pos.coords;
    $("coords").textContent = c.latitude.toFixed(6) + ", " + c.longitude.toFixed(6);
    $("acc").textContent = fmt(c.accuracy, 0, " m");
    $("alt").textContent = fmt(c.altitude, 1, " m");
    $("spd").textContent = c.speed == null ? "—" : (c.speed * 3.6).toFixed(1) + " km/h";
    $("hdg").textContent = fmt(c.heading, 0, "°");
    $("time").textContent = new Date(pos.timestamp).toLocaleTimeString();
    setStatus("Live GPS ✓", "ok");
    $("saveBtn").disabled = false;
  }
  function onError(err) {
    const msgs = { 1: "Location permission denied. Allow location for this site in your browser settings.",
                   2: "Position unavailable. Try going outside or turning on GPS.",
                   3: "GPS timed out. Still trying…" };
    setStatus(msgs[err.code] || err.message, "err");
  }

  // ---------- actions ----------
  $("saveBtn").addEventListener("click", () => {
    if (!latest) return;
    const c = latest.coords, points = loadPoints();
    const verdict = shouldSave(c, points[points.length - 1]);
    if (!verdict.ok) { flash("Not saved: " + verdict.reason, true); return; }
    points.push({
      timestamp_utc: new Date(latest.timestamp).toISOString(),
      latitude: c.latitude, longitude: c.longitude,
      accuracy_m: c.accuracy, altitude_m: c.altitude, speed_mps: c.speed, heading_deg: c.heading,
      note: $("note").value.trim()
    });
    if (!savePoints(points)) { flash("Could not save: browser storage is full or blocked.", true); return; }
    $("note").value = "";
    flash(`Saved point #${points.length}`);
    render();
  });

  $("dlBtn").addEventListener("click", () => {
    const points = loadPoints();
    if (!points.length) return flash("Nothing to download yet.", true);
    const url = URL.createObjectURL(new Blob([toCSV(points)], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    flash("CSV downloaded.");
  });

  $("shareBtn").addEventListener("click", async () => {
    const points = loadPoints();
    if (!points.length) return flash("Nothing to share yet.", true);
    const file = new File([toCSV(points)], fileName(), { type: "text/csv" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "GPS log" }); }
      catch (e) { if (e.name !== "AbortError") flash("Share failed: " + e.message, true); }
    } else flash("Sharing files isn't supported here. Use Download instead.", true);
  });

  $("copyBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(toCSV(loadPoints())); flash("CSV copied to clipboard."); }
    catch { flash("Copy blocked by the browser.", true); }
  });

  $("clearBtn").addEventListener("click", () => { $("confirmBox").style.display = "block"; });
  $("confirmNo").addEventListener("click", () => { $("confirmBox").style.display = "none"; });
  $("confirmYes").addEventListener("click", () => {
    savePoints([]); $("confirmBox").style.display = "none"; flash("All points cleared."); render();
  });

  // ---------- start ----------
  render();
  if (!window.isSecureContext) setStatus("This page must be opened over https:// for GPS to work.", "err");
  else if (!("geolocation" in navigator)) setStatus("This browser has no geolocation support.", "err");
  else navigator.geolocation.watchPosition(onPosition, onError, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
}
