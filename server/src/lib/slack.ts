import { prisma } from './prisma';
import { logger } from './logger';

export interface SlackEventToggles {
  tasks: boolean;
  projects: boolean;
  announcements: boolean;
  leaves: boolean;
  support: boolean;
  serviceRequests: boolean;
}

export interface SlackConfig {
  enabled: boolean;
  webhookUrl: string;
  botToken?: string;
  defaultChannel?: string;
  events: SlackEventToggles;
}

export const DEFAULT_SLACK_EVENTS: SlackEventToggles = {
  tasks: true,
  projects: true,
  announcements: true,
  leaves: true,
  support: true,
  serviceRequests: true,
};

const DEFAULT_SLACK_CONFIG: SlackConfig = {
  enabled: false,
  webhookUrl: '',
  botToken: '',
  defaultChannel: '',
  events: DEFAULT_SLACK_EVENTS,
};

const SLACK_SETTING_KEY = 'slack_integration';

// In-memory cache for fast lookup without querying DB on every single notification
let cachedConfig: SlackConfig | null = null;
let lastCacheTime = 0;
const CACHE_TTL_MS = 60 * 1000; // 1 minute

export async function getSlackConfig(): Promise<SlackConfig> {
  const now = Date.now();
  if (cachedConfig && now - lastCacheTime < CACHE_TTL_MS) {
    return cachedConfig;
  }

  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { key: SLACK_SETTING_KEY },
    });

    if (setting?.value) {
      const parsed = JSON.parse(setting.value);
      cachedConfig = {
        enabled: Boolean(parsed.enabled),
        webhookUrl: parsed.webhookUrl || process.env.SLACK_WEBHOOK_URL || '',
        botToken: parsed.botToken || process.env.SLACK_BOT_TOKEN || '',
        defaultChannel: parsed.defaultChannel || process.env.SLACK_DEFAULT_CHANNEL || '',
        events: {
          ...DEFAULT_SLACK_EVENTS,
          ...(parsed.events || {}),
        },
      };
    } else {
      // Fallback to environment variables if no DB setting
      const envWebhook = process.env.SLACK_WEBHOOK_URL || '';
      cachedConfig = {
        ...DEFAULT_SLACK_CONFIG,
        enabled: Boolean(envWebhook),
        webhookUrl: envWebhook,
        botToken: process.env.SLACK_BOT_TOKEN || '',
        defaultChannel: process.env.SLACK_DEFAULT_CHANNEL || '',
      };
    }
  } catch (err) {
    logger.error({ err }, '[slack/getSlackConfig] Error loading config');
    cachedConfig = { ...DEFAULT_SLACK_CONFIG };
  }

  lastCacheTime = now;
  return cachedConfig;
}

export async function saveSlackConfig(config: Partial<SlackConfig>): Promise<SlackConfig> {
  const current = await getSlackConfig();
  const updated: SlackConfig = {
    enabled: config.enabled !== undefined ? config.enabled : current.enabled,
    webhookUrl: config.webhookUrl !== undefined ? config.webhookUrl.trim() : current.webhookUrl,
    botToken: config.botToken !== undefined ? config.botToken.trim() : current.botToken,
    defaultChannel: config.defaultChannel !== undefined ? config.defaultChannel.trim() : current.defaultChannel,
    events: {
      ...current.events,
      ...(config.events || {}),
    },
  };

  await prisma.systemSetting.upsert({
    where: { key: SLACK_SETTING_KEY },
    update: { value: JSON.stringify(updated) },
    create: { key: SLACK_SETTING_KEY, value: JSON.stringify(updated) },
  });

  cachedConfig = updated;
  lastCacheTime = Date.now();
  return updated;
}

export interface SendSlackNotificationInput {
  event: keyof SlackEventToggles;
  title: string;
  body: string;
  linkPath?: string;
  fields?: Array<{ label: string; value: string }>;
  color?: string; // hex color for sidebar (e.g. #3b82f6)
  channel?: string; // custom channel override if using botToken
}

const EVENT_EMOJIS: Record<keyof SlackEventToggles, string> = {
  tasks: '📌',
  projects: '🚀',
  announcements: '📢',
  leaves: '🏖️',
  support: '🎫',
  serviceRequests: '🔄',
};

const DEFAULT_EVENT_COLORS: Record<keyof SlackEventToggles, string> = {
  tasks: '#3b82f6', // Blue
  projects: '#8b5cf6', // Violet
  announcements: '#f59e0b', // Amber
  leaves: '#10b981', // Emerald
  support: '#ef4444', // Red
  serviceRequests: '#06b6d4', // Cyan
};

/**
 * Sends a formatted Slack notification asynchronously.
 * Never throws an exception to ensure portal reliability.
 */
