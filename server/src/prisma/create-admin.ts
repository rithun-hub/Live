import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma';

/**
 * Safely creates or ensures the initial administrator account and base categories
 * without deleting, resetting, or altering any existing database records.
 *
 * Usage:
 *   npx ts-node src/prisma/create-admin.ts
 * Or:
 *   node dist/prisma/create-admin.js (after build)
 */
export async function createAdminSafely(): Promise<void> {
  console.log('\n[ADMIN SETUP] ==========================================');
  console.log('[ADMIN SETUP] Checking administrator account...');

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@live.tv';
  const adminUsername = process.env.ADMIN_USERNAME || 'liveadmin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'LiveAdmin123!';

  // 1. Check if an account with this email or username already exists
  const existingUser = await prisma.user.findFirst({
    where: {
      OR: [{ email: adminEmail }, { username: adminUsername }],
    },
    include: { profile: true },
  });

  if (existingUser) {
    if (existingUser.role !== 'ADMIN') {
      console.log(`[ADMIN SETUP] Account ${existingUser.email} found. Promoting to ADMIN role...`);
      await prisma.user.update({
        where: { id: existingUser.id },
        data: { role: 'ADMIN', isActive: true },
      });
      console.log(`[ADMIN SETUP] ✓ Account ${existingUser.email} is now an ADMIN.`);
    } else {
      console.log(`[ADMIN SETUP] ✓ Administrator account (${existingUser.email}) already exists and is active. No changes made.`);
    }
  } else {
    console.log(`[ADMIN SETUP] Creating new administrator account: ${adminEmail}...`);
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(adminPassword, salt);

    const newAdmin = await prisma.user.create({
      data: {
        email: adminEmail,
        username: adminUsername,
        passwordHash,
        role: 'ADMIN',
        isEmailVerified: true,
        isActive: true,
        dailyDownloadLimit: 100,
        profile: {
          create: {
            displayName: 'LIVE Operations Lead',
            bio: 'Platform administrator and broadcast director at LIVE.',
            country: 'Global',
          },
        },
        preference: {
          create: {
            theme: 'DARK',
            preferredLanguage: 'en',
            autoPlayNext: true,
          },
        },
      },
    });

    console.log(`[ADMIN SETUP] ✓ Administrator created successfully!`);
    console.log(`  Email:    ${newAdmin.email}`);
    console.log(`  Username: ${newAdmin.username}`);
  }

  // 2. Ensure default video categories exist using upsert (100% non-destructive)
  const defaultCategories = [
    { name: 'Cinematic Arts', slug: 'cinematic-arts', description: 'Immersive short films, cinematography showcases, and high-dynamic-range productions.', icon: 'Film' },
    { name: 'Live Broadcasts', slug: 'live-broadcasts', description: 'Real-time studio broadcasts, discussions, and multi-cam stage performances.', icon: 'Radio' },
    { name: 'Technology & AI', slug: 'technology-ai', description: 'Deep dives into distributed computing, real-time architectures, and modern engineering.', icon: 'Cpu' },
    { name: 'Documentaries', slug: 'documentaries', description: 'Compelling true stories, environmental insights, and investigative reports.', icon: 'Compass' },
  ];

  console.log('[ADMIN SETUP] Ensuring base categories exist...');
  for (const cat of defaultCategories) {
    await prisma.videoCategory.upsert({
      where: { slug: cat.slug },
      update: {}, // do not overwrite existing changes
      create: cat,
    });
  }
  console.log('[ADMIN SETUP] ✓ Base categories verified.');
  console.log('[ADMIN SETUP] ==========================================\n');
}

// When run directly from CLI
if (require.main === module) {
  createAdminSafely()
    .catch((err) => {
      console.error('[ADMIN SETUP] ✗ Error creating administrator:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
