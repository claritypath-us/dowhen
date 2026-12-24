/** Where the Sun, the Moon and a target are, hour by hour. */
import { Body, DefineStar, Equator, Horizon, Illumination, MoonPhase, Observer } from 'astronomy-engine';
import type { Target } from './types';

const RAD = Math.PI / 180;

interface Position { altitude: number; azimuth: number }

/** Height and direction of a body as seen by the observer. Geometric, as twilight is defined. */
function position(body: Body, time: Date, observer: Observer): Position {
  const eq = Equator(body, time, observer, true, true);
  const { altitude, azimuth } = Horizon(time, observer, eq.ra, eq.dec);
  return { altitude, azimuth };
}

/** Angle between two points in the sky, in degrees. */
export function separation(a: Position, b: Position): number {
  const cos = Math.sin(a.altitude * RAD) * Math.sin(b.altitude * RAD)
    + Math.cos(a.altitude * RAD) * Math.cos(b.altitude * RAD) * Math.cos((a.azimuth - b.azimuth) * RAD);
  return Math.acos(Math.min(1, Math.max(-1, cos))) / RAD;
}

/** The library's handle for a target; fixed coordinates borrow its spare star slot. */
function bodyOf(target: Target): Body {
  if ('body' in target) {
    const body = Object.values(Body).find((b) => b === target.body);
    if (!body) throw new Error(`Unknown sky object "${target.body}"`);
    return body;
  }
  DefineStar(Body.Star1, target.ra, target.dec, 1000);
  return Body.Star1;
}

export interface Sky { sunAlt: number[]; moonlight: number[] }

/** Sun height and moonlight (percent lit, zero once set) at each Unix time. */
export function skyAt(times: number[], lat: number, lon: number): Sky {
  const observer = new Observer(lat, lon, 0);
  const sky: Sky = { sunAlt: [], moonlight: [] };
  for (const unix of times) {
    const time = new Date(unix * 1000);
    const up = position(Body.Moon, time, observer).altitude > 0;
    sky.sunAlt.push(position(Body.Sun, time, observer).altitude);
    sky.moonlight.push(up ? Illumination(Body.Moon, time).phase_fraction * 100 : 0);
  }
  return sky;
}

/**
 * Target height, and its distance from the Moon, at each Unix time. A Moon that
 * is down cannot interfere, so the distance is then 180 degrees.
 */
export function targetAt(target: Target, times: number[], lat: number, lon: number): { altitude: number[]; moonSep: number[] } {
  const observer = new Observer(lat, lon, 0);
  const body = bodyOf(target);
  const altitude: number[] = [];
  const moonSep: number[] = [];
  for (const unix of times) {
    const time = new Date(unix * 1000);
    const at = position(body, time, observer);
    const moon = position(Body.Moon, time, observer);
    altitude.push(at.altitude);
    moonSep.push(moon.altitude > 0 && body !== Body.Moon ? separation(at, moon) : 180);
  }
  return { altitude, moonSep };
}

/** The Moon's face on an evening, as one of the eight phase emoji. */
export const moonIcon = (unix: number): string =>
  ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'][Math.round(MoonPhase(new Date(unix * 1000)) / 45) % 8] as string;
