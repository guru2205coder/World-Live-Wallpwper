/**
 * Custom GLSL shaders for a restrained, physically inspired atmospheric glow.
 * Combines:
 * 1) A subtle FrontSide inner horizon sheen (Rayleigh blue + faint sunset edge)
 * 2) A thin BackSide outer halo fading exponentially into pure deep space
 */

export const atmosphereInnerVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const atmosphereInnerFragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform float uIntensity;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    vec3 L = normalize(uSunDirection);

    float NdotV = max(dot(N, V), 0.0);
    float rim = pow(1.0 - NdotV, 4.4);

    float ndl = dot(N, L);
    float sunWeight = smoothstep(-0.24, 0.42, ndl);
    float twilight = exp(-pow((ndl - 0.02) / 0.14, 2.0));

    vec3 dayBlue = vec3(0.30, 0.62, 1.0);
    vec3 duskTint = vec3(0.85, 0.48, 0.28);
    vec3 nightBlue = vec3(0.06, 0.14, 0.34);

    vec3 color = mix(nightBlue, dayBlue, sunWeight);
    color = mix(color, duskTint, twilight * 0.24 * rim);

    float alpha = rim * mix(0.16, 0.56, sunWeight) * uIntensity;
    // Output premultiplied RGB with alpha=1.0 for clean AdditiveBlending without double-alpha fade.
    gl_FragColor = vec4(color * alpha, 1.0);
  }
`;

export const atmosphereOuterVertexShader = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

export const atmosphereOuterFragmentShader = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform float uIntensity;
  uniform float uLimbFacing;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    // On a BackSide sphere enclosing the Earth, normals face outward away from centre:
    // dot(-N, V) is 0.0 at the outer atmosphere edge and approaches uLimbFacing (~0.36)
    // right at the solid Earth's horizon silhouette.
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPosition);
    vec3 L = normalize(uSunDirection);

    float facing = max(dot(-N, V), 0.0);
    float edgeT = clamp(facing / max(uLimbFacing, 0.01), 0.0, 1.0);
    // Concentrate glow tightly near the planetary limb without a thick artificial ring.
    float glow = pow(edgeT, 4.1);

    float ndl = dot(N, L);
    float sunWeight = smoothstep(-0.30, 0.45, ndl);
    float twilight = exp(-pow((ndl + 0.01) / 0.16, 2.0));

    vec3 dayColor = vec3(0.24, 0.56, 1.0);
    vec3 nightColor = vec3(0.04, 0.12, 0.30);
    vec3 twilightColor = vec3(0.76, 0.42, 0.22);

    vec3 color = mix(nightColor, dayColor, sunWeight);
    color = mix(color, twilightColor, twilight * 0.18);

    float alpha = glow * mix(0.18, 0.62, sunWeight) * uIntensity;
    gl_FragColor = vec4(color * alpha, 1.0);
  }
`;
