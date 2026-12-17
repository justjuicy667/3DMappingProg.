// Orbiting 3D view. One projection is used for the surface, contours, markers and taps,
// so points stay where they belong at every angle.
(function (root) {
  function project(cam, p) {
    const X = p.x - cam.cx, Y = p.y - cam.cy, Z = (p.z - cam.cz) * cam.exag;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const xr = X * cy - Y * sy, yr = X * sy + Y * cy;
    return {
      x: cam.w / 2 + cam.panX + xr * cam.scale,
      y: cam.h / 2 + cam.panY - (yr * sp + Z * cp) * cam.scale,
      depth: -yr * cp + Z * sp // larger is nearer to the viewer
    };
  }

  const STOPS = [[52, 110, 84], [130, 160, 92], [200, 180, 112], [168, 124, 86], [214, 204, 196]];
  function color(f) {
    const s = Math.min(0.9999, Math.max(0, f)) * (STOPS.length - 1), i = Math.floor(s), k = s - i;
    return STOPS[i].map((c, n) => (c + (STOPS[i + 1][n] - c) * k) / 255);
  }

  function createRenderer(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
    if (!gl) return null;
    const shader = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec3 c;attribute vec2 t;varying vec3 v;varying vec2 u;void main(){v=c;u=t;gl_Position=vec4(p,1.0);}'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec3 v;varying vec2 u;uniform sampler2D s;uniform bool tex;void main(){gl_FragColor=tex?vec4(texture2D(s,u).rgb*v,1.0):vec4(v,1.0);}'));
    gl.linkProgram(prog); gl.useProgram(prog);
    const aP = gl.getAttribLocation(prog, 'p'), aC = gl.getAttribLocation(prog, 'c'), aT = gl.getAttribLocation(prog, 't');
    const uTex = gl.getUniformLocation(prog, 'tex');
    let loadedPhoto = null;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aC); gl.enableVertexAttribArray(aT);
    gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(aC, 3, gl.FLOAT, false, 32, 12);
    gl.vertexAttribPointer(aT, 2, gl.FLOAT, false, 32, 24);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);

    return function draw(cam, mesh) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let maxD = 1;
      const proj = mesh.verts.map(v => { const s = project(cam, v); maxD = Math.max(maxD, Math.abs(s.depth)); return s; });
      const R = maxD * 1.2;
      const push = (arr, s, c, uv) => arr.push(s.x / cam.w * 2 - 1, 1 - s.y / cam.h * 2, -s.depth / R, c[0], c[1], c[2], uv ? uv[0] : 0, uv ? uv[1] : 0);
      const photo = mesh.photo; // {canvas, uv: one [u, v] per vertex}
      if (photo && photo.canvas !== loadedPhoto) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, photo.canvas);
        loadedPhoto = photo.canvas;
      }
      const faces = [];
      for (const t of mesh.tris) {
        const [a, b, c] = t.map(i => mesh.verts[i]);
        // hillshade, fixed to the ground (light from the north-west)
        const ux = b.x - a.x, uy = b.y - a.y, uz = (b.z - a.z) * cam.exag, vx = c.x - a.x, vy = c.y - a.y, vz = (c.z - a.z) * cam.exag;
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const len = Math.hypot(nx, ny, nz) || 1;
        const light = 0.55 + 0.5 * Math.max(0, (-nx * 0.5 + ny * 0.5 + nz * 0.707) / len);
        const shade = Math.min(1.15, 0.45 + 0.6 * light);
        for (const i of t) push(faces, proj[i], photo ? [shade, shade, shade]
          : color((mesh.verts[i].z - mesh.zMin) / (mesh.zMax - mesh.zMin || 1)).map(x => Math.min(1, x * light)), photo && photo.uv[i]);
      }
      const lines = [];
      for (const seg of mesh.lines) for (const p of seg) push(lines, project(cam, p), photo ? [0.95, 0.92, 0.7] : [0.12, 0.14, 0.12]);
      const run = (mode, arr, textured) => {
        if (!arr.length) return;
        gl.uniform1i(uTex, textured ? 1 : 0);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
        gl.drawArrays(mode, 0, arr.length / 8);
      };
      run(gl.TRIANGLES, faces, !!photo);
      run(gl.LINES, lines);
      return proj;
    };
  }

  const api = { project, color, createRenderer };
  if (typeof module !== 'undefined') module.exports = api; else root.View3D = api;
})(this);
