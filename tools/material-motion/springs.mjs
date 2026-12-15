// Material 3 fast motion, sampled for CSS linear() with a unit-mass spring.
// Damping/stiffness match AndroidX Compose Material3 Standard/Expressive motion tokens.
export const fastSpring = {
  standard: { damping: .9, stiffness: 1400, duration: 200 },
  expressive: { damping: .6, stiffness: 800, duration: 300 },
  effects: { damping: 1, stiffness: 3800, duration: 145 },
};

export function stepResponse({ damping, stiffness }, seconds) {
  const omega = Math.sqrt(stiffness);
  if (damping === 1) return 1 - (1 + omega * seconds) * Math.exp(-omega * seconds);
  const damped = omega * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * omega * seconds) *
    (Math.cos(damped * seconds) + damping * omega / damped * Math.sin(damped * seconds));
}

export function sampleSpring(spring, points = 18) {
  return Array.from({ length: points + 1 }, (_, i) => i === points ? 1 :
    Number(stepResponse(spring, (spring.duration / 1000) * i / points).toFixed(4)));
}
