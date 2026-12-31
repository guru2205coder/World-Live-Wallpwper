import * as THREE from '../vendor/three.module.js';

/**
 * Generates lightweight procedural fallback textures so the globe remains
 * gracefully visible even if local image assets are missing or blocked.
 */
function createSolidTexture(r, g, b, a = 255) {
  const data = new Uint8Array([r, g, b, a]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFallbackDayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Deep ocean gradient with polar ice hints and subtle lat/lon graticule.
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#d8e4f0');
  grad.addColorStop(0.08, '#1a3f72');
  grad.addColorStop(0.5, '#0f2d5c');
  grad.addColorStop(0.92, '#1a3f72');
  grad.addColorStop(1.0, '#dce6f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.strokeStyle = 'rgba(130, 180, 235, 0.22)';
  ctx.lineWidth = 1;
  for (let lon = -150; lon <= 180; lon += 30) {
    const x = ((lon + 180) / 360) * 1024;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const y = ((90 - lat) / 180) * 512;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Rough reference marker around India (22.5°N, 78°E) if assets are absent.
  const ix = ((78 + 180) / 360) * 1024;
  const iy = ((90 - 22.5) / 180) * 512;
  ctx.fillStyle = 'rgba(92, 134, 88, 0.85)';
  ctx.beginPath();
  ctx.moveTo(ix - 24, iy - 22);
  ctx.lineTo(ix + 28, iy - 16);
  ctx.lineTo(ix + 4, iy + 36);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function configureTexture(texture, anisotropy, wrapS = THREE.RepeatWrapping) {
  // Custom GLSL shaders perform explicit sRGB <-> linear conversion,
  // so keep raw texture values untransformed to prevent double gamma.
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = wrapS;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = anisotropy;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function loadSingleTexture(loader, url, anisotropy) {
  return new Promise((resolve, reject) => {
    if (!url) {
      resolve(null);
      return;
    }
    loader.load(
      url,
      (texture) => resolve(configureTexture(texture, anisotropy)),
      undefined,
      (err) => reject(err || new Error(`Failed to load ${url}`))
    );
  });
}

async function loadWithFallback(loader, primaryUrl, fallbackUrl, anisotropy, warnings, label) {
  if (!primaryUrl) return null;
  try {
    return await loadSingleTexture(loader, primaryUrl, anisotropy);
  } catch {
    if (fallbackUrl && fallbackUrl !== primaryUrl) {
      try {
        warnings.push(`${label} 4K unavailable; using 2K fallback.`);
        return await loadSingleTexture(loader, fallbackUrl, anisotropy);
      } catch {
        // Fall through to missing warning below.
      }
    }
    warnings.push(`${label} texture could not be loaded.`);
    return null;
  }
}

/**
 * Loads the Earth texture bundle for the requested quality preset.
 * Always resolves cleanly with valid textures and a list of any warnings.
 */
export async function loadEarthTextureSet(preset, maxAnisotropy = 8) {
  const loader = new THREE.TextureLoader();
  const anisotropy = Math.min(preset.anisotropy, maxAnisotropy);
  const warnings = [];
  const urls = preset.textures;

  const [dayRaw, nightRaw, cloudsRaw, normalRaw, specularRaw] = await Promise.all([
    loadWithFallback(loader, urls.day, './assets/low/earth_day_2k.jpg', anisotropy, warnings, 'Day map'),
    loadWithFallback(loader, urls.night, './assets/low/earth_night_2k.jpg', anisotropy, warnings, 'Night lights'),
    loadWithFallback(loader, urls.clouds, './assets/low/earth_clouds_2k.jpg', anisotropy, warnings, 'Clouds'),
    preset.useNormalAndSpecular
      ? loadWithFallback(loader, urls.normal, null, anisotropy, warnings, 'Normal map')
      : Promise.resolve(null),
    preset.useNormalAndSpecular
      ? loadWithFallback(loader, urls.specular, null, anisotropy, warnings, 'Specular map')
      : Promise.resolve(null),
  ]);

  const usedFallbackDay = !dayRaw;
  const day = dayRaw || createFallbackDayTexture();
  const night = nightRaw || createSolidTexture(0, 0, 0, 255);
  const clouds = cloudsRaw;
  const normal = normalRaw;
  const specular = specularRaw;

  return {
    day,
    night,
    clouds,
    normal,
    specular,
    hasClouds: Boolean(clouds),
    hasNormalMap: Boolean(normal),
    hasSpecularMap: Boolean(specular),
    usedFallbackDay,
    warnings,
    dispose() {
      const seen = new Set();
      for (const tex of [day, night, clouds, normal, specular]) {
        if (tex && !seen.has(tex)) {
          seen.add(tex);
          tex.dispose();
        }
      }
    },
  };
}
