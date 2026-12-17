/* global Store, Geo, Surface, View3D, Tiles */
(function () {
  const $ = id => document.getElementById(id);
  const data = Store.load();
  const site = Store.active(data);
  const overlay = $('overlay'), glCanvas = $('gl'), ctx = overlay.getContext('2d');
  const render = View3D.createRenderer(glCanvas);
  const cam = { yaw: -0.6, pitch: 0.65, scale: 1, panX: 0, panY: 0, exag: 2, w: 1, h: 1, cx: 0, cy: 0, cz: 0 };
  let mesh = { verts: [], tris: [], lines: [], zMin: 0, zMax: 0, step: 1 };
  let proj = [], me = null, fitted = false, queued = false;

  function build() {
    if (!site) return;
    const at = p => Object.assign(Geo.toXY(site, p.lat, p.lon), { z: p.z });
    const terrain = site.showTerrain === false ? [] : site.terrain.map(at);
    const points = site.points.map(p => Object.assign(at(p), { point: p }));
    const n = Math.round(Math.sqrt(site.terrain.length)) || 2;
    const verts = Surface.combine(terrain, points, terrain.length ? site.size / (n - 1) : 0);
    const tris = Surface.triangulate(verts);
    const zs = verts.map(v => v.z);
    const zMin = zs.length ? Math.min(...zs) : 0, zMax = zs.length ? Math.max(...zs) : 0;
    const step = Surface.contourStep(zMax - zMin);
    mesh = { verts, tris, points, zMin, zMax, step, lines: zMax - zMin > 0.05 ? Surface.contours(verts, tris, step) : [] };
    cam.cz = (zMin + zMax) / 2;
    $('empty').hidden = verts.length > 0;
    info();
    drape();
  }

  // ---- satellite photo on the surface ----
  let photoJob = 0;
  async function drape() {
    const job = ++photoJob, target = mesh;
    $('photo').setAttribute('aria-pressed', String(!!site.photo));
    $('credit').textContent = '';
    delete target.photo;
    if (!site.photo || !target.tris.length) return draw();
    const lls = target.verts.map(v => Geo.toLL(site, v.x, v.y));
    const lats = lls.map(p => p.lat), lons = lls.map(p => p.lon);
    try {
      const pic = await Tiles.photo({ north: Math.max(...lats), south: Math.min(...lats), west: Math.min(...lons), east: Math.max(...lons) });
      if (job !== photoJob) return;
      target.photo = { canvas: pic.canvas, uv: lls.map(p => pic.uv(p.lat, p.lon)) };
      $('credit').innerHTML = pic.credit;
      draw();
    } catch (e) { if (job === photoJob) info(e.message); }
  }

  // tilt between flat and 3D
  function tilt(yaw, pitch, done) {
    const from = { yaw: cam.yaw, pitch: cam.pitch }, start = performance.now();
    const turn = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
    (function step(now) {
      const t = Math.min(1, Math.max(0, (now - start) / 700)), k = t * t * (3 - 2 * t);
      cam.yaw = from.yaw + turn * k; cam.pitch = from.pitch + (pitch - from.pitch) * k;
      draw();
      if (t < 1) requestAnimationFrame(step); else if (done) done();
    })(start);
  }

  function info(extra) {
    if (!site) return;
    const parts = [];
    if (mesh.verts.length) parts.push(`${mesh.zMin.toFixed(1)}–${mesh.zMax.toFixed(1)} m · contours ${mesh.step} m`);
    if (mesh.verts.length && !mesh.tris.length) parts.push('Add 3 or more points (not in a line) to make a surface.');
    if (extra) parts.push(extra);
    $('info').textContent = parts.join('\n');
  }

  function fit() {
    if (!mesh.verts.length) return;
    const xs = mesh.verts.map(v => v.x), ys = mesh.verts.map(v => v.y);
    cam.cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    cam.cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 20);
    cam.scale = Math.min(cam.w, cam.h) / (span * 1.45);
    cam.panX = cam.panY = 0;
    fitted = true;
  }

  function resize() {
    const r = overlay.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cam.w = r.width; cam.h = r.height;
    for (const c of [overlay, glCanvas]) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!fitted) fit();
    draw();
  }

  // Is the surface in front of this spot?
  function hidden(s) {
    const eps = 1.5 / cam.scale;
    return mesh.tris.some(([i, j, k]) => {
      const w = Surface.bary(s.x, s.y, proj[i], proj[j], proj[k]);
      return w && w[0] * proj[i].depth + w[1] * proj[j].depth + w[2] * proj[k].depth > s.depth + eps;
    });
  }

  function marker(s, fill, label, faded) {
    ctx.globalAlpha = faded ? 0.35 : 1;
    ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    if (label) {
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(label, s.x + 10, s.y - 7);
      ctx.fillStyle = '#fff'; ctx.fillText(label, s.x + 10, s.y - 7);
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      proj = render ? render(cam, mesh) : [];
      ctx.clearRect(0, 0, cam.w, cam.h);
      if (!mesh.verts.length) return;
      ctx.font = '12px system-ui, sans-serif';
      const labels = mesh.points.length <= 30;
      for (const p of mesh.points) {
        const s = View3D.project(cam, p);
        marker(s, '#e4572e', labels ? `${p.point.name} ${p.z.toFixed(2)}` : '', hidden(s));
      }
      if (me) { const s = View3D.project(cam, me); marker(s, '#2b7fff', 'You', hidden(s)); }
      // north arrow
      const a = { x: cam.w - 26, y: 30 };
      const nx = -Math.sin(cam.yaw), ny = -Math.cos(cam.yaw) * Math.sin(cam.pitch), len = Math.hypot(nx, ny) || 1;
      ctx.strokeStyle = ctx.fillStyle = getComputedStyle(document.body).color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(a.x - nx / len * 12, a.y - ny / len * 12); ctx.lineTo(a.x + nx / len * 12, a.y + ny / len * 12); ctx.stroke();
      ctx.fillText('N', a.x + nx / len * 20 - 4, a.y + ny / len * 20 + 4);
    });
  }

  // ---- add / edit a point ----
  let editing = null;
  function openSheet(point, isNew) {
    editing = { point, isNew };
    $('sheetTitle').textContent = isNew ? 'New point' : 'Edit point';
    $('pName').value = point.name;
    $('pZ').value = Number(point.z.toFixed(3));
    $('pPos').textContent = `${point.lat.toFixed(6)}, ${point.lon.toFixed(6)}`;
    $('pDelete').hidden = isNew;
    $('sheet').returnValue = '';
    $('sheet').showModal();
  }
  function commit() {
    Store.save(data); build(); draw();
  }
  $('sheet').addEventListener('close', () => {
    if ($('sheet').returnValue !== 'save' || !editing) return;
    const z = Number($('pZ').value);
    const next = Object.assign({}, editing.point, { name: $('pName').value.trim() || 'Point', z });
    if (!Store.validPoint(next)) return alert('That elevation is out of range.');
    if (editing.isNew) site.points.push(next); else Object.assign(editing.point, next);
    commit();
  });
  $('pCancel').onclick = () => $('sheet').close();
  $('pDelete').onclick = () => {
    if (!confirm('Delete this point?')) return;
    site.points = site.points.filter(p => p !== editing.point);
    $('sheet').close(); commit();
  };

  const newPoint = (lat, lon, z) => ({ id: Store.uid(), name: 'P' + (site.points.length + 1), lat, lon, z });

  function tap(x, y) {
    if (!site || !mesh.verts.length) return;
    let best = null, bestD = 20;
    for (const p of mesh.points) {
      const s = View3D.project(cam, p), d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD && !hidden(s)) { best = p.point; bestD = d; }
    }
    if (best) return openSheet(best, false);
    let hit = null;
    for (const t of mesh.tris) {
      const w = Surface.bary(x, y, proj[t[0]], proj[t[1]], proj[t[2]]);
      if (!w) continue;
      const mix = key => w[0] * mesh.verts[t[0]][key] + w[1] * mesh.verts[t[1]][key] + w[2] * mesh.verts[t[2]][key];
      const depth = w[0] * proj[t[0]].depth + w[1] * proj[t[1]].depth + w[2] * proj[t[2]].depth;
      if (!hit || depth > hit.depth) hit = { x: mix('x'), y: mix('y'), z: mix('z'), depth };
    }
    if (hit) { const ll = Geo.toLL(site, hit.x, hit.y); openSheet(newPoint(ll.lat, ll.lon, hit.z), true); }
  }

  // ---- gestures: one finger spins, two fingers zoom and move ----
  const touches = new Map();
  let moved = 0;
  const local = e => { const r = overlay.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  overlay.addEventListener('pointerdown', e => {
    overlay.setPointerCapture(e.pointerId);
    if (!touches.size) moved = 0; else moved = 99;
    touches.set(e.pointerId, local(e));
  });
  overlay.addEventListener('pointermove', e => {
    const old = touches.get(e.pointerId);
    if (!old) return;
    const now = local(e), dx = now.x - old.x, dy = now.y - old.y;
    if (touches.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      if (e.shiftKey) { cam.panX += dx; cam.panY += dy; }
      else {
        cam.yaw += dx * 0.008;
        cam.pitch = Math.min(Math.PI / 2, Math.max(0.05, cam.pitch + dy * 0.006));
      }
    } else if (touches.size === 2) {
      const other = [...touches].find(([id]) => id !== e.pointerId)[1];
      const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y);
      if (before > 0) zoom(after / before, (now.x + other.x) / 2, (now.y + other.y) / 2);
      cam.panX += dx / 2; cam.panY += dy / 2;
    }
    touches.set(e.pointerId, now);
    draw();
  });
  const end = e => {
    if (!touches.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && !touches.size && moved < 8) { const p = local(e); tap(p.x, p.y); }
  };
  overlay.addEventListener('pointerup', end);
  overlay.addEventListener('pointercancel', end);
  function zoom(f, x, y) {
    const next = Math.min(2000, Math.max(0.01, cam.scale * f)), k = next / cam.scale;
    cam.panX = (x - cam.w / 2) * (1 - k) + cam.panX * k;
    cam.panY = (y - cam.h / 2) * (1 - k) + cam.panY * k;
    cam.scale = next;
  }
  overlay.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoom(Math.exp(-e.deltaY * 0.0015), p.x, p.y); draw(); }, { passive: false });

  // ---- buttons ----
  $('exag').oninput = e => {
    cam.exag = Number(e.target.value); $('exagOut').textContent = e.target.value;
    if (site) { site.exag = cam.exag; Store.save(data); }
    draw();
  };
  $('top').onclick = () => { cam.yaw = 0; cam.pitch = Math.PI / 2; fit(); draw(); };
  $('reset').onclick = () => { cam.yaw = -0.6; cam.pitch = 0.65; fit(); draw(); };

  $('photo').onclick = () => {
    if (!site) return;
    site.photo = !site.photo; Store.save(data); drape();
  };
  $('flat').onclick = () => tilt(0, Math.PI / 2, () => { location.href = 'satellite.html'; });

  async function withLocation(button, fn) {
    if (!site) { location.href = 'location.html'; return; }
    button.disabled = true; info('Finding you…');
    try { await fn(await Geo.locate()); }
    catch (e) { info(); alert(e.message); }
    button.disabled = false;
  }
  const surfaceZ = xy => Surface.elevationAt(mesh.verts, mesh.tris, xy.x, xy.y);

  $('locate').onclick = () => withLocation($('locate'), fix => {
    const xy = Geo.toXY(site, fix.lat, fix.lon), z = surfaceZ(xy);
    if (z === null) { me = null; info('You are outside this surface. Load it on the Location page.'); }
    else { me = Object.assign(xy, { z }); info(`You: surface ${z.toFixed(1)} m · GPS ±${Math.round(fix.accuracy)} m`); }
    draw();
  });
  $('addHere').onclick = () => withLocation($('addHere'), async fix => {
    let z = surfaceZ(Geo.toXY(site, fix.lat, fix.lon));
    if (z === null) { try { [z] = await Geo.elevations([fix]); } catch (e) { z = 0; } }
    info(`GPS ±${Math.round(fix.accuracy)} m. Check the elevation before saving.`);
    openSheet(newPoint(fix.lat, fix.lon, z), true);
  });

  if (site) {
    $('siteName').textContent = site.name;
    cam.exag = site.exag || 2;
    $('exag').value = cam.exag; $('exagOut').textContent = cam.exag;
  }
  build();
  if (!render) $('info').textContent = '3D graphics (WebGL) is not available in this browser.';
  new ResizeObserver(resize).observe($('stage'));
  if (site && location.search === '?flip') {
    cam.yaw = 0; cam.pitch = Math.PI / 2;
    history.replaceState(null, '', 'index.html');
    setTimeout(() => tilt(-0.6, 0.65), 350);
  }
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
})();
