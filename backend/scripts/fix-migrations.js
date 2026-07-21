const { PrismaClient } = require('@prisma/client');

const p = new PrismaClient();

async function main() {
  // 清理失败残留行（同一 migration 既有 failed 又有 applied）
  const deleted = await p.$executeRawUnsafe(`
    DELETE FROM _prisma_migrations
    WHERE finished_at IS NULL
  `);
  console.log('deleted unfinished migration rows:', deleted);

  const migrations = await p.$queryRawUnsafe(
    'SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY started_at',
  );
  for (const m of migrations) {
    console.log('OK', m.migration_name);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await p.$disconnect();
  });