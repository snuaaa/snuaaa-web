/**
 * 크리스마스 테마 (snow, the Santa hat on the logo, the home greeting) shows
 * only in this window, in Korea time, so it turns itself on and off without
 * a deploy. Move the dates to show it again another year.
 */
export const CHRISTMAS_START = Date.parse('2026-12-21T00:00:00+09:00');
export const CHRISTMAS_END = Date.parse('2026-12-28T00:00:00+09:00');
const CHRISTMAS_DAY = Date.parse('2026-12-25T00:00:00+09:00');

const DAY = 24 * 60 * 60 * 1000;

/**
 * `?christmas=preview` shows the theme outside the window for the rest of the
 * tab's session, to check it on the preview deploy; `?christmas=off` ends it.
 */
const PREVIEW_KEY = 'aaa:christmasPreview';

function readPreview() {
  if (typeof window === 'undefined') return false;
  try {
    const param = new URLSearchParams(window.location.search).get('christmas');
    if (param === 'preview') window.sessionStorage.setItem(PREVIEW_KEY, 'on');
    if (param === 'off') window.sessionStorage.removeItem(PREVIEW_KEY);
    return window.sessionStorage.getItem(PREVIEW_KEY) === 'on';
  } catch {
    return false;
  }
}

const preview = readPreview();

export function isChristmasSeason(now: number) {
  return preview || (now >= CHRISTMAS_START && now < CHRISTMAS_END);
}

/** Whole days from today to the 25th in Korea time: 0 on the day, < 0 after. */
export function daysUntilChristmas(now: number) {
  const kstMidnight = (time: number) =>
    Math.floor((time + 9 * 60 * 60 * 1000) / DAY);
  return kstMidnight(CHRISTMAS_DAY) - kstMidnight(now);
}
