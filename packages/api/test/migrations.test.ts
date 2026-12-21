import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/*
 * The dev and prod databases run a PostgreSQL older than 9.6, while the
 * tests run on a current one, so a migration that only a newer server
 * accepts passes here and then stops the API from starting there. These
 * checks catch the syntax that has done that. The baseline (0000) is never
 * run on those servers, only recorded as applied, so it is left out.
 */
const OLD_POSTGRES_REJECTS: [RegExp, string][] = [
  [/ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS/i, 'ADD COLUMN IF NOT EXISTS (9.6+)'],
  [
    /GENERATED\s+(ALWAYS|BY\s+DEFAULT)\s+AS\s+IDENTITY/i,
    'identity columns (10+)',
  ],
  [/CREATE\s+SEQUENCE[^;]*\sAS\s/i, 'CREATE SEQUENCE ... AS (10+)'],
  [/gen_random_uuid\s*\(/i, 'gen_random_uuid() (13+, or pgcrypto)'],
];

const folder = join(__dirname, '..', 'drizzle');
const migrations = readdirSync(folder)
  .filter((name) => /^\d{4}_.*\.sql$/.test(name) && !name.startsWith('0000_'))
  .sort();

describe('migrations', () => {
  it.each(migrations)('%s runs on the old PostgreSQL of dev', (name) => {
    const sql = readFileSync(join(folder, name), 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    const rejected = OLD_POSTGRES_REJECTS.filter(([pattern]) =>
      pattern.test(sql),
    ).map(([, what]) => what);

    expect(rejected).toEqual([]);
  });
});
