# India-Centred Real-Time 3D Earth Live Desktop Wallpaper

A realistic, real-time 3D Earth desktop wallpaper built with **Three.js**, **WebGL**, **JavaScript ES modules**, **GLSL shaders**, **HTML5**, and **CSS3**, designed to run directly in **Lively Wallpaper** on Windows 10 and Windows 11.

No backend server or build step is required. Three.js (`0.188.0`) and high-resolution Earth textures are bundled locally for fast, offline desktop rendering.

---

## Features

- **Exact India-Centred Orientation (`22.5° N, 78.0° E`)**: The Earth remains stationary in Earth-fixed geographic coordinates (ECEF), and the perspective camera sits directly above central India with North pointing straight up (`up = +Y`). India stays fixed at the exact screen centre across 1080p, 4K, ultrawide (21:9 / 32:9), and portrait displays.
- **Astronomically Accurate Real-Time Sunlight**: Computes the real-time subsolar latitude (declination) and longitude from the current UTC date and time using the NOAA / Jean Meeus solar-position algorithm (including the Equation of Time, nutation/aberration correction, and seasonal axial tilt). Cross-checked to ~0.01° against an independent Right Ascension + GMST reference.
- **Custom GLSL Day/Night Shader**: Linear-space physically motivated lighting with a smooth solar terminator, subtle twilight scattering, terrain normal relief (Himalayas, Western Ghats, Tibetan Plateau), restrained ocean sun glint, and soft cloud shadows.
- **Nighttime City Lights**: Noise-floor-stripped Earth-at-night lights appear strictly on the dark hemisphere—showing Delhi/NCR, the Indo-Gangetic Plain, Mumbai, Pune, Ahmedabad, Hyderabad, Bengaluru, Chennai, Kolkata, and Sri Lanka—and fade smoothly out as daylight arrives.
- **Independent Clouds & Restrained Atmosphere**: A slowly drifting cloud sphere illuminated by the real Sun sits above the Earth (with subtle limb softening and partial translucency over night cities), surrounded by a subtle blue Rayleigh atmospheric halo.
- **Minimal Live IST Clock**: Top-right corner displays Indian Standard Time (`Asia/Kolkata`) with hours, minutes, seconds, weekday, and full date, updating every second aligned to the real-time second boundary.
- **Responsive & Low-Overhead**: Automatically adapts to 1920×1080, 3840×2160, ultrawide, and portrait resolutions (Earth occupies ~60% of screen height on landscape displays). Pauses rendering when hidden and caps device pixel ratio and FPS per quality preset.
- **Lively Wallpaper Customization**: Ships with `LivelyProperties.json` so users can adjust quality, clock visibility, clouds, stars, city light brightness, atmospheric glow, and cloud drift speed inside Lively's Customize panel without cluttering the desktop.

---

## Installing in Lively Wallpaper (Windows 10 / 11)

1. Open **Lively Wallpaper**.
2. Click the **`+` (Add Wallpaper)** button.
3. Under **Choose a File**, browse to this folder and select **`index.html`**.
   - Alternatively, drag and drop the project folder or `index.html` into Lively Wallpaper.
4. Confirm the title (e.g., *India — Real-Time 3D Earth*) and click **OK**.
5. Right-click the wallpaper in Lively's library and choose **Set as Wallpaper**.

> **Tip:** To adjust performance or visual settings without modifying any files, right-click the wallpaper in Lively's library and select **Customize**.

---

## Performance Configuration

Open Lively's **Customize** panel (backed by `LivelyProperties.json`) and select a **Rendering Quality** preset:

| Preset | Textures | Max Pixel Ratio | Target FPS | Sphere Segments | Normal & Specular Maps | Stars |
| --- | --- | --- | --- | --- | --- | --- |
| **Power Saver (2K · 30 FPS)** | 2048 × 1024 | 1.25× | 30 FPS | 64 | Off | 4,500 |
| **Balanced (4K · 30 FPS)** | 3840 × 1920 | 1.50× | 30 FPS | 96 | On | 7,500 |
| **High (4K · 60 FPS)** *(default)* | 3840 × 1920 | 2.00× | 60 FPS | 128 | On | 10,000 |

Additional customization controls in Lively:
- **Show IST Clock** (on/off)
- **Show Cloud Layer** (on/off)
- **Show Star Field** (on/off)
- **Night City Lights** (40%–180%)
- **Atmosphere Glow** (40%–160%)
- **Cloud Drift Speed** (0%–300%)

You can also pass `?quality=low`, `?quality=balanced`, or `?quality=high` as a URL query parameter when previewing in a browser.

---

## Project Structure

