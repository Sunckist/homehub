interface ColorStop {
  kelvin: number;
  r: number;
  g: number;
  b: number;
}

const STOPS: ColorStop[] = [
  { kelvin: 2200, r: 245, g: 158, b: 11 }, // Warm candlelight amber (#f59e0b)
  { kelvin: 2700, r: 252, g: 211, b: 77 }, // Warm tungsten (#fcd34d)
  { kelvin: 3300, r: 248, g: 250, b: 252 }, // Neutral white (#f8fafc)
  { kelvin: 4000, r: 147, g: 197, b: 253 } // Cool daylight (#93c5fd)
];

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/**
 * Converts a color temperature in Kelvin to an RGB CSS color string
 * suitable for dark UI icons and indicators.
 */
export function colorTempToCss(kelvin?: number): string {
  if (kelvin === undefined || Number.isNaN(kelvin)) {
    return 'rgb(252, 211, 77)'; // Default warm amber
  }

  if (kelvin <= STOPS[0].kelvin) {
    const s = STOPS[0];
    return `rgb(${s.r}, ${s.g}, ${s.b})`;
  }

  const last = STOPS[STOPS.length - 1];
  if (kelvin >= last.kelvin) {
    return `rgb(${last.r}, ${last.g}, ${last.b})`;
  }

  for (let i = 0; i < STOPS.length - 1; i++) {
    const a = STOPS[i];
    const b = STOPS[i + 1];
    if (kelvin >= a.kelvin && kelvin <= b.kelvin) {
      const t = (kelvin - a.kelvin) / (b.kelvin - a.kelvin);
      return `rgb(${lerp(a.r, b.r, t)}, ${lerp(a.g, b.g, t)}, ${lerp(a.b, b.b, t)})`;
    }
  }

  return 'rgb(252, 211, 77)';
}
