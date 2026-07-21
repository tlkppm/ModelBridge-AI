const { PrismaClient } = require('@prisma/client');

const p = new PrismaClient();

async function main() {
  const cols = await p.$queryRawUnsafe('PRAGMA table_info(users)');
  console.log(
    'has stripeCustomerId:',
    cols.some((c) => c.name === 'stripeCustomerId'),
  );

  const tables = await p.$queryRawUnsafe(
    "SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'workspace%' OR name = 'billing_subscriptions') ORDER BY name",
  );
  console.log(
    'portal tables:',
    tables.map((t) => t.name).join(', ') || '(none)',
  );

  const planCols = await p.$queryRawUnsafe('PRAGMA table_info(plans)');
  console.log(
    'planType present:',
    planCols.some((c) => c.name === 'planType'),
  );

  const migrations = await p.$queryRawUnsafe(
    'SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at',
  );
  for (const m of migrations) {
    const ok = m.finished_at && !m.rolled_back_at ? 'OK' : 'PENDING/FAIL';
    console.log(` ${ok} ${m.migration_name}`);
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