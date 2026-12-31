/**
 * Central configuration for the India-centred real-time 3D Earth wallpaper.
 */

// Exact geographic target centred directly facing the viewer.
export const TARGET_GEO = Object.freeze({
  latitude: 22.5,  // 22.5° North (central India, near Tropic of Cancer)
  longitude: 78.0, // 78.0° East (central India meridian)
});

// Earth geometry constants (unit radius sphere).
export const EARTH_CONFIG = Object.freeze({
  radius: 1.0,
  cloudRadius: 1.010,
  atmosphereInnerRadius: 1.003,
  atmosphereOuterRadius: 1.072,
  cameraFovDeg: 35,
  // Fraction of viewport height occupied by the solid Earth globe (55%–65% requested).
  screenHeightFraction: 0.60,
  // Subtle independent cloud drift (radians per second around Earth's axis).
  // West-to-east gentle motion completing ~1 full orbit every ~10 hours visually.
  baseCloudDriftRadPerSec: 0.00028,
  // Update astronomical solar vector every N ms (continuous & negligible CPU cost).
  solarUpdateIntervalMs: 1000,
});

// Rendering quality presets suitable for 1080p, 4K, and lower-powered hardware.
export const QUALITY_PRESETS = Object.freeze({
  low: {
    id: 'low',
    label: 'Power Saver (2K · 30 FPS)',
    segments: 64,
    maxPixelRatio: 1.25,
    targetFps: 30,
    antialias: true,
    anisotropy: 2,
    useNormalAndSpecular: false,
    starCount: 4500,
    textures: {
      day: './assets/low/earth_day_2k.jpg',
      night: './assets/low/earth_night_2k.jpg',
      clouds: './assets/low/earth_clouds_2k.jpg',
      normal: null,
      specular: null,
    },
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced (4K · 30 FPS)',
    segments: 96,
    maxPixelRatio: 1.5,
    targetFps: 30,
    antialias: true,
    anisotropy: 4,
    useNormalAndSpecular: true,
    starCount: 7500,
    textures: {
      day: './assets/earth_day_4k.jpg',
      night: './assets/earth_night_4k.jpg',
      clouds: './assets/earth_clouds_4k.jpg',
      normal: './assets/earth_normal_4k.jpg',
      specular: './assets/earth_specular_4k.jpg',
    },
  },
  high: {
    id: 'high',
    label: 'High (4K · 60 FPS)',
    segments: 128,
    maxPixelRatio: 2.0,
    targetFps: 60,
    antialias: true,
    anisotropy: 8,
    useNormalAndSpecular: true,
    starCount: 10000,
    textures: {
      day: './assets/earth_day_4k.jpg',
      night: './assets/earth_night_4k.jpg',
      clouds: './assets/earth_clouds_4k.jpg',
      normal: './assets/earth_normal_4k.jpg',
      specular: './assets/earth_specular_4k.jpg',
    },
  },
});

export const QUALITY_PRESET_ORDER = ['low', 'balanced', 'high'];

export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'high',
  showClock: true,
  showClouds: true,
  showStars: true,
  cityLightsIntensity: 1.0,
  atmosphereIntensity: 1.0,
  cloudDriftSpeed: 1.0,
});
