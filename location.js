/* global Store, Geo */
(function () {
  const $ = id => document.getElementById(id);
  const GRID = 20; // 400 terrain samples
  let data = Store.load(), fix = null;
  const say = t => { $('msg').textContent = t; };

  $('find').onclick = async () => {
    $('find').disabled = true; $('here').textContent = 'Finding you…';
    try {
      fix = await Geo.locate();
      const text = `${fix.lat.toFixed(6)}, ${fix.lon.toFixed(6)} (±${Math.round(fix.accuracy)} m)`;
      $('here').textContent = text;
      $('load').hidden = false;
      if (!$('name').value) $('name').value = 'Site ' + (data.sites.length + 1);
      try {
        const [z] = await Geo.elevations([fix]);
        $('here').textContent = `${text}\nGround about ${z.toFixed(0)} m`;
        $('here').style.whiteSpace = 'pre-line';
      } catch (e) { say(e.message); }
    } catch (e) { $('here').textContent = e.message; }
    $('find').disabled = false;
  };

  function newSite(terrain) {
    const site = {
      id: Store.uid(), name: $('name').value.trim() || 'Site', lat: fix.lat, lon: fix.lon,
      size: Number($('size').value), terrain, points: [], showTerrain: true
    };
    data = Store.load();
    data.sites.push(site); data.activeId = site.id;
    return Store.save(data);
  }

  $('terrain').onclick = async () => {
    $('terrain').disabled = true; say('Loading terrain…');
    try {
      const coords = Geo.grid(fix, Number($('size').value), GRID);
      const z = await Geo.elevations(coords);
      const terrain = coords.map((c, i) => ({ lat: c.lat, lon: c.lon, z: z[i] })).filter(Store.validPoint);
      if (newSite(terrain)) location.href = 'index.html';
    } catch (e) { say(navigator.onLine === false ? 'You are offline. Terrain needs a connection.' : e.message); }
    $('terrain').disabled = false;
  };
  $('blank').onclick = () => { if (newSite([])) { location.href = 'points.html'; } };

  function list() {
    const current = Store.active(data);
    $('sites').replaceChildren(...data.sites.map(s => {
      const li = document.createElement('li');
      const button = (label, fn, cls) => {
        const b = document.createElement('button');
        b.textContent = label; b.onclick = fn; if (cls) b.className = cls;
        return b;
      };
      li.append(button(`${s === current ? '● ' : ''}${s.name} · ${s.points.length} pts`, () => {
        data.activeId = s.id; if (Store.save(data)) location.href = 'index.html';
      }));
      if (s.terrain.length) li.append(button(s.showTerrain === false ? 'Terrain off' : 'Terrain on', () => {
        s.showTerrain = s.showTerrain === false; Store.save(data); list();
      }));
      li.append(button('✕', () => {
        if (!confirm(`Delete "${s.name}" and its ${s.points.length} saved points?`)) return;
        data.sites = data.sites.filter(x => x !== s); Store.save(data); list();
      }, 'danger'));
      return li;
    }));
  }

  $('backup').onclick = () => Store.download('sitetopo backup.json', JSON.stringify(data), 'application/json');
  $('restore').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const incoming = JSON.parse(await file.text()).sites.filter(Store.validSite);
      if (!incoming.length) throw new Error('empty');
      for (const s of incoming) {
        const i = data.sites.findIndex(x => x.id === s.id);
        if (i < 0) data.sites.push(s);
        else if (confirm(`Replace "${data.sites[i].name}" with the backup copy?`)) data.sites[i] = s;
      }
      Store.save(data); list(); say('Backup restored.');
    } catch (err) { say('That file is not a SiteTopo backup.'); }
    e.target.value = '';
  };
  list();
})();