```text
├── index.html                    # Main wallpaper entry point
├── LivelyProperties.json         # Lively Wallpaper Customize panel definitions
├── css/
│   └── styles.css                # Deep-space canvas & scalable IST clock styling
├── js/
│   ├── config.js                 # Target geo coordinates, camera framing, quality presets
│   ├── geo.js                    # Exact lat/lon ↔ 3D ECEF coordinate transforms & camera distance math
│   ├── astronomy.js              # NOAA / Meeus real-time subsolar latitude/longitude calculation
│   ├── clock.js                  # Asia/Kolkata live clock synchronized to second boundaries
│   ├── textures.js               # Local texture loader with 4K→2K and procedural canvas fallbacks
│   ├── scene.js                  # Three.js Earth scene, clouds, atmosphere, starfield, disposal
│   ├── main.js                   # Render loop, FPS throttling, resize, context recovery, Lively listener
│   └── shaders/
│       ├── earthShaders.js       # Day/night blend, twilight, ocean glint, normal relief, city lights
│       ├── cloudShaders.js       # Solar-lit drifting clouds with night dimming & limb fade
│       └── atmosphereShaders.js  # FrontSide inner sheen & BackSide thin outer halo
├── vendor/
│   ├── three.module.js           # Vendored Three.js 0.188.0 ES module
│   ├── three.core.js             # Vendored Three.js 0.188.0 core module
│   └── THREE-LICENSE             # Three.js MIT License
└── assets/
    ├── earth_day_4k.jpg          # 3840 × 1920 daytime surface texture
    ├── earth_night_4k.jpg        # 3840 × 1920 nighttime city-lights texture
    ├── earth_clouds_4k.jpg       # 3840 × 1920 cloud coverage texture
    ├── earth_normal_4k.jpg       # 3840 × 1920 tangent-space relief map
    ├── earth_specular_4k.jpg     # 3840 × 1920 ocean specular mask
    └── low/
        ├── earth_day_2k.jpg      # 2048 × 1024 Power Saver daytime map
        ├── earth_night_2k.jpg    # 2048 × 1024 Power Saver night-lights map
        └── earth_clouds_2k.jpg   # 2048 × 1024 Power Saver clouds map
```

---

## Local Browser Preview & Verification

Opening `index.html` directly over `file://` may trigger browser CORS restrictions on WebGL local image textures (the app falls back gracefully to a procedural globe with a notice). Inside **Lively Wallpaper**, local HTML wallpapers run with local asset access so textures load natively.

To preview in Chrome/Edge outside Lively, serve the folder over HTTP (for example with Node):

```powershell
npx serve .
```

Optional verification query parameters (for inspection/testing only; default always uses live UTC/IST):
- `?verify=1` — displays the `78.0° E` meridian, `22.5° N` parallel, and Indian city reference pins.
- `?previewTime=2026-12-30T12:15:00Z` — previews a specific UTC moment (e.g., sunrise/sunset terminator).
- `?quality=low|balanced|high` — overrides the initial rendering preset.

---

## Credits & Attribution

- **Three.js (`0.188.0`)** — MIT License (see [`vendor/THREE-LICENSE`](./vendor/THREE-LICENSE)).
- **Earth Texture Maps** — [Solar System Scope](https://www.solarsystemscope.com/textures/), based on NASA Blue Marble, Black Marble, and elevation imagery data, licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**, retrieved via Wikimedia Commons.
  - Day map: `Solarsystemscope_texture_8k_earth_daymap.jpg` (3840 px & 2048 px)
  - Night lights: `Solarsystemscope_texture_8k_earth_nightmap.jpg` (3840 px & 2048 px)
  - Clouds: `Solarsystemscope_texture_8k_earth_clouds.jpg` (3840 px & 2048 px)
  - Normal map: `Solarsystemscope_texture_8k_earth_normal_map.tif` (3840 px JPEG)
  - Specular mask: `Solarsystemscope_texture_8k_earth_specular_map.tif` (3840 px JPEG)

To obtain or refresh higher-resolution raw sources directly, visit [NASA Visible Earth](https://visibleearth.nasa.gov/), [NASA Earth Observatory Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/), or [Solar System Scope Textures](https://www.solarsystemscope.com/textures/).

---

## Troubleshooting

- **Procedural fallback globe or notice banner**: Occurs only if textures are missing or blocked by browser `file://` CORS rules. Load `index.html` through Lively Wallpaper or a local HTTP server.
- **High GPU/CPU usage on laptop**: Right-click the wallpaper in Lively → **Customize** → switch **Rendering Quality** to **Power Saver (2K · 30 FPS)**.
- **Black screen**: Confirm hardware acceleration / WebGL is enabled in Lively's WebView2/CEF settings and that your GPU drivers are up to date.
