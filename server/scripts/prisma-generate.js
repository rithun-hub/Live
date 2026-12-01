const { execSync } = require('child_process');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const dbUrl = process.env.DATABASE_URL || 'file:./dev.db';
const isPostgres = dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://');
const schemaFile = isPostgres ? 'schema.postgresql.prisma' : 'schema.prisma';
const schemaPath = path.resolve(__dirname, '../prisma', schemaFile);

console.log(`[PRISMA-GEN] Detected provider: ${isPostgres ? 'PostgreSQL' : 'SQLite'}`);
console.log(`[PRISMA-GEN] Generating Prisma Client using ${schemaFile}...`);

execSync(`npx prisma generate --schema="${schemaPath}"`, {
  cwd: path.resolve(__dirname, '..'),
  stdio: 'inherit',
  env: {
    ...process.env,
    DATABASE_URL: dbUrl,
  },
});
