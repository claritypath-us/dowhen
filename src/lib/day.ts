/** One calendar day, ready to draw. */
import type { Window } from './engine/types';

export interface DayPlan {
  date: string;
  windows: Window[];
  /** Sun height for each hour of the day. */
  heights: number[];
  /** Hours already gone, 0-24. */
  passed: number;
  /** A moment that evening, for the Moon's phase. */
  evening: number;
}

/** A stretch about to go into the calendar. */
export interface Choice { window: Window; start: number; end: number }
