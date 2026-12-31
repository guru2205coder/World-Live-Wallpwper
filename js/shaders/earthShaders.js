/**
 * Custom GLSL shaders for the Earth surface:
 * - Linear-space physically motivated day/night blending
 * - Astronomical solar terminator with subtle twilight Rayleigh scattering
 * - Nighttime city lights masked to the dark hemisphere (noise-floor stripped)
 * - Ocean specular sun glint & optional terrain normal relief
 * - Soft cloud shadows anchored beneath the independently drifting cloud layer
 */

export const earthVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const earthFragmentShader = /* glsl */ `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform sampler2D uCloudMap;
  uniform sampler2D uNormalMap;
  uniform sampler2D uSpecularMap;

  uniform float uHasNormalMap;
  uniform float uHasSpecularMap;
  uniform float uHasClouds;
  uniform float uCloudOffset;

  uniform vec3 uSunDirection;
  uniform float uCityLightsIntensity;
  uniform float uAtmosphereIntensity;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  vec3 srgbToLinear(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(2.2));
  }

  vec3 linearToSrgb(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  }

  // Subtle ACES-inspired filmic curve to keep highlights natural without clipping.
  vec3 acesFilm(vec3 x) {
    float a = 2.51;
    float b = 0.03;
    float c = 2.43;
    float d = 0.59;
    float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  void main() {
    vec3 N0 = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    vec3 L = normalize(uSunDirection);

    // Spherical tangent frame (matches SphereGeometry UV orientation):
    // T points east (+u / +longitude), B points north (+v / +latitude).
    vec3 eastVec = vec3(N0.z, 0.0, -N0.x);
    float eastLen = length(eastVec);
    vec3 T = eastLen > 0.0001 ? eastVec / eastLen : vec3(1.0, 0.0, 0.0);
    vec3 B = normalize(cross(N0, T));

    // Perturb normal for mountain relief (Himalayas, Andes, Western Ghats, etc.).
    vec3 N = N0;
    if (uHasNormalMap > 0.5) {
      vec3 mapN = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
      float poleFade = 1.0 - smoothstep(0.88, 0.985, abs(N0.y));
      float reliefStrength = 0.55 * poleFade;
      N = normalize(N0 + (T * mapN.x + B * mapN.y) * reliefStrength);
    }

    // Sample surface textures in linear color space.
    vec3 daySrgb = texture2D(uDayMap, vUv).rgb;
    vec3 dayLinear = srgbToLinear(daySrgb);

    // Slightly deepen oceanic blues so Earth matches orbital satellite photography.
    float oceanMask;
    if (uHasSpecularMap > 0.5) {
      oceanMask = clamp(texture2D(uSpecularMap, vUv).r, 0.0, 1.0);
    } else {
      // Fallback water detection for low-power mode without a specular texture.
      oceanMask = smoothstep(0.03, 0.14, daySrgb.b - max(daySrgb.r, daySrgb.g * 0.92));
    }
    dayLinear = mix(dayLinear, dayLinear * vec3(0.82, 0.94, 1.12), oceanMask * 0.48);

    // Wrap-aware cloud sampling matching the independently drifting cloud mesh.
    vec2 cloudUv = vec2(fract(vUv.x - uCloudOffset), vUv.y);
    float cloudDensity = 0.0;
    float cloudShadowDensity = 0.0;
    if (uHasClouds > 0.5) {
      cloudDensity = smoothstep(0.10, 0.88, texture2D(uCloudMap, cloudUv).r);
      // Offset shadow subtly opposite the Sun direction on the tangent plane.
      vec2 shadowShift = vec2(dot(L, T), dot(L, B)) * 0.0022;
      vec2 shadowUv = vec2(fract(cloudUv.x + shadowShift.x), clamp(cloudUv.y + shadowShift.y, 0.002, 0.998));
      cloudShadowDensity = smoothstep(0.14, 0.85, texture2D(uCloudMap, shadowUv).r);
    }

    // Geometric Sun dot product drives the true astronomical terminator.
    float ndlGeo = dot(N0, L);
    float ndlRelief = max(dot(N, L), 0.0);
    float NdotV = max(dot(N0, V), 0.0);

    // Smooth day/night transition mimicking atmospheric refraction near sunrise/sunset.
    float dayFactor = smoothstep(-0.12, 0.24, ndlGeo);
    float shadowMask = 1.0 - cloudShadowDensity * 0.28 * smoothstep(-0.02, 0.25, ndlGeo);

    // Direct solar irradiance with slight wrap to keep coastlines natural near dusk.
    float diffuse = pow(max(dot(N, L) + 0.03, 0.0) / 1.03, 0.94);
    float sunIrradiance = diffuse * dayFactor * shadowMask;

    // Restrained exposure prevents Sahara/Arabia/Thar deserts from blowing out.
    vec3 dayColor = dayLinear * (1.06 * sunIrradiance);

    // Subtle warm sunset/sunrise scattering blended monotonically into illuminated terrain
    // so the terminator decays smoothly into darkness with zero blue banding over oceans.
    float sunsetBand = exp(-pow((ndlGeo - 0.05) / 0.075, 2.0)) * smoothstep(-0.04, 0.06, ndlGeo);
    float twilightVeil = smoothstep(-0.22, 0.06, ndlGeo) * (1.0 - smoothstep(0.06, 0.24, ndlGeo));
    dayColor += dayLinear * vec3(1.05, 0.42, 0.14) * sunsetBand * 0.11 * (0.45 + 0.55 * ndlRelief);
    dayColor += dayLinear * vec3(0.08, 0.18, 0.42) * twilightVeil * 0.08;

    // Refined dual-lobe ocean specular sun glint on the sunlit side.
    if (ndlGeo > 0.0 && oceanMask > 0.02) {
      vec3 H = normalize(L + V);
      float NdotH = max(dot(N0, H), 0.0);
      float specTight = pow(NdotH, 128.0) * 0.28;
      float specBroad = pow(NdotH, 24.0) * 0.045;
      float clearSky = 1.0 - cloudDensity * 0.88;
      float glintMask = oceanMask * smoothstep(0.02, 0.30, ndlGeo) * clearSky;
      vec3 sunTint = mix(vec3(1.0, 0.78, 0.56), vec3(0.95, 0.97, 1.0), smoothstep(0.0, 0.35, ndlGeo));
      dayColor += sunTint * (specTight + specBroad) * glintMask;
    }

    // Restrained Rayleigh aerial perspective haze toward the sunlit limb.
    float fresnel = pow(1.0 - NdotV, 3.8);
    float limbSunWeight = smoothstep(-0.22, 0.38, ndlGeo);
    vec3 hazeColor = mix(vec3(0.07, 0.18, 0.48), vec3(0.22, 0.50, 0.98), limbSunWeight);
    dayColor += hazeColor * fresnel * (0.03 + 0.26 * limbSunWeight) * uAtmosphereIntensity;

    // Minimal ambient floor on the night side: oceans stay deep dark while continents
    // retain a faint silhouette so India's outline stays recognizable even at midnight.
    float landMask = 1.0 - oceanMask;
    vec3 nightBaseTint = mix(vec3(0.008, 0.013, 0.024), vec3(0.024, 0.030, 0.044), landMask);
    vec3 nightAmbient = dayLinear * nightBaseTint * (1.0 - dayFactor * 0.92);

    // Nighttime city lights: strip dark JPEG/blue background floor from the Black Marble map.
    vec3 nightSrgb = texture2D(uNightMap, vUv).rgb;
    float nightPeak = max(nightSrgb.r, max(nightSrgb.g, nightSrgb.b));
    float cityMask = smoothstep(0.05, 0.17, nightPeak);
    vec3 nightLinear = srgbToLinear(nightSrgb) * cityMask;

    // Subtle warm sodium/LED balance preserving bright white cores in major metros.
    float energy = max(nightLinear.r, max(nightLinear.g, nightLinear.b));
    vec3 warmTone = vec3(1.22, 0.93, 0.60);
    vec3 coreTone = vec3(1.06, 0.98, 0.86);
    vec3 cityTint = mix(warmTone, coreTone, smoothstep(0.16, 0.68, energy));
    vec3 shapedLights = pow(max(nightLinear, vec3(0.0)), vec3(0.82)) * cityTint;

    // Fade lights out smoothly as daylight arrives; attenuate slightly through dense clouds.
    float nightVisibility = smoothstep(0.08, -0.15, ndlGeo);
    float cloudOcclusion = 1.0 - cloudDensity * 0.30;
    vec3 cityLights = shapedLights * nightVisibility * cloudOcclusion * (2.05 * uCityLightsIntensity);

    vec3 totalLinear = dayColor + nightAmbient + cityLights;
    vec3 mapped = acesFilm(totalLinear * 0.94);
    vec3 finalSrgb = linearToSrgb(mapped);

    gl_FragColor = vec4(finalSrgb, 1.0);
  }
`;
