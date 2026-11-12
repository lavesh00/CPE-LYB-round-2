import 'dotenv/config';

/**
 * Column types that differ between the demo database (SQLite) and a
 * production one (PostgreSQL). Entities use these so switching DB_TYPE is a
 * configuration change, not a code change.
 */
export const DB_TYPE: 'sqlite' | 'postgres' = process.env.DB_TYPE === 'postgres' ? 'postgres' : 'sqlite';

export const DATE_COLUMN = DB_TYPE === 'postgres' ? 'timestamptz' : 'datetime';

export const dateColumn = (nullable = true) => ({ type: DATE_COLUMN, nullable }) as const;
