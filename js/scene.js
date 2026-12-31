import * as THREE from '../vendor/three.module.js';
import { EARTH_CONFIG, TARGET_GEO } from './config.js';
import {
  INDIA_REFERENCE_POINTS,
  computeGlobeCameraDistance,
  latLonToVector3,
} from './geo.js';
import { earthFragmentShader, earthVertexShader } from './shaders/earthShaders.js';
import { cloudFragmentShader, cloudVertexShader } from './shaders/cloudShaders.js';
import {
  atmosphereInnerFragmentShader,
  atmosphereInnerVertexShader,
  atmosphereOuterFragmentShader,
  atmosphereOuterVertexShader,
} from './shaders/atmosphereShaders.js';

/**
 * Creates a subtle, realistic deep-space starfield with natural temperature tinting.
 * Deterministic PRNG ensures consistent star positions across reloads/resizes.
 */
function createStarField(starCount, radius = 85) {
  let seed = 20260728;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const sizes = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    // Uniform distribution on a sphere.
    const u = rand() * 2 - 1;
    const phi = rand() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const r = radius + rand() * 18;

    positions[i * 3] = r * s * Math.cos(phi);
    positions[i * 3 + 1] = r * u;
    positions[i * 3 + 2] = r * s * Math.sin(phi);

    // Most stars faint & pinpoint; a realistic minority crisp and slightly brighter.
    const brightness = 0.28 + Math.pow(rand(), 2.8) * 0.72;
    const temp = rand();
    let cr = 1.0;
    let cg = 1.0;
    let cb = 1.0;
    if (temp < 0.24) {
      // Cool blue-white star
      cr = 0.78;
      cg = 0.87;
      cb = 1.0;
    } else if (temp > 0.82) {
      // Warm amber-white star
      cr = 1.0;
      cg = 0.88;
      cb = 0.72;
    }

    colors[i * 3] = cr * brightness;
    colors[i * 3 + 1] = cg * brightness;
    colors[i * 3 + 2] = cb * brightness;
    sizes[i] = 1.05 + Math.pow(rand(), 4.2) * 2.15;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

  const material = new THREE.ShaderMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uPixelRatio: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      uniform float uPixelRatio;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        float dist = length(gl_PointCoord - vec2(0.5));
        float alpha = smoothstep(0.5, 0.04, dist);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(vColor, alpha);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'StarField';
  points.frustumCulled = false;
  return points;
}

/**
 * Optional geographic verification overlay (enabled strictly via `?verify=1`
 * during Stage 2 alignment testing, never shown in normal wallpaper mode).
 */
function createVerificationOverlay(radius) {
  const group = new THREE.Group();
  group.name = 'VerificationOverlay';

  // Equator & target meridian (78°E) + 22.5°N parallel.
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x38e8ff,
    transparent: true,
    opacity: 0.55,
  });

  const meridianPts = [];
  for (let lat = -90; lat <= 90; lat += 2) {
    meridianPts.push(latLonToVector3(lat, TARGET_GEO.longitude, radius * 1.006));
  }
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(meridianPts), lineMat));

  const parallelPts = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    parallelPts.push(latLonToVector3(TARGET_GEO.latitude, lon, radius * 1.006));
  }
  group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(parallelPts), lineMat));

  const dotGeo = new THREE.SphereGeometry(0.011, 12, 12);
  const centerMat = new THREE.MeshBasicMaterial({ color: 0xff3355 });
  const cityMat = new THREE.MeshBasicMaterial({ color: 0xffdd33 });

  for (const pt of INDIA_REFERENCE_POINTS) {
    const isCentre = pt.name === 'Centre';
    const dot = new THREE.Mesh(dotGeo, isCentre ? centerMat : cityMat);
    dot.position.copy(latLonToVector3(pt.lat, pt.lon, radius * 1.012));
    dot.scale.setScalar(isCentre ? 1.45 : 0.9);
    group.add(dot);
  }

  return group;
}

