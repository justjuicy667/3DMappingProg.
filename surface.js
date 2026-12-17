// Triangulated surface (TIN): saved points are real vertices, so they sit exactly on it.
(function (root) {
  // Bowyer-Watson Delaunay triangulation of [{x,y}], returns [[i,j,k]].
  function triangulate(pts) {
    if (pts.length < 3) return [];
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const span = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1;
    // Normalise, with a tiny fixed jitter so grid squares have no ties.
    const v = pts.map((p, i) => [(p.x - minX) / span + Math.sin(i * 12.9898) * 1e-7, (p.y - minY) / span + Math.sin(i * 78.233) * 1e-7]);
    const n = v.length;
    v.push([-1000, -1000], [1000, -1000], [0, 1000]);
    const make = (a, b, c) => {
      const [ax, ay] = v[a], bx = v[b][0] - ax, by = v[b][1] - ay, cx = v[c][0] - ax, cy = v[c][1] - ay;
      const d = 2 * (bx * cy - by * cx);
      if (!d) return null;
      const ux = (cy * (bx * bx + by * by) - by * (cx * cx + cy * cy)) / d;
      const uy = (bx * (cx * cx + cy * cy) - cx * (bx * bx + by * by)) / d;
      return { t: [a, b, c], x: ax + ux, y: ay + uy, r: ux * ux + uy * uy };
    };
    let tris = [make(n, n + 1, n + 2)];
    for (let i = 0; i < n; i++) {
      const [px, py] = v[i], keep = [], edges = new Map();
      for (const tri of tris) {
        if ((px - tri.x) ** 2 + (py - tri.y) ** 2 < tri.r) {
          const [a, b, c] = tri.t;
          for (const [p, q] of [[a, b], [b, c], [c, a]]) {
            const key = p < q ? p + ':' + q : q + ':' + p;
            if (edges.has(key)) edges.delete(key); else edges.set(key, [p, q]);
          }
        } else keep.push(tri);
      }
      for (const [p, q] of edges.values()) { const t = make(p, q, i); if (t) keep.push(t); }
      tris = keep;
    }
    return tris.map(t => t.t).filter(([a, b, c]) => {
      if (a >= n || b >= n || c >= n) return false;
      // drop zero-width slivers along straight edges
      return Math.abs((v[b][0] - v[a][0]) * (v[c][1] - v[a][1]) - (v[b][1] - v[a][1]) * (v[c][0] - v[a][0])) > 1e-5;
    });
  }

  // Saved points replace any terrain point close to them.
  function combine(terrain, points, spacing) {
    const near = spacing * 0.35;
    const base = terrain.filter(t => !points.some(p => Math.hypot(p.x - t.x, p.y - t.y) < near));
    const unique = points.filter((p, i) => !points.slice(0, i).some(q => Math.hypot(p.x - q.x, p.y - q.y) < 0.05));
    return base.concat(unique);
  }

  function bary(px, py, a, b, c) {
    const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
    if (Math.abs(d) < 1e-12) return null;
    const u = ((b.y - c.y) * (px - c.x) + (c.x - b.x) * (py - c.y)) / d;
    const v = ((c.y - a.y) * (px - c.x) + (a.x - c.x) * (py - c.y)) / d;
    const w = 1 - u - v;
    return u >= -1e-9 && v >= -1e-9 && w >= -1e-9 ? [u, v, w] : null;
  }

  function elevationAt(verts, tris, x, y) {
    for (const [i, j, k] of tris) {
      const w = bary(x, y, verts[i], verts[j], verts[k]);
      if (w) return w[0] * verts[i].z + w[1] * verts[j].z + w[2] * verts[k].z;
    }
    return null;
  }

  function contourStep(range) {
    return [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => range / s <= 14) || 1000;
  }

  // Line segments [[{x,y,z},{x,y,z}]] at every multiple of step.
  function contours(verts, tris, step) {
    const out = [];
    for (const t of tris) {
      const p = t.map(i => verts[i]);
      const lo = Math.min(p[0].z, p[1].z, p[2].z), hi = Math.max(p[0].z, p[1].z, p[2].z);
      for (let k = Math.ceil(lo / step); k * step <= hi; k++) {
        const z = k * step, hit = [];
        for (let e = 0; e < 3; e++) {
          const a = p[e], b = p[(e + 1) % 3];
          if ((a.z < z) !== (b.z < z)) {
            const f = (z - a.z) / (b.z - a.z);
            hit.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z });
          }
        }
        if (hit.length === 2) out.push(hit);
      }
    }
    return out;
  }

  const api = { triangulate, combine, bary, elevationAt, contourStep, contours };
  if (typeof module !== 'undefined') module.exports = api; else root.Surface = api;
})(this);
