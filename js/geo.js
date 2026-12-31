import * as THREE from '../vendor/three.module.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Reference coordinates for geographic alignment verification.
 */
export const INDIA_REFERENCE_POINTS = Object.freeze([
  { name: 'Centre', lat: 22.5, lon: 78.0 },
  { name: 'Delhi', lat: 28.6139, lon: 77.209 },
  { name: 'Mumbai', lat: 19.076, lon: 72.8777 },
  { name: 'Pune', lat: 18.5204, lon: 73.8567 },
  { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
  { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
  { name: 'Hyderabad', lat: 17.385, lon: 78.4867 },
  { name: 'Kolkata', lat: 22.5726, lon: 88.3639 },
  { name: 'Kanyakumari', lat: 8.0883, lon: 77.5385 },
  { name: 'Srinagar', lat: 34.0837, lon: 74.7973 },
  { name: 'Guwahati', lat: 26.1445, lon: 91.7362 },
  { name: 'Ahmedabad', lat: 23.0225, lon: 72.5714 },
]);

/**
 * Converts geographic latitude/longitude (degrees) into the Earth-fixed
 * Three.js Cartesian coordinate matching SphereGeometry's default UV mapping.
 *
 * Three.js SphereGeometry default vertex mapping (phiStart=0, phiLength=2*PI):
 *   u = (lon + 180) / 360  =>  phi = lon + PI
 *   v = (90 - lat) / 180   =>  theta = PI/2 - lat
 *
 *   x = -R * cos(phi) * sin(theta) =  R * cos(lat) * cos(lon)
 *   y =  R * cos(theta)            =  R * sin(lat)
 *   z =  R * sin(phi) * sin(theta) = -R * cos(lat) * sin(lon)
 *
 * Verification:
 *   (0°N,   0°E) Prime Meridian  -> (+R,  0,  0)
 *   (0°N,  90°E) Indian Ocean    -> ( 0,  0, -R)  (right of +X when +Y is North)
 *   (0°N, -90°W) Americas        -> ( 0,  0, +R)  (left of +X when +Y is North)
 *   (0°N, 180°E) Date Line       -> (-R,  0,  0)
 *   (+90°N)      North Pole      -> ( 0, +R,  0)
 */
export function latLonToVector3(latDeg, lonDeg, radius = 1, target = new THREE.Vector3()) {
  const lat = latDeg * DEG2RAD;
  const lon = lonDeg * DEG2RAD;
  const cosLat = Math.cos(lat);

  target.set(
    radius * cosLat * Math.cos(lon),
    radius * Math.sin(lat),
    -radius * cosLat * Math.sin(lon)
  );
  return target;
}

/**
 * Inverse of latLonToVector3: returns { latitude, longitude } in degrees.
 */
export function vector3ToLatLon(vec) {
  const r = vec.length();
  if (r === 0) {
    return { latitude: 0, longitude: 0 };
  }
  const lat = Math.asin(THREE.MathUtils.clamp(vec.y / r, -1, 1)) * RAD2DEG;
  const lon = Math.atan2(-vec.z, vec.x) * RAD2DEG;
  return { latitude: lat, longitude: lon };
}

/**
 * Computes exact camera distance so a sphere of `radius` occupies
 * `screenFraction` of the limiting viewport dimension under perspective FOV.
 *
 * For a sphere viewed from distance d, the angular radius to its tangent
 * silhouette is asin(R / d), so:
 *   tan(asin(R / d)) = screenFraction * tan(fov / 2)
 *   d = R * sqrt(1 + 1 / (screenFraction * tan(fov / 2))^2)
 */
export function computeGlobeCameraDistance(radius, fovDeg, screenFraction, aspect) {
  const tanHalfVertical = Math.tan((fovDeg * DEG2RAD) / 2);
  // Keep full Earth height on landscape/ultrawide (aspect >= 1), and prevent
  // horizontal clipping on portrait/narrow displays (aspect < 1).
  const limitingTanHalf = aspect >= 1 ? tanHalfVertical : tanHalfVertical * aspect;
  const k = screenFraction * limitingTanHalf;
  return radius * Math.sqrt(1 + 1 / (k * k));
}
