/* global Store */
(function () {
  const $ = id => document.getElementById(id);
  const data = Store.load();
  const site = Store.active(data);
  let editing = null;

  if (!site) { $('noSite').hidden = false; $('body').hidden = true; return; }
  $('siteName').textContent = site.name;

  function list() {
    $('list').replaceChildren(...site.points.map(p => {
      const li = document.createElement('li'), b = document.createElement('button');
      const name = document.createElement('span'), z = document.createElement('strong');
      name.textContent = p.name; z.textContent = p.z.toFixed(2) + ' m';
      b.append(name, z); b.onclick = () => open(p, false);
      li.append(b);
      return li;
    }));
    if (!site.points.length) $('msg').textContent = 'No saved points yet.';
  }

  function open(p, isNew) {
    editing = { p, isNew };
    $('sheetTitle').textContent = isNew ? 'New point' : 'Edit point';
    $('pName').value = p.name; $('pLat').value = p.lat; $('pLon').value = p.lon; $('pZ').value = p.z;
    $('pDelete').hidden = isNew;
    $('sheet').returnValue = '';
    $('sheet').showModal();
  }
  const commit = () => { $('msg').textContent = ''; Store.save(data); list(); };

  $('sheet').addEventListener('close', () => {
    if ($('sheet').returnValue !== 'save') return;
    const n = id => ($(id).value === '' ? NaN : Number($(id).value));
    const next = { id: editing.p.id, name: $('pName').value.trim() || 'Point', lat: n('pLat'), lon: n('pLon'), z: n('pZ') };
    if (!Store.validPoint(next)) return alert('Check the numbers and try again.');
    if (editing.isNew) site.points.push(next); else Object.assign(editing.p, next);
    commit();
  });
  $('pCancel').onclick = () => $('sheet').close();
  $('pDelete').onclick = () => {
    if (!confirm('Delete this point?')) return;
    site.points = site.points.filter(p => p !== editing.p);
    $('sheet').close(); commit();
  };
  $('add').onclick = () => open({ id: Store.uid(), name: 'P' + (site.points.length + 1), lat: Number(site.lat.toFixed(6)), lon: Number(site.lon.toFixed(6)), z: 0 }, true);
  $('export').onclick = () => Store.download((site.name.replace(/[^\w -]/g, '') || 'site') + ' points.csv', Store.toCSV(site.points), 'text/csv');
  $('import').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    const { points, skipped } = Store.fromCSV(await file.text());
    site.points.push(...points);
    commit();
    $('msg').textContent = `Imported ${points.length} points` + (skipped ? `, skipped ${skipped} bad rows.` : '.');
    e.target.value = '';
  };
  list();
})();