export class EarthScene {
  constructor({ canvas, preset, textures, settings, showVerificationOverlay = false }) {
    this.canvas = canvas;
    this.preset = preset;
    this.textures = textures;
    this.settings = { ...settings };

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: preset.antialias,
      powerPreference: preset.id === 'low' ? 'low-power' : 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setClearColor(0x000000, 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);

    const aspect = Math.max(window.innerWidth, 1) / Math.max(window.innerHeight, 1);
    this.camera = new THREE.PerspectiveCamera(EARTH_CONFIG.cameraFovDeg, aspect, 0.1, 200);

    // Earth remains strictly stationary in Earth-fixed (ECEF) coordinates.
    // The camera sits directly above (22.5°N, 78.0°E) facing the origin with North (+Y) up.
    this.cameraDirection = latLonToVector3(TARGET_GEO.latitude, TARGET_GEO.longitude, 1).normalize();
    this.camera.up.set(0, 1, 0);

    this.sunDirection = new THREE.Vector3(1, 0, 0);
    this.cloudAngleRad = 0;

    // Container for the stationary Earth + independent cloud & atmosphere layers.
    this.earthGroup = new THREE.Group();
    this.earthGroup.name = 'EarthSystem';
    this.scene.add(this.earthGroup);

    this._buildEarth();
    this._buildClouds();
    this._buildAtmosphere();
    this.starField = createStarField(preset.starCount);
    this.starField.visible = this.settings.showStars;
    this.scene.add(this.starField);

    if (showVerificationOverlay) {
      this.verificationOverlay = createVerificationOverlay(EARTH_CONFIG.radius);
      this.earthGroup.add(this.verificationOverlay);
    }

    this.resize(window.innerWidth, window.innerHeight);
    this.applySettings(this.settings);
  }

  _buildEarth() {
    const geo = new THREE.SphereGeometry(
      EARTH_CONFIG.radius,
      this.preset.segments,
      this.preset.segments
    );

    this.earthMaterial = new THREE.ShaderMaterial({
      vertexShader: earthVertexShader,
      fragmentShader: earthFragmentShader,
      uniforms: {
        uDayMap: { value: this.textures.day },
        uNightMap: { value: this.textures.night },
        uCloudMap: { value: this.textures.clouds || this.textures.night },
        uNormalMap: { value: this.textures.normal || this.textures.day },
        uSpecularMap: { value: this.textures.specular || this.textures.day },
        uHasNormalMap: { value: this.textures.hasNormalMap ? 1.0 : 0.0 },
        uHasSpecularMap: { value: this.textures.hasSpecularMap ? 1.0 : 0.0 },
        uHasClouds: { value: this.textures.hasClouds && this.settings.showClouds ? 1.0 : 0.0 },
        uCloudOffset: { value: 0.0 },
        uSunDirection: { value: this.sunDirection.clone() },
        uCityLightsIntensity: { value: this.settings.cityLightsIntensity },
        uAtmosphereIntensity: { value: this.settings.atmosphereIntensity },
      },
    });

    this.earthMesh = new THREE.Mesh(geo, this.earthMaterial);
    this.earthMesh.name = 'EarthSurface';
    this.earthGroup.add(this.earthMesh);
  }

  _buildClouds() {
    const geo = new THREE.SphereGeometry(
      EARTH_CONFIG.cloudRadius,
      Math.max(48, Math.floor(this.preset.segments * 0.8)),
      Math.max(48, Math.floor(this.preset.segments * 0.8))
    );

    this.cloudMaterial = new THREE.ShaderMaterial({
      vertexShader: cloudVertexShader,
      fragmentShader: cloudFragmentShader,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uCloudMap: { value: this.textures.clouds || this.textures.night },
        uSunDirection: { value: this.sunDirection.clone() },
      },
    });

