# SiteTopo

A small 3D topographic map for your phone. Plain HTML, CSS and JavaScript: no build step, no installs, no API key.

## Put it on GitHub

1. Create a new repository (for example `sitetopo`).
2. **Add file → Upload files**, select every file from this folder, then **Commit changes**. All files sit at the top level, so there are no folders to recreate.
3. **Settings → Pages → Deploy from a branch → `main` / `(root)` → Save.**
4. After a minute or two, open `https://YOUR-USERNAME.github.io/sitetopo/` and allow location.

Location only works over HTTPS (GitHub Pages is) or `localhost`, not by opening the file directly.

## Use

| Page | What it does |
|---|---|
| **3D Map** | Drag to spin, pinch to zoom, two fingers to move. Tap the surface to add a point, tap a point to edit it. |
| **Satellite** | Scroll and pinch the satellite map, then **Flip to 3D** to drape that photo over the terrain. **2D map** flips back. |
| **Points** | List, edit, delete, CSV import and export. |
| **Location** | Find yourself, load terrain, switch sites, back up and restore. |

CSV columns: `name,latitude,longitude,elevation_m` (WGS84 decimal degrees, metres).

## Satellite imagery

- **Free (default):** Sentinel-2 cloudless 2016 by EOX, 10 m per pixel, CC BY 4.0. Good for the surroundings, blurry at site scale.
- **Sharp:** Esri World Imagery through your own ArcGIS Location Platform API key. Tap **Imagery** on the Satellite page. The key is stored in your browser, never in these files. Check Esri's current free tier and terms.

A flipped view is replaced by the next one unless you save points on it. The satellite map needs a connection.

## Accuracy

- Terrain is Copernicus DEM GLO-90 (about 90 m resolution, includes trees and buildings). It shows the shape of the land, not grade.
- Phone GPS is usually only good to several metres.
- Surveyed elevations may use a different datum than the terrain. If your points make spikes or pits, turn **Terrain off** for that site.
- Do not use this for layout, grade control or excavation.

## Your data

Saved in the browser on your device only. Clearing browser data deletes it, so use **Back up all**. Terrain requests send coordinates to Open-Meteo, and the satellite map requests tiles for the area you view from EOX or Esri.

## Terrain data credit and terms

[Open-Meteo](https://open-meteo.com/en/docs/elevation-api) · Copernicus DEM, https://doi.org/10.5270/ESA-c5d3d65. The free endpoint is for non-commercial use; commercial use needs an Open-Meteo plan.

## Files

| File | Role |
|---|---|
| `index.html` + `map.js` | 3D Map page |
| `points.html` + `points.js` | Points page |
| `location.html` + `location.js` | Location page |
| `view3d.js` | 3D projection and WebGL drawing |
| `satellite.html` + `satellite.js` | Satellite page |
| `tiles.js` | Imagery sources and tile loading |
| `surface.js` | Triangulated surface and contours |
| `geo.js` | GPS, coordinates, elevation data |
| `store.js` | Saving, CSV |
| `styles.css` | Look |
| `test.js` | Checks: `node test.js` |
