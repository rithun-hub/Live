import { execSync } from 'child_process';
import path from 'path';
import { prisma } from './prisma';
import { ENV } from './env';

const sanitizeError = (err: unknown): string => {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/(postgres(?:ql)?:\/\/)([^:\s]+):([^@\s]+)@/gi, '$1[REDACTED]:[REDACTED]@')
    .split(ENV.DATABASE_URL)
    .join('[REDACTED_DATABASE_URL]');
};

/**
 * Initializes and synchronizes database schema before Express server accepts incoming requests.
 * - Does not depend on Render Shell
 * - Does not wipe or reset database
 * - Does not execute destructive commands (--accept-data-loss or migrate reset)
 * - Safe for both PostgreSQL and SQLite
 */
export async function initDatabase(): Promise<void> {
  console.log('\n[DATABASE] ==========================================');
  console.log('[DATABASE] Initializing and validating schema...');

  const dbUrl = ENV.DATABASE_URL;
  const isPostgres = dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://');
  const schemaFileName = isPostgres ? 'schema.postgresql.prisma' : 'schema.prisma';

  // Resolve directory: in compiled dist/config/initDb.js, __dirname is dist/config, so server root is ../../
  const rootDir = path.resolve(__dirname, '../../');
  const schemaPath = path.resolve(rootDir, 'prisma', schemaFileName);

  console.log(`[DATABASE] Target Provider: ${isPostgres ? 'PostgreSQL' : 'SQLite'}`);
  console.log(`[DATABASE] Using Schema: ${schemaFileName}`);

  try {
    // 1. Synchronize schema into target database without data loss, without reset, and skip client regeneration (done at build)
    console.log('[DATABASE] Running schema synchronization (prisma db push)...');
    execSync(`npx prisma db push --skip-generate --schema="${schemaPath}"`, {
      cwd: rootDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        DATABASE_URL: dbUrl,
      },
    });
    console.log('[DATABASE] ✓ Schema synchronized successfully.');
  } catch (error) {
    console.error('[DATABASE] ✗ Failed to synchronize database schema:', sanitizeError(error));
    throw new Error(`Schema synchronization failed: ${sanitizeError(error)}`);
  }

  // 2. Verify database connection and that core tables exist
  try {
    console.log('[DATABASE] Verifying connectivity and User table...');
    const userCount = await prisma.user.count();
    console.log(`[DATABASE] ✓ Database connected. Current registered users: ${userCount}`);
  } catch (error) {
    console.error('[DATABASE] ✗ Database connectivity verification failed:', sanitizeError(error));
    throw new Error(`Database connectivity check failed: ${sanitizeError(error)}`);
  }

  console.log('[DATABASE] ==========================================\n');
}
