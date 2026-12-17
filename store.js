// Saved sites and points. Everything stays in this browser (localStorage).
(function (root) {
  const KEY = 'sitetopo.v1';
  const fresh = () => ({ activeId: null, sites: [] });
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const validPoint = p => !!p && num(p.lat, -90, 90) && num(p.lon, -180, 180) && num(p.z, -12000, 9000);
  const validSite = s => !!s && typeof s.id === 'string' && num(s.lat, -90, 90) && num(s.lon, -180, 180) &&
    Array.isArray(s.points) && s.points.every(validPoint) && Array.isArray(s.terrain) && s.terrain.every(validPoint);

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.sites)) return d;
    } catch (e) { /* unreadable storage: start empty */ }
    return fresh();
  }
  function save(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (e) { alert('Could not save. Browser storage is full or blocked.'); return false; }
  }
  const active = data => data.sites.find(s => s.id === data.activeId) || data.sites[0] || null;

  // CSV: name,latitude,longitude,elevation_m
  function toCSV(points) {
    const q = s => '"' + String(s).replace(/"/g, '""') + '"';
    return ['name,latitude,longitude,elevation_m']
      .concat(points.map(p => [q(p.name), p.lat, p.lon, p.z].join(','))).join('\n') + '\n';
  }
  function splitCSVLine(line) {
    const out = []; let cur = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (quoted) {
        if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (c === '"') quoted = false;
        else cur += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }
  function fromCSV(text) {
    const points = []; let skipped = 0;
    text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((line, i) => {
      if (!line.trim()) return;
      const [name, lat, lon, z] = splitCSVLine(line);
      const n = v => (v === undefined || v.trim() === '' ? NaN : Number(v));
      const p = { id: uid(), name: (name || '').trim() || 'Point', lat: n(lat), lon: n(lon), z: n(z) };
      if (validPoint(p)) points.push(p);
      else if (i > 0) skipped++;
    });
    return { points, skipped };
  }

  function download(filename, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  const api = { load, save, active, uid, validPoint, validSite, toCSV, fromCSV, download };
  if (typeof module !== 'undefined') module.exports = api; else root.Store = api;
})(this);
