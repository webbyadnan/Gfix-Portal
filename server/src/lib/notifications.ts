import { NotificationType } from '@prisma/client';
import { prisma } from './prisma';
import { getIO } from '../socket';
import { sendPushToUser } from './webpush';
import { sendSlackNotification, SlackEventToggles } from './slack';

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  linkPath?: string;
  entityId?: string;
  skipSlack?: boolean;
}

function mapNotificationTypeToSlackEvent(type: NotificationType): keyof SlackEventToggles | null {
  switch (type) {
    case 'TASK_ASSIGNED':
      return 'tasks';
    case 'ANNOUNCEMENT':
      return 'announcements';
    case 'SUPPORT_TICKET':
      return 'support';
    case 'SUPPORT_MESSAGE':
      return 'support';
    default:
      return null;
  }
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

  // Web push — reaches the user even when the app is fully closed. Fire-and-forget
  // so a slow/failed push never blocks or breaks notification creation.
  sendPushToUser(input.userId, {
    title: input.title,
    body: input.body,
    url: input.linkPath ?? '/',
    tag: notification.id,
  }).catch(() => {});

  // Slack notification — fire-and-forget
  if (!input.skipSlack) {
    const slackEvent = mapNotificationTypeToSlackEvent(input.type);
    if (slackEvent) {
      sendSlackNotification({
        event: slackEvent,
        title: input.title,
        body: input.body,
        linkPath: input.linkPath,
      }).catch(() => {});
    }
  }

  return notification;
}

export async function createNotifications(inputs: CreateNotificationInput[]) {
  if (inputs.length === 0) return [];

  // For bulk notifications (e.g. company announcement to 50 users), send only 1 Slack message
  const first = inputs[0];
  const isBulkSameType = inputs.every((i) => i.type === first.type);
  let handledBulkSlack = false;

  if (isBulkSameType) {
    const slackEvent = mapNotificationTypeToSlackEvent(first.type);
    if (slackEvent) {
      sendSlackNotification({
        event: slackEvent,
        title: first.title,
        body: first.body,
        linkPath: first.linkPath,
      }).catch(() => {});
      handledBulkSlack = true;
    }
  }

  const notifications = await Promise.all(
    inputs.map((input) =>
      createNotification({
        ...input,
        skipSlack: handledBulkSlack || input.skipSlack,
      })
    )
  );
  return notifications;
}

export function roleBasePath(role: string): string {
  if (role === 'CEO' || role === 'MD') return '/ceo';
  if (role === 'LEADER') return '/leader';
  return '/team';
}
