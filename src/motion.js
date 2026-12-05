const HORIZONTAL_SPEED = 16.5; // LEDs per second
const MIN_VERTICAL_SPEED = 4.8;
const MAX_VERTICAL_SPEED = 8.0;
const CORNER_HOLD_MS = 270;
const CORNER_LIGHT_MS = 200;

function gcd(a, b) {
  while (b !== 0) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a;
}

function reflect(wallProgress, extent, fromFarEdge) {
  const phase = (wallProgress % 2) * extent;
  const distance = phase <= extent ? phase : extent * 2 - phase;
  return fromFarEdge ? extent - distance : distance;
}

export function createMotion(maxX, maxY, paletteSize, random = Math.random) {
  function route(fromRight, fromBottom, color) {
    const seconds = 56 + random() * 74;
    const across = Math.round(seconds * HORIZONTAL_SPEED / maxX);
    const duration = across * maxX / HORIZONTAL_SPEED;
    const minDown = Math.ceil(duration * MIN_VERTICAL_SPEED / maxY);
    const maxDown = Math.floor(duration * MAX_VERTICAL_SPEED / maxY);
    const choices = [];
    for (let crossings = minDown; crossings <= maxDown; crossings++) {
      // On the reflected path, coprime crossing counts meet at exactly one corner.
      if (gcd(across, crossings) === 1) choices.push(crossings);
    }
    const down = choices[Math.floor(random() * choices.length)];
    return { fromRight, fromBottom, color, across, down, durationMs: duration * 1000 };
  }

  let leg = route(random() < 0.5, random() < 0.5, Math.floor(random() * paletteSize));
  let elapsed = 750 + random() * 3200;

  return {
    step(ms) {
      const wasInFlight = elapsed < leg.durationMs;
      elapsed += ms;
      if (elapsed >= leg.durationMs + CORNER_HOLD_MS) {
        const fromRight = leg.across % 2 ? !leg.fromRight : leg.fromRight;
        const fromBottom = leg.down % 2 ? !leg.fromBottom : leg.fromBottom;
        const color = (leg.color + leg.across + leg.down - 1) % paletteSize;
        elapsed -= leg.durationMs + CORNER_HOLD_MS;
        leg = route(fromRight, fromBottom, color);
      }

      const progress = Math.min(1, elapsed / leg.durationMs);
      const across = progress * leg.across;
      const down = progress * leg.down;
      const rawX = reflect(across, maxX, leg.fromRight);
      const rawY = reflect(down, maxY, leg.fromBottom);
      const corner = progress === 1;
      let x2 = Math.round(rawX * 2);
      let y = Math.round(rawY);

      if (!corner && (x2 === 0 || x2 === maxX * 2) && (y === 0 || y === maxY)) {
        // Rounding two near-wall positions must never turn a near miss into a hit.
        const xTime = Math.abs(across - Math.round(across)) / leg.across;
        const yTime = Math.abs(down - Math.round(down)) / leg.down;
        if (xTime < yTime) y = y === 0 ? 1 : maxY - 1;
        else x2 = x2 === 0 ? 1 : maxX * 2 - 1;
      }

      const hits = Math.floor(across) + Math.floor(down) - (corner ? 1 : 0);
      const cornerIndex = corner ? (y === 0 ? 0 : 2) + (x2 === 0 ? 0 : 1) : -1;
      const light = elapsed < leg.durationMs + CORNER_LIGHT_MS ? cornerIndex : -1;
      const strike = wasInFlight ? cornerIndex : -1;
      return { x2, y, corner, light, strike, color: (leg.color + hits) % paletteSize };
    },
  };
}
