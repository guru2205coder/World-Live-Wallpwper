import {
  DEFAULT_SETTINGS,
  EARTH_CONFIG,
  QUALITY_PRESETS,
  QUALITY_PRESET_ORDER,
  TARGET_GEO,
} from './config.js';
import { getSolarElevationDeg, getSubsolarPoint, getSunDirection } from './astronomy.js';
import { IstClock } from './clock.js';
import { loadEarthTextureSet } from './textures.js';
import { EarthScene } from './scene.js';

const params = new URLSearchParams(window.location.search);

function resolveInitialQuality() {
  const queryQuality = params.get('quality');
  if (queryQuality && QUALITY_PRESETS[queryQuality]) {
    return queryQuality;
  }
  return DEFAULT_SETTINGS.quality;
}

function parsePreviewTime() {
  const raw = params.get('previewTime');
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const previewTime = parsePreviewTime();
const getCurrentTime = () => (previewTime ? new Date(previewTime.getTime()) : new Date());
const showVerificationOverlay = params.get('verify') === '1';

const state = {
  settings: {
    ...DEFAULT_SETTINGS,
    quality: resolveInitialQuality(),
  },
  earthScene: null,
  clock: null,
  rafId: null,
  lastFrameMs: 0,
  lastCloudMs: 0,
  lastSolarMs: 0,
  lastSubsolar: null,
  disposed: false,
  pausedByLively: false,
  switchingQuality: false,
  resizeObserver: null,
};

const canvasEl = document.getElementById('earth-canvas');
const noticeEl = document.getElementById('status-notice');

function showNotice(message) {
  if (!noticeEl) return;
  if (!message) {
    noticeEl.hidden = true;
    noticeEl.textContent = '';
    return;
  }
  noticeEl.textContent = message;
  noticeEl.hidden = false;
}

function updateSolarLighting(force = false) {
  if (!state.earthScene) return;
  const nowMs = performance.now();
  if (!force && nowMs - state.lastSolarMs < EARTH_CONFIG.solarUpdateIntervalMs) return;

  state.lastSolarMs = nowMs;
  const now = getCurrentTime();
  const { vector, subsolar } = getSunDirection(now);
  state.lastSubsolar = subsolar;
  state.earthScene.setSunDirection(vector);
}

function getTargetFrameIntervalMs() {
  const preset = QUALITY_PRESETS[state.settings.quality] || QUALITY_PRESETS.high;
  return 1000 / preset.targetFps;
}

function animate(nowMs) {
  if (state.disposed) return;
  state.rafId = window.requestAnimationFrame(animate);

  if (document.hidden || state.pausedByLively || state.switchingQuality || !state.earthScene) {
    state.lastCloudMs = nowMs;
    return;
  }

  const intervalMs = getTargetFrameIntervalMs();
  // Small 1.5 ms tolerance avoids jitter on 60 Hz / 120 Hz desktop displays.
  if (state.lastFrameMs > 0 && nowMs - state.lastFrameMs < intervalMs - 1.5) {
    return;
  }

  const cloudDeltaSec =
    state.lastCloudMs > 0 ? Math.min((nowMs - state.lastCloudMs) / 1000, 0.25) : 0;
  state.lastFrameMs = nowMs;
  state.lastCloudMs = nowMs;

  updateSolarLighting(false);
  state.earthScene.advanceClouds(cloudDeltaSec);
  state.earthScene.render();
}

async function buildOrRebuildScene(qualityId) {
  const preset = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.high;
  state.switchingQuality = true;

  try {
    // Query hardware anisotropy cap safely before loading textures.
    let maxAniso = 8;
    if (state.earthScene) {
      maxAniso = state.earthScene.getMaxAnisotropy();
    }

    const textures = await loadEarthTextureSet(preset, maxAniso);

    if (state.earthScene) {
      state.earthScene.dispose();
      state.earthScene = null;
    }

    const scene = new EarthScene({
      canvas: canvasEl,
      preset,
      textures,
      settings: state.settings,
      showVerificationOverlay,
    });

    state.earthScene = scene;
    state.lastFrameMs = 0;
    state.lastCloudMs = 0;
    handleResize();
    updateSolarLighting(true);
    scene.render();

    if (textures.usedFallbackDay) {
      const fileHint =
        window.location.protocol === 'file:'
          ? ' Opening via Lively Wallpaper or a local HTTP server allows high-resolution textures to load.'
          : '';
      showNotice(`Using fallback globe map because image assets could not be loaded.${fileHint}`);
    } else if (textures.warnings.length > 0) {
      showNotice(textures.warnings.join(' '));
    } else {
      showNotice('');
    }
  } catch (err) {
    console.error('[EarthWallpaper] Initialization error:', err);
    showNotice('WebGL could not initialize on this device. Please ensure hardware acceleration is enabled.');
  } finally {
    state.switchingQuality = false;
  }
}

function getViewportSize() {
  const width = canvasEl?.clientWidth || document.documentElement.clientWidth || window.innerWidth;
  const height = canvasEl?.clientHeight || document.documentElement.clientHeight || window.innerHeight;
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
}

function handleResize() {
  if (!state.earthScene) return;
  const { width, height } = getViewportSize();
  state.earthScene.resize(width, height);
  state.earthScene.render();
}

function handleContextLost(event) {
  event.preventDefault();
  if (state.rafId !== null) {
    window.cancelAnimationFrame(state.rafId);
    state.rafId = null;
  }
  showNotice('WebGL graphics context was interrupted. Waiting for recovery…');
}

function handleContextRestored() {
  showNotice('');
  buildOrRebuildScene(state.settings.quality).then(() => {
    if (!state.disposed && state.rafId === null) {
      state.rafId = window.requestAnimationFrame(animate);
    }
  });
}

function applyLivelySetting(name, val) {
  switch (name) {
    case 'qualityPreset': {
      const idx = typeof val === 'number' ? val : QUALITY_PRESET_ORDER.indexOf(val);
      const nextQuality = QUALITY_PRESET_ORDER[idx] || DEFAULT_SETTINGS.quality;
      if (nextQuality !== state.settings.quality) {
        state.settings.quality = nextQuality;
        buildOrRebuildScene(nextQuality);
      }
      break;
    }
    case 'showClock':
      state.settings.showClock = Boolean(val);
      state.clock?.setVisible(state.settings.showClock);
      break;
    case 'showClouds':
      state.settings.showClouds = Boolean(val);
      state.earthScene?.applySettings(state.settings);
      break;
    case 'showStars':
      state.settings.showStars = Boolean(val);
      state.earthScene?.applySettings(state.settings);
      break;
    case 'cityLightsIntensity':
      state.settings.cityLightsIntensity = Math.max(0.2, Math.min(2.0, Number(val) / 100));
      state.earthScene?.applySettings(state.settings);
      break;
    case 'atmosphereIntensity':
      state.settings.atmosphereIntensity = Math.max(0.2, Math.min(1.8, Number(val) / 100));
      state.earthScene?.applySettings(state.settings);
      break;
    case 'cloudDriftSpeed':
      state.settings.cloudDriftSpeed = Math.max(0, Math.min(4.0, Number(val) / 100));
      break;
    default:
      break;
  }
}

// Lively Wallpaper global property callback.
window.livelyPropertyListener = applyLivelySetting;

// Lively Wallpaper fullscreen/pause event callback (enabled via LivelyInfo.json Arguments).
window.livelyWallpaperPlaybackChanged = (data) => {
  state.pausedByLively = Boolean(data && data.isPaused);
  if (!state.pausedByLively) {
    state.lastCloudMs = performance.now();
    handleResize();
  }
};

// Minimal read-only diagnostics hook for automated verification & debugging.
window.__EARTH_WALLPAPER__ = {
  getState() {
    const now = getCurrentTime();
    const subsolar = state.lastSubsolar || getSubsolarPoint(now);
    const indiaSolarElevation = getSolarElevationDeg(
      TARGET_GEO.latitude,
      TARGET_GEO.longitude,
      subsolar
    );
    const indiaScreen = state.earthScene?.projectLatLonToScreen(
      TARGET_GEO.latitude,
      TARGET_GEO.longitude
    );
    return {
      utcIso: now.toISOString(),
      targetGeo: TARGET_GEO,
      quality: state.settings.quality,
      subsolar,
      indiaSolarElevationDeg: indiaSolarElevation,
      indiaScreen,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      cloudAngleRad: state.earthScene?.cloudAngleRad ?? 0,
      hasClouds: state.earthScene?.textures?.hasClouds ?? false,
      usedFallbackDay: state.earthScene?.textures?.usedFallbackDay ?? false,
    };
  },
  setPreviewTime(isoString) {
    if (!state.earthScene) return;
    const date = isoString ? new Date(isoString) : new Date();
    const { vector, subsolar } = getSunDirection(date);
    state.lastSubsolar = subsolar;
    state.earthScene.setSunDirection(vector);
    state.earthScene.render();
    return subsolar;
  },
  projectLatLon(lat, lon) {
    return state.earthScene?.projectLatLonToScreen(lat, lon) ?? null;
  },
  setSetting: applyLivelySetting,
};

async function init() {
  state.clock = new IstClock({
    overlayEl: document.getElementById('clock-overlay'),
    hmEl: document.getElementById('clock-hm'),
    secEl: document.getElementById('clock-sec'),
    dateEl: document.getElementById('clock-date'),
    getTime: getCurrentTime,
  });
  state.clock.setVisible(state.settings.showClock);
  state.clock.start();

  canvasEl.addEventListener('webglcontextlost', handleContextLost, false);
  canvasEl.addEventListener('webglcontextrestored', handleContextRestored, false);
  window.addEventListener('resize', handleResize, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    state.resizeObserver = new ResizeObserver(() => handleResize());
    state.resizeObserver.observe(document.documentElement);
  }

  await buildOrRebuildScene(state.settings.quality);

  if (!state.disposed) {
    state.rafId = window.requestAnimationFrame(animate);
  }
}

window.addEventListener('beforeunload', () => {
  state.disposed = true;
  if (state.rafId !== null) window.cancelAnimationFrame(state.rafId);
  window.removeEventListener('resize', handleResize);
  state.resizeObserver?.disconnect();
  state.resizeObserver = null;
  canvasEl.removeEventListener('webglcontextlost', handleContextLost);
  canvasEl.removeEventListener('webglcontextrestored', handleContextRestored);
  state.clock?.dispose();
  state.earthScene?.dispose();
});

init();
