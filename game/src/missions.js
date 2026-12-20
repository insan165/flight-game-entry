// missions.js — the sortie structure: three ring missions of rising difficulty
// over the river valley, then a landing on the home strip. Each mission sets
// how many rings to thread, how tight and fast they come, and how much
// traffic (balloons, spires) shares the sky.

export const MISSIONS = [
  {
    name: 'Valley Warm-Up',
    rings: 6,
    ringGap: 520,        // metres between rings
    ringSpreadX: 0.55,   // how far off-centre rings may sit
    ringSpreadY: 0.30,   // altitude band for rings (centre 0.52)
    obstacleEvery: 1500, // metres between obstacles
    fuelEvery: 2600,
    wind: 0.0,
    intro: 'Easy does it — thread 6 rings over the river.',
  },
  {
    name: 'Balloon Alley',
    rings: 8,
    ringGap: 470,
    ringSpreadX: 0.72,
    ringSpreadY: 0.38,
    obstacleEvery: 1050,
    fuelEvery: 2400,
    wind: 0.05,
    intro: 'Traffic ahead — balloons and spires crowd the line.',
  },
  {
    name: 'Sunset Slalom',
    rings: 10,
    ringGap: 430,
    ringSpreadX: 0.85,
    ringSpreadY: 0.44,
    obstacleEvery: 820,
    fuelEvery: 2200,
    wind: 0.10,
    intro: 'Tight gates, crosswind, fading light. Bring her home.',
  },
];

export const LANDING = {
  runwayStartZ: 1500,   // metres ahead when the landing phase begins
  maxTouchdownSink: 0.55, // pitch at touchdown must be gentler than this dive
  maxTouchdownSpeed: 150, // knots; faster than this and she bounces off
  maxCentreOffset: 0.42,  // lateral offset from centreline still on the strip
};

export const SCORING = {
  ringBase: 250,
  ringComboStep: 50,
  fuelPickup: 75,
  missionBonus: 1000,
  landingBonus: 2000,
  smoothLandingBonus: 750,
};
