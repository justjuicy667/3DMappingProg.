// Satellite imagery: sources, Web Mercator maths, tile loading.
(function (root) {
  const PREF = 'sitetopo.imagery';
  const SOURCES = {
    free: {
      maxZoom: 14,
      url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`,
      credit: '<a href="https://s2maps.eu">Sentinel-2 cloudless - https://s2maps.eu</a> by <a href="https://eox.at">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017)'
    },
    esri: {
      maxZoom: 19,
      url: (z, x, y, key) => `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?token=${encodeURIComponent(key)}`,
      credit: 'Powered by <a href="https://www.esri.com">Esri</a> · Esri, Maxar, Earthstar Geographics, and the GIS User Community'
    }
  };

  function getPref() {
    try {
      const p = JSON.parse(localStorage.getItem(PREF));
      if (p && p.source === 'esri' && p.key) return p;
    } catch (e) { /* use the free layer */ }
    return { source: 'free', key: '' };
  }
  function setPref(p) { try { localStorage.setItem(PREF, JSON.stringify(p)); } catch (e) { /* not saved */ } }

  // World pixel coordinates at a zoom level.
  function toPx(lat, lon, z) {
    const n = 256 * Math.pow(2, z), s = Math.sin(Math.max(-85, Math.min(85, lat)) * Math.PI / 180);
    return { x: (lon + 180) / 360 * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
  }
  function fromPx(x, y, z) {
    const n = 256 * Math.pow(2, z);
    return { lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, lon: x / n * 360 - 180 };
  }
  const metresPerPx = (lat, z) => 156543.03392 * Math.cos(lat * Math.PI / 180) / Math.pow(2, z);

  const cache = new Map();
  function tile(z, x, y, onDone) {
    const pref = getPref(), src = SOURCES[pref.source], n = 2 ** z;
    if (y < 0 || y >= n) return null;
    const url = src.url(z, ((x % n) + n) % n, y, pref.key);
    let t = cache.get(url);
    if (!t) {
      const img = new Image();
      t = { img, ok: false, failed: false, waiting: [] };
      img.crossOrigin = 'anonymous'; // needed to drape the photo in 3D
      const done = ok => { t.ok = ok; t.failed = !ok; t.waiting.splice(0).forEach(f => f()); };
      img.onload = () => done(true);
      img.onerror = () => done(false);
      img.src = url;
      cache.set(url, t);
      if (cache.size > 400) cache.delete(cache.keys().next().value);
    }
    if (onDone && !t.ok && !t.failed) t.waiting.push(onDone);
    return t;
  }

  // One picture covering a lat/lon box, plus a function mapping lat/lon to texture coordinates.
  async function photo(box) {
    const src = SOURCES[getPref().source];
    let z = src.maxZoom, a, b;
    for (; z > 0; z--) {
      a = toPx(box.north, box.west, z); b = toPx(box.south, box.east, z);
      if (Math.max(b.x - a.x, b.y - a.y) <= 1536) break;
    }
    const w = Math.max(1, Math.ceil(b.x - a.x)), h = Math.max(1, Math.ceil(b.y - a.y));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#888'; ctx.fillRect(0, 0, w, h);
    const jobs = [];
    let loaded = 0;
    for (let ty = Math.floor(a.y / 256); ty * 256 < b.y; ty++)
      for (let tx = Math.floor(a.x / 256); tx * 256 < b.x; tx++)
        jobs.push(new Promise(resolve => {
          let t = null;
          const paint = () => {
            if (t.ok) { ctx.drawImage(t.img, tx * 256 - a.x, ty * 256 - a.y); loaded++; }
            resolve();
          };
          t = tile(z, tx, ty, () => paint());
          if (!t) resolve(); else if (t.ok || t.failed) paint();
        }));
    await Promise.all(jobs);
    if (!loaded) throw new Error('Satellite photo did not load. Check your connection or imagery key.');
    const uv = (lat, lon) => { const p = toPx(lat, lon, z); return [(p.x - a.x) / w, (p.y - a.y) / h]; };
    return { canvas, uv, credit: src.credit };
  }

  const api = { SOURCES, getPref, setPref, toPx, fromPx, metresPerPx, tile, photo };
  if (typeof module !== 'undefined') module.exports = api; else root.Tiles = api;
})(this);
