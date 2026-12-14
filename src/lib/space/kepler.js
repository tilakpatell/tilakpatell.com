// Kepler's equation, as used by Astra's generated systems. An orbit enters
// at apoapsis, in the same place and at the same phase as its saved row.
// The two outputs scale the original radial vector and the direction of
// travel ninety degrees along the orbital plane. The outer radius is one.
export function apoapsisPosition(turn, inwardShare) {
  const eccentricity = inwardShare / (2 - inwardShare);
  const major = 1 / (1 + eccentricity);
  // Solve E - e sin E = M at M = pi + turn, in coordinates relative to pi.
  // With these bounded eccentricities four iterations reach floating point
  // accuracy even at pericentre.
  let anomaly = turn;
  for (let i = 0; i < 4; i++) {
    const cos = Math.cos(anomaly);
    anomaly -= (anomaly + eccentricity * Math.sin(anomaly) - turn) / (1 + eccentricity * cos);
  }
  return [
    major * (Math.cos(anomaly) + eccentricity),
    major * Math.sqrt(1 - eccentricity * eccentricity) * Math.sin(anomaly),
  ];
}
