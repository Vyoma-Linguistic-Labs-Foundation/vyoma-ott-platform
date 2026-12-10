// Brings the database in line with prisma/schema.prisma before a deploy rolls out the new app.
// Runs as a one-off ECS task in the app's network (the database is private), started by the
// deploy workflow; see the "schema" stage in the Dockerfile and SchemaTaskDefinition in
// infra/ott-app.yaml.
//
// 1. Prints the SQL that would change the database (the plan, kept in the deploy log).
// 2. Applies it with `prisma db push`, WITHOUT --accept-data-loss: anything that would drop or
//    truncate data (removed column/table, narrowed type, new unique on duplicate data) stops
//    here, the task exits non-zero and the deploy stops before the new app is rolled out.
//    Such changes need a planned, manual migration.
//
// Database settings are read the same way as src/lib/prisma.ts: DATABASE_URL, or DB_HOST /
// DB_PORT / DB_NAME / DB_USERNAME / DB_PASSWORD from the task's secrets.
import { spawnSync } from 'node:child_process';

function databaseUrl() {
  let url = process.env.DATABASE_URL || '';
  if (!url && process.env.DB_HOST && process.env.DB_PASSWORD) {
    const user = encodeURIComponent(process.env.DB_USERNAME || 'vyoma');
    const password = encodeURIComponent(process.env.DB_PASSWORD);
    const sslmode = encodeURIComponent(process.env.DB_SSLMODE || 'require');
    url = `postgresql://${user}:${password}@${process.env.DB_HOST}:${process.env.DB_PORT || '5432'}/${process.env.DB_NAME || 'vyoma_ott'}?schema=public&sslmode=${sslmode}`;
  }
  // Same normalisation as src/lib/prisma.ts (the RDS CA bundle path is not in this image)
  url = url.replace('sslmode=verify-full', 'sslmode=require').replace('&sslcert=global-bundle.pem', '').replace('?sslcert=global-bundle.pem', '');
  if (url.includes('rds.amazonaws.com') && !url.includes('sslmode=')) {
    url += (url.includes('?') ? '&' : '?') + 'sslmode=require';
  }
  return url;
}

const url = databaseUrl();
if (!url) {
  console.error('apply-schema: no DATABASE_URL or DB_* settings');
  process.exit(1);
}

// The URL (with the password) only travels in the environment, never on a command line or in the log
const env = { ...process.env, DATABASE_URL: url };
const prisma = (args) => spawnSync('node', ['node_modules/prisma/build/index.js', ...args], { env, encoding: 'utf8' });
const SCHEMA = ['--schema', 'prisma/schema.prisma'];

console.log('== Planned changes (database -> prisma/schema.prisma)');
const plan = prisma(['migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma', '--to-schema-datamodel', 'prisma/schema.prisma', '--script']);
if (plan.status !== 0) {
  console.error(plan.stdout, plan.stderr);
  console.error('apply-schema: could not compare the database with the schema');
  process.exit(1);
}
const sql = plan.stdout.trim();
if (!sql || /^-- This is an empty migration\.?$/.test(sql)) {
  console.log('No changes. The database already matches the schema.');
  process.exit(0);
}
console.log(sql);

// Prisma also warns about a new unique index on a column that this same change adds. A newly
// added column without a DEFAULT is NULL in every existing row, and NULLs never clash in a
// Postgres unique index, so nothing can be lost or rejected. Only when every warning is of that
// kind is the push repeated with --accept-data-loss; any other warning still stops the deploy.
function newColumnDefinition(table, column) {
  for (const statement of sql.split(';')) {
    // drop Prisma's "-- AlterTable" style comment lines in front of each statement
    const s = statement.split('\n').filter(l => !l.trim().startsWith('--')).join('\n').trim();
    if (!s.startsWith(`ALTER TABLE "${table}"`)) continue;
    const line = s.split('\n').find(l => new RegExp(`ADD COLUMN\\s+"${column}"\\s`).test(l));
    if (line) return line;
  }
  return null;
}

function onlyUniqueOnNewNullColumns(output) {
  const warnings = output.split('\n').map(l => l.trim()).filter(l => l.startsWith('•'));
  if (warnings.length === 0) return false;
  return warnings.every(w => {
    const m = w.match(/^• A unique constraint covering the columns `\[([^\]]+)\]` on the table `([^`]+)` will be added\./);
    if (!m) return false;
    return m[1].split(',').map(c => c.trim()).every(column => {
      const def = newColumnDefinition(m[2], column);
      return def !== null && !/DEFAULT|NOT NULL/i.test(def);
    });
  });
}

console.log('== Applying');
let push = prisma(['db', 'push', '--skip-generate', ...SCHEMA]);
console.log(push.stdout);
if (push.status !== 0 && onlyUniqueOnNewNullColumns(`${push.stdout}\n${push.stderr}`)) {
  console.log('Only warnings: unique indexes on columns added empty in this same change. Applying with --accept-data-loss.');
  push = prisma(['db', 'push', '--skip-generate', '--accept-data-loss', ...SCHEMA]);
  console.log(push.stdout);
}
if (push.status !== 0) {
  console.error(push.stderr);
  console.error('apply-schema: NOT applied. If Prisma reported data loss, this change needs a planned manual migration.');
  process.exit(1);
}
console.log('Schema applied.');
