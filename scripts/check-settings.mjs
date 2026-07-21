import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const rows = await prisma.systemSetting.findMany({
  where: { key: { in: ['register_mode', 'invite_code_required', 'invite_code'] } },
})
console.log(rows.map((r) => ({ key: r.key, value: r.value })))
await prisma.$disconnect()