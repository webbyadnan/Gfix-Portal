import { prisma } from './prisma';

export async function verifyChannelAccess(
  channelId: string,
  userId: string,
  userRole: string
): Promise<{ ok: true; displayName: string } | { ok: false; status: number; message: string }> {
  const channel = await prisma.chatChannel.findUnique({
    where: { id: channelId },
    include: {
      members: {
        include: { user: { select: { id: true, name: true } } },
      },
    },
  });

  if (!channel) return { ok: false, status: 404, message: 'Channel not found' };

  const isMember = channel.members.some((m) => m.userId === userId);

  if (!isMember) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isOM: true },
    });
    const isOM = user?.isOM ?? false;

    if ((userRole === 'CEO' || userRole === 'MD' || isOM) && (channel.type === 'DEPARTMENT' || channel.type === 'PROJECT')) {
      // CEO/MD/OM may view department and project channels
    } else {
      return { ok: false, status: 403, message: "You don't have access to this chat" };
    }
  }

  let displayName = channel.name ?? 'Unknown Channel';
  if (channel.type === 'DM') {
    const otherMember = channel.members.find((m) => m.userId !== userId);
    if (otherMember) displayName = otherMember.user.name;
    else displayName = 'Just You';
  }

  return { ok: true, displayName };
}
