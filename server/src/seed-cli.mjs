// CLI entrypoint: `npm run seed` inside server/ (idempotent).
import { config } from './config.mjs';
import { openDatabase } from './db.mjs';
import { seedDatabase } from './seed.mjs';

const db = openDatabase(config.databasePath);
try {
  seedDatabase(db, config, console);
  console.log(`[seed] database ready at ${config.databasePath}`);
} finally {
  db.close();
}
