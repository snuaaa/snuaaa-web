import { AppError, AuthorizationError } from '../errors';
import * as users from '../repositories/user.repository';
import { parseCsv } from '../utils/csv';
import type { Actor } from './types';

/** 운영진 (지구, 3) and above may see the server costs. */
export const SERVER_COST_GRADE = 3;

const SHEET_TIMEOUT_MILLISECONDS = 10_000;

/** The month and the cost are the first two columns, which have no header. */
const MONTH_COLUMN = 0;
const AMOUNT_COLUMN = 1;

export type ServerCost = {
  /** `YYYY-MM` */
  month: string;
  /** In won. */
  amount: number;
  /** The 기수 that settles it, as written in the sheet (`92대`), or null. */
  generation: string | null;
  note: string | null;
};

const sheetUrl = (id: string) =>
  `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}`;

/** `21.12.` or `25년 1월` as `YYYY-MM`; null for anything else. */
function parseMonth(value: string) {
  const match = /^(?:20)?(\d{2})\s*[.년]\s*(\d{1,2})\s*[.월]?$/.exec(value);
  const month = Number(match?.[2]);
  if (!match || month < 1 || month > 12) return null;
  return `20${match[1]}-${String(month).padStart(2, '0')}`;
}

/** `₩12,345` as 12345; null when it isn't an amount. */
function parseWon(value: string) {
  const digits = value.replace(/[₩,\s]/g, '');
  return /^-?\d+$/.test(digits) ? Number(digits) : null;
}

async function fetchSheet(id: string) {
  const response = await fetch(`${sheetUrl(id)}/export?format=csv&gid=0`, {
    signal: AbortSignal.timeout(SHEET_TIMEOUT_MILLISECONDS),
  });
  // A sheet that isn't shared by link answers 200 with a sign-in page.
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !type.startsWith('text/csv')) {
    throw new Error(
      `The server cost sheet answered ${response.status} ${type}`,
    );
  }
  return parseCsv(await response.text());
}

/**
 * The monthly server costs, newest first, read from the club's Google Sheet
 * on every call, so the sheet stays the only place they are edited. The
 * sheet's contact number is left out on purpose: members' numbers are only
 * shown by `GET /user/:user_uuid/contact`.
 */
export async function retrieveServerCosts(actor: Actor) {
  // From the DB: a token keeps the grade it was signed with.
  const member = await users.findNameAndGrade(actor._id);
  if ((member?.grade ?? Infinity) > SERVER_COST_GRADE) {
    throw new AuthorizationError('Permission denied', { code: 4001 });
  }
  const id = process.env.SERVER_COST_SHEET_ID;
  if (!id) {
    throw new AppError(
      503,
      'SERVICE_UNAVAILABLE',
      'SERVER_COST_SHEET_ID is not set',
    );
  }

  const [header = [], ...rows] = await fetchSheet(id);
  const column = (name: string) => {
    const index = header.findIndex((cell) => cell.trim() === name);
    if (index < 0) throw new Error(`The server cost sheet has no ${name}`);
    return (row: string[]) => row[index]?.trim() || null;
  };
  const generation = column('정산회기');
  const note = column('비고');
  const amountDue = column('정산필요 금액');
  const account = column('계좌번호');

  const costs: ServerCost[] = [];
  const unreadable_rows: number[] = [];
  rows.forEach((row, index) => {
    const month = row[MONTH_COLUMN]?.trim() ?? '';
    const amount = row[AMOUNT_COLUMN]?.trim() ?? '';
    // A month typed ahead of its bill, or an empty row.
    if (!amount) return;
    const cost = { month: parseMonth(month), amount: parseWon(amount) };
    if (cost.month === null || cost.amount === null) {
      // The row number in the sheet, whose first row is the header.
      unreadable_rows.push(index + 2);
      return;
    }
    costs.push({
      month: cost.month,
      amount: cost.amount,
      generation: generation(row),
      note: note(row),
    });
  });
  costs.sort((a, b) => b.month.localeCompare(a.month));

  // 정산 is written once, in the first row under its headers.
  const [first = []] = rows;
  return {
    costs,
    settlement: {
      amount_due: parseWon(amountDue(first) ?? ''),
      account: account(first),
    },
    /** Rows of the sheet left out because the month or cost can't be read. */
    unreadable_rows,
    sheet_url: `${sheetUrl(id)}/edit`,
  };
}