export async function sendSlackNotification(input: SendSlackNotificationInput): Promise<boolean> {
  try {
    const config = await getSlackConfig();
    if (!config.enabled || !config.events[input.event]) {
      return false;
    }

    if (!config.webhookUrl && !config.botToken) {
      return false;
    }

    const appUrl = (process.env.CLIENT_URL || 'https://www.gfixdigital.com').replace(/\/$/, '');
    const fullUrl = input.linkPath
      ? input.linkPath.startsWith('http')
        ? input.linkPath
        : `${appUrl}${input.linkPath.startsWith('/') ? '' : '/'}${input.linkPath}`
      : appUrl;

    const emoji = EVENT_EMOJIS[input.event] || '🔔';
    const color = input.color || DEFAULT_EVENT_COLORS[input.event] || '#6366f1';

    // Format rich Slack attachment with Block Kit blocks
    const payload = {
      text: `${emoji} *${input.title}* - ${input.body}`,
      attachments: [
        {
          color,
          blocks: [
            {
              type: 'header',
              text: {
                type: 'plain_text',
                text: `${emoji} ${input.title}`.slice(0, 150),
                emoji: true,
              },
            },
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: input.body,
              },
            },
            ...(input.fields && input.fields.length > 0
              ? [
                  {
                    type: 'section',
                    fields: input.fields.map((f) => ({
                      type: 'mrkdwn',
                      text: `*${f.label}:*\n${f.value}`,
                    })),
                  },
                ]
              : []),
            {
              type: 'actions',
              elements: [
                {
                  type: 'button',
                  text: {
                    type: 'plain_text',
                    text: 'View in Portal ↗',
                    emoji: true,
                  },
                  url: fullUrl,
                  style: 'primary',
                },
              ],
            },
            {
              type: 'context',
              elements: [
                {
                  type: 'mrkdwn',
                  text: `*GFix Portal* • <!date^${Math.floor(Date.now() / 1000)}^{date_num} {time_secs}|${new Date().toISOString()}>`,
                },
              ],
            },
          ],
        },
      ],
    };

    return await postToSlack(payload, config, input.channel);
  } catch (err) {
    logger.error({ err, event: input.event }, '[slack/sendSlackNotification] Failed to send slack message');
    return false;
  }
}

/**
 * Low-level dispatch to Slack Webhook or Slack Web API chat.postMessage
 */
async function postToSlack(payload: any, config: SlackConfig, channelOverride?: string): Promise<boolean> {
  const targetChannel = channelOverride || config.defaultChannel;

  // Method A: Slack Bot Token with channel
  if (config.botToken && targetChannel) {
    try {
      const res = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.botToken}`,
        },
        body: JSON.stringify({
          channel: targetChannel,
          ...payload,
        }),
      });

      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!data.ok) {
        logger.warn({ error: data.error }, '[slack/postToSlack] Bot API failed, trying webhook fallback');
      } else {
        return true;
      }
    } catch (botErr) {
      logger.error({ botErr }, '[slack/postToSlack] Bot API network error');
    }
  }

  // Method B: Incoming Webhook
  if (config.webhookUrl) {
    try {
      const res = await fetch(config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text();
        logger.error({ status: res.status, text }, '[slack/postToSlack] Webhook returned error');
        return false;
      }
      return true;
    } catch (webhookErr) {
      logger.error({ webhookErr }, '[slack/postToSlack] Webhook network error');
      return false;
    }
  }

  return false;
}

/**
 * Sends a test message to verify Slack configuration.
 */
export async function sendTestSlackMessage(webhookUrl: string, botToken?: string, channel?: string): Promise<{ success: boolean; message: string }> {
  if (!webhookUrl && !botToken) {
    return { success: false, message: 'Please provide a Webhook URL or Bot Token.' };
  }

  const testConfig: SlackConfig = {
    enabled: true,
    webhookUrl: webhookUrl.trim(),
    botToken: botToken?.trim() || '',
    defaultChannel: channel?.trim() || '',
    events: DEFAULT_SLACK_EVENTS,
  };

  const payload = {
    text: '⚡ *GFix Portal Slack Connection Test*',
    attachments: [
      {
        color: '#10b981',
        blocks: [
          {
            type: 'header',
            text: {
              type: 'plain_text',
              text: '🚀 Slack Connected Successfully!',
              emoji: true,
            },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: 'This is a test message from your *GFix Portal*. Real-time operations, tasks, announcements, and alerts will now stream into this channel.',
            },
          },
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: `Tested by Administrator at ${new Date().toLocaleString()}`,
              },
            ],
          },
        ],
      },
    ],
  };

  const ok = await postToSlack(payload, testConfig, channel);
  if (ok) {
    return { success: true, message: 'Test message sent successfully to Slack!' };
  } else {
    return { success: false, message: 'Failed to send test message. Check that the Webhook URL or Bot Token is valid.' };
  }
}
