const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function main() {
  const [roles, perms, levels, errors, admin, settings] = await Promise.all([
    prisma.appRole.findMany({ select: { code: true, name: true } }),
    prisma.permission.count(),
    prisma.userLevel.findMany({ select: { code: true, levelName: true } }),
    prisma.providerErrorCode.count(),
    prisma.user.findUnique({
      where: { username: 'admin' },
      select: { roleCode: true, levelCode: true, emailVerified: true },
    }),
    prisma.systemSetting.count(),
  ]);

  console.log(
    JSON.stringify(
      {
        roles: roles.map((r) => r.code),
        permissionCount: perms,
        levels: levels.map((l) => l.code),
        errorCodeCount: errors,
        admin,
        systemSettingCount: settings,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());