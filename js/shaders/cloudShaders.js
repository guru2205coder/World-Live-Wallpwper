/**
 * Custom GLSL shaders for the independently drifting Earth cloud sphere.
 * Clouds receive real solar illumination, warm twilight tint near the terminator,
 * subtle dimming on the night side, and soft Fresnel limb falloff.
 */

export const cloudVertexShader = /* glsl */ `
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

export const cloudFragmentShader = /* glsl */ `
  uniform sampler2D uCloudMap;
  uniform vec3 uSunDirection;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  vec3 linearToSrgb(vec3 c) {
    return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  }

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    vec3 L = normalize(uSunDirection);

    float raw = texture2D(uCloudMap, vUv).r;
    float density = smoothstep(0.11, 0.90, raw);

    float ndl = dot(N, L);
    float dayFactor = smoothstep(-0.14, 0.28, ndl);
    float direct = pow(max(ndl + 0.08, 0.0) / 1.08, 0.78);

    // Warm golden edge on clouds crossing the sunset/sunrise terminator.
    float terminator = exp(-pow((ndl - 0.01) / 0.11, 2.0));
    vec3 sunCloudColor = mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.66, 0.42), terminator * 0.45);

    // Night-side clouds stay very dark so city lights remain crisp and dominant.
    vec3 nightCloudColor = vec3(0.014, 0.020, 0.036);
    vec3 litColor = mix(nightCloudColor, sunCloudColor * (0.28 + 0.76 * direct), dayFactor);

    // Gentle edge softening prevents a harsh shell cutout along the planet limb.
    float NdotV = max(dot(N, V), 0.0);
    float limbFade = smoothstep(0.0, 0.22, NdotV);

    // Keep clouds translucent over night cities while opaque and crisp in daylight.
    float alpha = density * mix(0.18, 0.78, dayFactor) * limbFade;
    if (alpha < 0.004) discard;

    gl_FragColor = vec4(linearToSrgb(litColor), alpha);
  }
`;