    this.cloudMesh = new THREE.Mesh(geo, this.cloudMaterial);
    this.cloudMesh.name = 'CloudLayer';
    this.cloudMesh.visible = this.textures.hasClouds && this.settings.showClouds;
    this.earthGroup.add(this.cloudMesh);
  }

  _buildAtmosphere() {
    const segs = Math.max(48, Math.floor(this.preset.segments * 0.8));

    const innerGeo = new THREE.SphereGeometry(EARTH_CONFIG.atmosphereInnerRadius, segs, segs);
    this.atmosphereInnerMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereInnerVertexShader,
      fragmentShader: atmosphereInnerFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uSunDirection: { value: this.sunDirection.clone() },
        uIntensity: { value: this.settings.atmosphereIntensity },
      },
    });
    this.atmosphereInner = new THREE.Mesh(innerGeo, this.atmosphereInnerMat);
    this.atmosphereInner.name = 'AtmosphereInner';
    this.earthGroup.add(this.atmosphereInner);

    const outerGeo = new THREE.SphereGeometry(EARTH_CONFIG.atmosphereOuterRadius, segs, segs);
    const limbFacing = Math.sqrt(
      Math.max(0.01, 1 - (EARTH_CONFIG.radius / EARTH_CONFIG.atmosphereOuterRadius) ** 2)
    );
    this.atmosphereOuterMat = new THREE.ShaderMaterial({
      vertexShader: atmosphereOuterVertexShader,
      fragmentShader: atmosphereOuterFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uSunDirection: { value: this.sunDirection.clone() },
        uIntensity: { value: this.settings.atmosphereIntensity },
        uLimbFacing: { value: limbFacing },
      },
    });
    this.atmosphereOuter = new THREE.Mesh(outerGeo, this.atmosphereOuterMat);
    this.atmosphereOuter.name = 'AtmosphereOuter';
    this.earthGroup.add(this.atmosphereOuter);
  }

  setSunDirection(directionVec) {
    this.sunDirection.copy(directionVec).normalize();
    this.earthMaterial.uniforms.uSunDirection.value.copy(this.sunDirection);
    this.cloudMaterial.uniforms.uSunDirection.value.copy(this.sunDirection);
    this.atmosphereInnerMat.uniforms.uSunDirection.value.copy(this.sunDirection);
    this.atmosphereOuterMat.uniforms.uSunDirection.value.copy(this.sunDirection);
  }

  advanceClouds(deltaSec) {
    if (!this.textures.hasClouds || !this.settings.showClouds) return;
    if (this.settings.cloudDriftSpeed <= 0) return;

    this.cloudAngleRad =
      (this.cloudAngleRad +
        deltaSec * EARTH_CONFIG.baseCloudDriftRadPerSec * this.settings.cloudDriftSpeed) %
      (Math.PI * 2);

    this.cloudMesh.rotation.y = this.cloudAngleRad;
    this.earthMaterial.uniforms.uCloudOffset.value = this.cloudAngleRad / (Math.PI * 2);
  }

  applySettings(nextSettings) {
    this.settings = { ...nextSettings };

    const cloudsVisible = this.textures.hasClouds && this.settings.showClouds;
    this.cloudMesh.visible = cloudsVisible;
    this.earthMaterial.uniforms.uHasClouds.value = cloudsVisible ? 1.0 : 0.0;

    this.starField.visible = this.settings.showStars;
    this.earthMaterial.uniforms.uCityLightsIntensity.value = this.settings.cityLightsIntensity;
    this.earthMaterial.uniforms.uAtmosphereIntensity.value = this.settings.atmosphereIntensity;
    this.atmosphereInnerMat.uniforms.uIntensity.value = this.settings.atmosphereIntensity;
    this.atmosphereOuterMat.uniforms.uIntensity.value = this.settings.atmosphereIntensity;
  }

  resize(width, height) {
    const safeWidth = Math.max(1, width);
    const safeHeight = Math.max(1, height);
    const aspect = safeWidth / safeHeight;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio);
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(safeWidth, safeHeight, false);

    if (this.starField?.material?.uniforms?.uPixelRatio) {
      this.starField.material.uniforms.uPixelRatio.value = pixelRatio;
    }

    const distance = computeGlobeCameraDistance(
      EARTH_CONFIG.radius,
      EARTH_CONFIG.cameraFovDeg,
      EARTH_CONFIG.screenHeightFraction,
      aspect
    );

    this.camera.aspect = aspect;
    this.camera.position.copy(this.cameraDirection).multiplyScalar(distance);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  getMaxAnisotropy() {
    return this.renderer.capabilities.getMaxAnisotropy();
  }

  /**
   * Projects a geographic coordinate to CSS screen pixels for alignment testing.
   */
  projectLatLonToScreen(latDeg, lonDeg) {
    const worldPt = latLonToVector3(latDeg, lonDeg, EARTH_CONFIG.radius);
    worldPt.project(this.camera);
    return {
      x: (worldPt.x * 0.5 + 0.5) * window.innerWidth,
      y: (-worldPt.y * 0.5 + 0.5) * window.innerHeight,
      ndcX: worldPt.x,
      ndcY: worldPt.y,
      ndcZ: worldPt.z,
    };
  }

  disposeSceneContents() {
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    if (this.textures) {
      this.textures.dispose();
      this.textures = null;
    }
  }

  dispose() {
    this.disposeSceneContents();
    this.renderer.dispose();
  }
}
