import { runMigrations } from '../migrate.ts';

const connectionString = process.env['MIGRATOR_DATABASE_URL'];
if (connectionString === undefined || connectionString === '') {
  process.stderr.write('MIGRATOR_DATABASE_URL is required\n');
  process.exit(1);
}

const applied = await runMigrations({ connectionString });
process.stdout.write(applied.length === 0 ? 'No new migrations.\n' : `Applied: ${applied.join(', ')}\n`);
