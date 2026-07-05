import { NotificationType } from '@prisma/client';
import { prisma } from './prisma';
import { getIO } from '../socket';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath?: string;
  entityId?: string;
}

export async function createNotification(input: CreateNotificationInput) {
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      linkPath: input.linkPath ?? null,
      entityId: input.entityId ?? null,
    },
  });

  try {
    getIO().to(`user:${input.userId}`).emit('new_notification', notification);
  } catch {
    // Socket may not be initialized in tests
  }

  return notification;
}

export async function createNotifications(inputs: CreateNotificationInput[]) {
  if (inputs.length === 0) return [];

  const notifications = await Promise.all(
    inputs.map((input) => createNotification(input))
  );
  return notifications;
}

export function roleBasePath(role: string): string {
  if (role === 'CEO' || role === 'MD') return '/ceo';
  if (role === 'LEADER') return '/leader';
  return '/team';
}
