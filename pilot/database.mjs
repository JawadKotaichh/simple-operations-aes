import { DatabaseSync } from 'node:sqlite';

export function sqliteDatabase(path, schema) {
  const db = new DatabaseSync(path);
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;');
    db.exec(schema);
  } catch (error) {
    db.close();
    throw error;
  }
  let queue = Promise.resolve();
  let pending = 0;
  const connection = {
    get: (sql, ...args) => db.prepare(sql).get(...args),
    all: (sql, ...args) => db.prepare(sql).all(...args),
    run: (sql, ...args) => db.prepare(sql).run(...args),
  };
  return {
    transaction(operation) {
      pending += 1;
      const next = queue.then(() => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const result = operation(connection);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }).finally(() => { pending -= 1; });
      queue = next.catch(() => {});
      return next;
    },
    metrics: () => ({ engine: 'sqlite', pending }),
    async close() { await queue; db.close(); },
  };
}
