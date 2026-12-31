import { latLonToVector3 } from './geo.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Wraps an angle in degrees into [0, 360).
 */
function normalize360(deg) {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Wraps an angle in degrees into (-180, 180].
 */
function normalize180(deg) {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180) a = 180;
  return a;
}

/**
 * Computes Julian Day (UTC) from a JavaScript Date object.
 * Valid for modern Gregorian dates.
 */
export function getJulianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

/**
 * Calculates the real-time astronomical subsolar point (latitude & longitude
 * on Earth directly beneath the Sun) using the NOAA / Jean Meeus solar
 * position algorithm (accuracy better than ~0.01°).
 *
 * Returns:
 *   latitude  (deg, -23.44° to +23.44° solar declination)
 *   longitude (deg, -180° to +180° East-positive)
 *   equationOfTimeMinutes (apparent - mean solar time)
 *   declinationDeg (same as latitude)
 *   julianDay
 */
export function getSubsolarPoint(date = new Date()) {
  const julianDay = getJulianDay(date);
  const T = (julianDay - 2451545.0) / 36525.0; // Julian centuries since J2000.0

  // Geometric mean longitude of the Sun (degrees)
  const L0 = normalize360(280.46646 + T * (36000.76983 + 0.0003032 * T));

  // Geometric mean anomaly of the Sun (degrees)
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const Mrad = M * DEG2RAD;

  // Eccentricity of Earth's orbit
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);

  // Sun's equation of the center (degrees)
  const C =
    Math.sin(Mrad) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * Mrad) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * Mrad) * 0.000289;

  // Sun's true longitude (degrees)
  const trueLon = L0 + C;

  // Apparent longitude corrected for nutation & aberration (degrees)
  const omega = (125.04 - 1934.136 * T) * DEG2RAD;
  const lambda = trueLon - 0.00569 - 0.00478 * Math.sin(omega);
  const lambdaRad = lambda * DEG2RAD;

  // Mean and corrected obliquity of the ecliptic (degrees)
  const seconds = 21.448 - T * (46.8150 + T * (0.00059 - T * 0.001813));
  const meanObliquity = 23 + (26 + seconds / 60) / 60;
  const obliquity = meanObliquity + 0.00256 * Math.cos(omega);
  const obliquityRad = obliquity * DEG2RAD;

  // Solar declination (subsolar latitude)
  const sinDecl = Math.sin(obliquityRad) * Math.sin(lambdaRad);
  const declinationDeg = Math.asin(Math.max(-1, Math.min(1, sinDecl))) * RAD2DEG;

  // Equation of time (minutes)
  const y = Math.tan(obliquityRad / 2) ** 2;
  const L0rad = L0 * DEG2RAD;
  const eqTimeMin =
    4 *
    RAD2DEG *
    (y * Math.sin(2 * L0rad) -
      2 * e * Math.sin(Mrad) +
      4 * e * y * Math.sin(Mrad) * Math.cos(2 * L0rad) -
      0.5 * y * y * Math.sin(4 * L0rad) -
      1.25 * e * e * Math.sin(2 * Mrad));

  // Subsolar longitude from UTC fractional minutes + Equation of Time.
  // At solar noon in Greenwich (12:00 - eqTime UTC), subsolar longitude is 0°.
  const utcMinutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60 +
    date.getUTCMilliseconds() / 60000;

  const subsolarLon = normalize180(180 - (utcMinutes + eqTimeMin) / 4);

  return {
    latitude: declinationDeg,
    longitude: subsolarLon,
    declinationDeg,
    equationOfTimeMinutes: eqTimeMin,
    julianDay,
  };
}

/**
 * Computes the unit vector from Earth's centre toward the Sun in Earth-fixed
 * Three.js coordinates matching `latLonToVector3`.
 */
export function getSunDirection(date = new Date(), target) {
  const subsolar = getSubsolarPoint(date);
  const vector = latLonToVector3(subsolar.latitude, subsolar.longitude, 1, target).normalize();
  return { vector, subsolar };
}

/**
 * Returns the solar elevation angle in degrees for a given point on Earth.
 * Positive values indicate daylight; negative values indicate night.
 */
export function getSolarElevationDeg(latDeg, lonDeg, subsolar) {
  const lat1 = latDeg * DEG2RAD;
  const lat2 = subsolar.latitude * DEG2RAD;
  const dLon = (lonDeg - subsolar.longitude) * DEG2RAD;
  const sinElev =
    Math.sin(lat1) * Math.sin(lat2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return Math.asin(Math.max(-1, Math.min(1, sinElev))) * RAD2DEG;
}
