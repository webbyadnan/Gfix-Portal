import { prisma } from './prisma';

export async function computeUnreadCount(
  channelId: string,
  userId: string,
  lastReadAt: Date | null
): Promise<number> {
  return prisma.chatMessage.count({
    where: {
      channelId,
      authorId: { not: userId },
      ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
    },
  });
}

export async function ensureChannelMembership(channelId: string, userId: string) {
  const existing = await prisma.chatMember.findUnique({
    where: { channelId_userId: { channelId, userId } },
  });
  if (!existing) {
    await prisma.chatMember.create({ data: { channelId, userId } });
  }
}
