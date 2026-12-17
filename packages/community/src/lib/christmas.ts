/**
 * 크리스마스 테마 (snow, 꼬마전구, the tree hill on home, the Santa hat on
 * the profile circle) shows from the deploy until the end of Christmas Day in
 * Korea time, then turns itself off without another deploy. Move the date to
 * show it again another year.
 */
export const CHRISTMAS_END = Date.parse('2026-12-26T00:00:00+09:00');

export function isChristmasSeason(now: number) {
  return now < CHRISTMAS_END;
}
