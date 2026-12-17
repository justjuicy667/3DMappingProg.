// Run: node test.js
const assert = require('assert');
const Store = require('./store.js'), Geo = require('./geo.js'), Surface = require('./surface.js'), View3D = require('./view3d.js');

const grid = [];
for (let r = 0; r < 20; r++) for (let c = 0; c < 20; c++) grid.push({ x: c * 50, y: r * 50, z: c + 2 * r });
let tris = Surface.triangulate(grid);
const area = (v, t) => t.reduce((s, [a, b, c]) => s + Math.abs((v[b].x - v[a].x) * (v[c].y - v[a].y) - (v[b].y - v[a].y) * (v[c].x - v[a].x)) / 2, 0);
assert(Math.abs(area(grid, tris) - 950 * 950) < 1, 'surface has no holes or overlaps');
assert(Math.abs(Surface.elevationAt(grid, tris, 475, 475) - 28.5) < 1e-6, 'interpolation');

const verts = Surface.combine(grid, [{ x: 101, y: 101, z: 99 }], 50);
tris = Surface.triangulate(verts);
assert(Math.abs(Surface.elevationAt(verts, tris, 101, 101) - 99) < 1e-6, 'saved point is on the surface');
assert(Math.abs(area(verts, tris) - 950 * 950) < 1);

const o = { lat: 49.05, lon: -122.47 }, back = Geo.toXY(o, ...Object.values(Geo.toLL(o, 120, -80)));
assert(Math.abs(back.x - 120) < 1e-6 && Math.abs(back.y + 80) < 1e-6, 'coordinate round trip');

const cam = { cx: 0, cy: 0, cz: 0, exag: 2, yaw: 0, pitch: Math.PI / 2, scale: 1, panX: 0, panY: 0, w: 200, h: 200 };
let s = View3D.project(cam, { x: 10, y: 20, z: 5 });
assert(Math.abs(s.x - 110) < 1e-9 && Math.abs(s.y - 80) < 1e-9, 'top view: north up, east right');
s = View3D.project(Object.assign({}, cam, { pitch: 0 }), { x: 0, y: 0, z: 5 });
assert(Math.abs(s.y - 90) < 1e-9, 'side view: higher is up');

const csv = Store.toCSV([{ name: 'BM "1", north', lat: 49, lon: -122, z: 12.345 }]);
const { points, skipped } = Store.fromCSV(csv + 'bad,row,,\n');
assert(points.length === 1 && skipped === 1 && points[0].name === 'BM "1", north' && points[0].z === 12.345, 'CSV round trip');
const Tiles = require('./tiles.js');
const px = Tiles.toPx(49.05, -122.47, 17), ll = Tiles.fromPx(px.x, px.y, 17);
assert(Math.abs(ll.lat - 49.05) < 1e-9 && Math.abs(ll.lon + 122.47) < 1e-9, 'map projection round trip');
console.log('All tests passed');
