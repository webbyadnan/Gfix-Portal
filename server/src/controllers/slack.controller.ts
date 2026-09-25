import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getSlackConfig, saveSlackConfig, sendTestSlackMessage, SlackConfig } from '../lib/slack';
import { logger } from '../lib/logger';

// Mask sensitive URLs and tokens for safe display in UI
function maskSecret(secret?: string): string {
  if (!secret) return '';
  if (secret.length <= 8) return '********';
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

// GET /api/ceo/settings/slack
export async function getSlackSettings(req: AuthRequest, res: Response): Promise<void> {
  try {
    const config = await getSlackConfig();
    res.json({
      enabled: config.enabled,
      webhookUrl: config.webhookUrl,
      maskedWebhookUrl: maskSecret(config.webhookUrl),
      hasWebhook: Boolean(config.webhookUrl),
      botToken: config.botToken,
      hasBotToken: Boolean(config.botToken),
      defaultChannel: config.defaultChannel,
      events: config.events,
    });
  } catch (err) {
    logger.error({ err }, '[slack/getSlackSettings]');
    res.status(500).json({ message: 'Failed to fetch Slack settings' });
  }
}

// POST /api/ceo/settings/slack
export async function updateSlackSettings(req: AuthRequest, res: Response): Promise<void> {
  try {
    const body = req.body as Partial<SlackConfig>;
    const saved = await saveSlackConfig(body);
    res.json({
      success: true,
      message: 'Slack settings updated successfully',
      config: {
        enabled: saved.enabled,
        hasWebhook: Boolean(saved.webhookUrl),
        hasBotToken: Boolean(saved.botToken),
        defaultChannel: saved.defaultChannel,
        events: saved.events,
      },
    });
  } catch (err) {
    logger.error({ err }, '[slack/updateSlackSettings]');
    res.status(500).json({ message: 'Failed to save Slack settings' });
  }
}

// POST /api/ceo/settings/slack/test
export async function testSlackConnection(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { webhookUrl, botToken, channel } = req.body as {
      webhookUrl?: string;
      botToken?: string;
      channel?: string;
    };

    let targetWebhook = webhookUrl;
    let targetBotToken = botToken;
    let targetChannel = channel;

    // Fallback to saved config if not provided in test payload
    if (!targetWebhook && !targetBotToken) {
      const config = await getSlackConfig();
      targetWebhook = config.webhookUrl;
      targetBotToken = config.botToken;
      targetChannel = targetChannel || config.defaultChannel;
    }

    if (!targetWebhook && !targetBotToken) {
      res.status(400).json({
        success: false,
        message: 'No Webhook URL or Bot Token provided to test.',
      });
      return;
    }

    const result = await sendTestSlackMessage(targetWebhook || '', targetBotToken, targetChannel);
    if (result.success) {
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  } catch (err) {
    logger.error({ err }, '[slack/testSlackConnection]');
    res.status(500).json({ success: false, message: 'Internal error testing Slack connection' });
  }
}
