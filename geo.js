// Location, coordinate conversion and public elevation data.
(function (root) {
  const M_LAT = 111132, M_LON = 111320;
  const rad = d => d * Math.PI / 180;
  // Flat local metres (x east, y north) around an origin. Good for site-sized areas.
  const toXY = (o, lat, lon) => ({ x: (lon - o.lon) * M_LON * Math.cos(rad(o.lat)), y: (lat - o.lat) * M_LAT });
  const toLL = (o, x, y) => ({ lat: o.lat + y / M_LAT, lon: o.lon + x / (M_LON * Math.cos(rad(o.lat))) });

  function grid(center, size, n) {
    const out = [];
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        out.push(toLL(center, (c / (n - 1) - 0.5) * size, (r / (n - 1) - 0.5) * size));
    return out;
  }

  // Open-Meteo takes up to 100 coordinates per request.
  async function elevations(coords) {
    const out = [];
    for (let i = 0; i < coords.length; i += 100) {
      const part = coords.slice(i, i + 100);
      const url = 'https://api.open-meteo.com/v1/elevation?latitude=' + part.map(p => p.lat.toFixed(6)).join(',') +
        '&longitude=' + part.map(p => p.lon.toFixed(6)).join(',');
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status === 429 ? 'Elevation service limit reached. Try again later.' : 'Elevation service error ' + res.status);
      const data = await res.json();
      if (!Array.isArray(data.elevation) || data.elevation.length !== part.length) throw new Error('Unexpected elevation response.');
      out.push(...data.elevation);
    }
    return out;
  }

  function locate() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error('This browser has no location support.'));
      navigator.geolocation.getCurrentPosition(
        p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
        e => reject(new Error(e.code === 1 ? 'Location permission is off. Allow it for this site, then try again.' : 'Could not get a location fix. Try again outside.')),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 });
    });
  }

  const api = { toXY, toLL, grid, elevations, locate };
  if (typeof module !== 'undefined') module.exports = api; else root.Geo = api;
})(this);
