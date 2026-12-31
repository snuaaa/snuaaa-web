/** The longest search text the API takes. */
export const KEYWORD_MAX_LENGTH = 32;

/** With or without a club number, or its year as it is written (`26AAA`). */
export type ClubNumberFilter = 'with' | 'without' | `${number}AAA`;

export const isClubNumberFilter = (value: unknown): value is ClubNumberFilter =>
  value === 'with' || value === 'without' || /^\d{2}AAA$/.test(String(value));

/** The club's first year, so the oldest club numbers are 80AAA. */
const FIRST_YEAR = 1980;

/** 26AAA, 25AAA … 80AAA. */
export const clubNumberYears = () => {
  const thisYear = new Date().getFullYear();
  return Array.from(
    { length: thisYear - FIRST_YEAR + 1 },
    (_, i) => `${String((thisYear - i) % 100).padStart(2, '0')}AAA`,
  );
};
