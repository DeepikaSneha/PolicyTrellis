import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function localDatabase(filename = ':memory:') {
  const db = new DatabaseSync(filename);
  db.exec(readFileSync(new URL('../drizzle/0000_policy_vectors.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../drizzle/0001_member_access.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../drizzle/0002_member_contact_details.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...args) {
          return { first: () => statement.get(...args), all: () => ({ results: statement.all(...args) }), run: () => statement.run(...args) };
        },
      };
    },
    batch(statements) {
      db.exec('BEGIN');
      try {
        statements.forEach((statement) => statement.run());
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
