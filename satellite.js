/* global Store, Geo, Tiles */
(function () {
  const $ = id => document.getElementById(id);
  const VIEW = 'sitetopo.view', GRID = 20;
  const canvas = $('sat'), ctx = canvas.getContext('2d');
  const data = Store.load();
  const current = Store.active(data);
  let view = current ? { lat: current.lat, lon: current.lon, zoom: 15 } : { lat: 49.1, lon: -122.5, zoom: 10 };
  try {
    const v = JSON.parse(localStorage.getItem(VIEW));
    // keep the last scroll position unless a different site was opened since
    if (v && Number.isFinite(v.lat + v.lon + v.zoom) && v.site === (current && current.id)) view = v;
  } catch (e) { /* default view */ }
  let w = 1, h = 1, dpr = 1, me = null, queued = false;

  const say = t => { $('msg').textContent = t; };
  const remember = () => { try { localStorage.setItem(VIEW, JSON.stringify(Object.assign(view, { site: current && current.id }))); } catch (e) { /* not saved */ } };
  const maxZoom = () => Math.min(20, Tiles.SOURCES[Tiles.getPref().source].maxZoom + 3);
  const side = () => Math.min(w, h) * 0.86;                       // dashed square, screen pixels
  const sideMetres = () => side() * Tiles.metresPerPx(view.lat, view.zoom);

  function toScreen(lat, lon) {
    const c = Tiles.toPx(view.lat, view.lon, view.zoom), p = Tiles.toPx(lat, lon, view.zoom);
    return { x: w / 2 + p.x - c.x, y: h / 2 + p.y - c.y };
  }

  // Draw a tile, or a piece of a lower-zoom parent while it loads.
  function drawTile(z, x, y, px, py, size) {
    const t = Tiles.tile(z, x, y, draw);
    if (t && t.ok) return ctx.drawImage(t.img, px, py, size + 0.5, size + 0.5);
    for (let up = 1; up <= 6 && z - up >= 0; up++) {
      const f = 2 ** up, p = Tiles.tile(z - up, Math.floor(x / f), Math.floor(y / f));
      if (p && p.ok) {
        const s = 256 / f, sx = (((x % f) + f) % f) * s, sy = (((y % f) + f) % f) * s;
        return ctx.drawImage(p.img, sx, sy, s, s, px, py, size + 0.5, size + 0.5);
      }
    }
  }

  function dot(lat, lon, fill, label) {
    const s = toScreen(lat, lon);
    if (s.x < -50 || s.y < -20 || s.x > w + 50 || s.y > h + 20) return;
    ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    if (label) {
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(label, s.x + 10, s.y - 7);
      ctx.fillStyle = '#fff'; ctx.fillText(label, s.x + 10, s.y - 7);
    }
  }

  function draw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#56605c'; ctx.fillRect(0, 0, w, h);
      const max = Tiles.SOURCES[Tiles.getPref().source].maxZoom;
      const z = Math.max(0, Math.min(max, Math.round(view.zoom + (dpr > 1.5 ? 1 : 0))));
      const scale = 2 ** (view.zoom - z), size = 256 * scale;
      const c = Tiles.toPx(view.lat, view.lon, z), left = c.x - w / 2 / scale, top = c.y - h / 2 / scale;
      for (let y = Math.floor(top / 256); (y * 256 - top) * scale < h; y++)
        for (let x = Math.floor(left / 256); (x * 256 - left) * scale < w; x++)
          drawTile(z, x, y, (x * 256 - left) * scale, (y * 256 - top) * scale, size);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
      ctx.strokeRect((w - side()) / 2, (h - side()) / 2, side(), side());
      ctx.setLineDash([]);
      ctx.font = '12px system-ui, sans-serif';
      for (const s of data.sites) for (const p of s.points) dot(p.lat, p.lon, '#e4572e', view.zoom >= 15 ? p.name : '');
      if (me) dot(me.lat, me.lon, '#2b7fff', 'You');
    });
  }

  // ---- scroll and zoom ----
  function move(dx, dy) {
    const c = Tiles.toPx(view.lat, view.lon, view.zoom);
    const ll = Tiles.fromPx(c.x - dx, c.y - dy, view.zoom);
    view.lat = Math.max(-85, Math.min(85, ll.lat));
    view.lon = ((ll.lon + 540) % 360) - 180;
  }
  function zoom(f, x, y) {
    const next = Math.max(3, Math.min(maxZoom(), view.zoom + Math.log2(f)));
    const k = 2 ** (next - view.zoom);
    move((x - w / 2) * (1 - k), (y - h / 2) * (1 - k)); // keep the spot under the fingers still
    view.zoom = next;
  }
  const touches = new Map();
  const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, local(e)); });
  canvas.addEventListener('pointermove', e => {
    const old = touches.get(e.pointerId);
    if (!old) return;
    const now = local(e), dx = now.x - old.x, dy = now.y - old.y;
    if (touches.size === 1) move(dx, dy);
    else if (touches.size === 2) {
      const other = [...touches].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y);
      move(dx / 2, dy / 2);
      if (before > 0 && after > 0) zoom(after / before, (now.x + other.x) / 2, (now.y + other.y) / 2);
    }
    touches.set(e.pointerId, now);
    draw();
  });
  const end = e => { if (touches.delete(e.pointerId) && !touches.size) remember(); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); remember(); draw(); }, { passive: false });

  $('locate').onclick = async () => {
    $('locate').disabled = true; say('Finding you…');
    try {
      me = await Geo.locate();
      view.lat = me.lat; view.lon = me.lon; view.zoom = Math.min(17, maxZoom());
      say(`You are here (±${Math.round(me.accuracy)} m).`);
      remember(); draw();
    } catch (e) { say(e.message); }
    $('locate').disabled = false;
  };

  // ---- flip to 3D ----
  function open3D(site) {
    site.photo = true;
    data.activeId = site.id;
    if (!Store.save(data)) return;
    current && (view.site = site.id);
    try { localStorage.setItem(VIEW, JSON.stringify(Object.assign(view, { site: site.id }))); } catch (e) { /* not saved */ }
    location.href = 'index.html?flip';
  }
  $('flip').onclick = async () => {
    const metres = sideMetres();
    if (metres > 5000) return say('Zoom in more to flip to 3D (5 km or less).');
    const size = Math.max(150, Math.round(metres));
    const centre = { lat: view.lat, lon: view.lon };
    // Reuse a saved site if it covers this view, so its points show.
    const covers = s => {
      if (!s.terrain.length) return false;
      const d = Geo.toXY(s, centre.lat, centre.lon), room = (s.size - size) / 2 + 1;
      return Math.abs(d.x) <= room && Math.abs(d.y) <= room && size >= s.size * 0.4;
    };
    const saved = [current, ...data.sites].find(s => s && covers(s));
    if (saved) return open3D(saved);
    $('flip').disabled = true; say('Building 3D view…');
    try {
      const coords = Geo.grid(centre, size, GRID);
      const z = await Geo.elevations(coords);
      const terrain = coords.map((c, i) => ({ lat: c.lat, lon: c.lon, z: z[i] })).filter(Store.validPoint);
      const site = {
        id: Store.uid(), name: `View ${centre.lat.toFixed(4)}, ${centre.lon.toFixed(4)}`,
        lat: centre.lat, lon: centre.lon, size, terrain, points: [], showTerrain: true, auto: true
      };
      // earlier flipped views are only kept if you saved points on them
      data.sites = data.sites.filter(s => !(s.auto && !s.points.length));
      data.sites.push(site);
      open3D(site);
    } catch (e) { say(e.message); }
    $('flip').disabled = false;
  };

  // ---- imagery choice ----
  const credit = () => { $('credit').innerHTML = Tiles.SOURCES[Tiles.getPref().source].credit; };
  $('imagery').onclick = () => {
    const p = Tiles.getPref();
    $('source').value = p.source; $('key').value = p.key;
    $('sheet').returnValue = '';
    $('sheet').showModal();
  };
  $('cancel').onclick = () => $('sheet').close();
  $('sheet').addEventListener('close', () => {
    if ($('sheet').returnValue !== 'save') return;
    const source = $('source').value, key = $('key').value.trim();
    if (source === 'esri' && !key) return say('Sharp imagery needs a key.');
    Tiles.setPref({ source, key });
    view.zoom = Math.min(view.zoom, maxZoom());
    credit(); draw();
  });

  new ResizeObserver(() => {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    draw();
  }).observe($('stage'));
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  credit();
})();
