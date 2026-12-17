import { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GModal } from '../ui/GModal';
import { useToast } from '../ui/Toast';
import {
  slackApi,
  type SlackEventToggles,
  type SlackSettingsResponse,
} from '../../api/slack';
import {
  Send,
  Check,
  Loader2,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';

interface SlackSettingsModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const EVENT_LABELS: Record<keyof SlackEventToggles, { label: string; desc: string; emoji: string }> = {
  tasks: {
    label: 'Tasks',
    desc: 'When tasks are created, assigned, or status updated',
    emoji: '📌',
  },
  projects: {
    label: 'Projects',
    desc: 'When new projects are created or milestones completed',
    emoji: '🚀',
  },
  announcements: {
    label: 'Announcements',
    desc: 'Company-wide broadcasts & important updates',
    emoji: '📢',
  },
  leaves: {
    label: 'Leave Requests',
    desc: 'Staff leave submissions, approvals, and rejections',
    emoji: '🏖️',
  },
  support: {
    label: 'Support Tickets',
    desc: 'New customer support tickets & urgent inquiries',
    emoji: '🎫',
  },
  serviceRequests: {
    label: 'Service Requests',
    desc: 'Cross-department assistance requests',
    emoji: '🔄',
  },
};

export function SlackSettingsModal({ open, onClose, onSaved }: SlackSettingsModalProps) {
  const toast = useToast();
  const qc = useQueryClient();

  const { data: settings, isLoading } = useQuery<SlackSettingsResponse>({
    queryKey: ['slack-settings'],
    queryFn: slackApi.getSettings,
    enabled: open,
  });

  const [enabled, setEnabled] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [botToken, setBotToken] = useState('');
  const [defaultChannel, setDefaultChannel] = useState('');
  const [events, setEvents] = useState<SlackEventToggles>({
    tasks: true,
    projects: true,
    announcements: true,
    leaves: true,
    support: true,
    serviceRequests: true,
  });

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (settings) {
      setEnabled(settings.enabled);
      setWebhookUrl(settings.webhookUrl || '');
      setBotToken(settings.botToken || '');
      setDefaultChannel(settings.defaultChannel || '');
      if (settings.events) {
        setEvents(settings.events);
      }
    }
  }, [settings]);

  const handleToggleEvent = (key: keyof SlackEventToggles) => {
    setEvents((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await slackApi.updateSettings({
        enabled,
        webhookUrl: webhookUrl.trim(),
        botToken: botToken.trim(),
        defaultChannel: defaultChannel.trim(),
        events,
      });
      toast.success('Slack integration settings saved!');
      qc.invalidateQueries({ queryKey: ['slack-settings'] });
      if (onSaved) onSaved();
      onClose();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save Slack settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (!webhookUrl.trim() && !botToken.trim()) {
      toast.error('Please enter a Slack Webhook URL or Bot Token first.');
      return;
    }

    try {
      setTesting(true);
      const res = await slackApi.testConnection({
        webhookUrl: webhookUrl.trim(),
        botToken: botToken.trim(),
        channel: defaultChannel.trim() || undefined,
      });
      toast.success(res.message || 'Test message sent to Slack successfully!');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to send test message to Slack. Check your URL/token.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <GModal
      open={open}
      onClose={onClose}
      title="Slack Integration Settings"
      maxWidth={540}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="btn btn--ghost text-xs h-9 px-4"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || isLoading}
            className="btn btn--primary text-xs h-9 px-4 flex items-center gap-1.5"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
            Save Configuration
          </button>
        </>
      }
    >
      {isLoading ? (
        <div className="flex items-center justify-center py-12 text-[var(--text-tertiary)]">
          <Loader2 size={24} className="animate-spin" />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Main Enable / Disable Toggle */}
          <div className="flex items-center justify-between p-3.5 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                Enable Slack Broadcasts
              </span>
              <span className="text-[11px] text-[var(--text-tertiary)]">
                Stream operations, task alerts, and announcements to Slack
              </span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-[var(--border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--accent)]"></div>
            </label>
          </div>

          {/* Webhook Configuration */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                Slack Incoming Webhook URL
              </label>
              <a
                href="https://api.slack.com/messaging/webhooks"
                target="_blank"
                rel="noreferrer"
                className="text-[11px] text-[var(--accent)] hover:underline flex items-center gap-1"
              >
                Create Webhook <ExternalLink size={10} />
              </a>
            </div>
            <div className="fw fw--sm">
              <input
                type="password"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hooks.slack.com/services/T00/B00/XXXXX"
                className="input text-xs font-mono bg-[var(--bg-base)]"
              />
            </div>
            <p className="text-[10px] text-[var(--text-tertiary)] leading-relaxed">
              Create an <strong>Incoming Webhook</strong> in your Slack workspace and paste the URL above. All chosen notification events will stream directly to that channel.
            </p>
          </div>

          {/* Optional Bot Token / Channel */}
          <div className="p-3.5 bg-[var(--bg-surface-2)]/60 border border-[var(--border)] rounded-xl flex flex-col gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <ShieldCheck size={14} className="text-[var(--accent)]" />
              <span>Advanced: Bot Token & Channel (Optional)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase">
                  Bot User OAuth Token
                </label>
                <div className="fw fw--sm" style={{ '--dl': '-2s' } as React.CSSProperties}>
                  <input
                    type="password"
                    value={botToken}
                    onChange={(e) => setBotToken(e.target.value)}
                    placeholder="xoxb-your-token"
                    className="input text-xs font-mono bg-[var(--bg-base)]"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase">
                  Default Channel ID
                </label>
                <div className="fw fw--sm" style={{ '--dl': '-4s' } as React.CSSProperties}>
                  <input
                    type="text"
                    value={defaultChannel}
                    onChange={(e) => setDefaultChannel(e.target.value)}
                    placeholder="#portal-alerts or C0123456"
                    className="input text-xs bg-[var(--bg-base)]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Test Button */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[var(--text-tertiary)]">
              Verify your connection before saving
            </span>
            <button
              type="button"
              onClick={handleTest}
              disabled={testing || (!webhookUrl.trim() && !botToken.trim())}
              className="btn btn--secondary text-xs h-8 px-3 flex items-center gap-1.5 disabled:opacity-40"
            >
              {testing ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
              Send Test Message
            </button>
          </div>

          <hr className="border-[var(--border)]" />

          {/* Event Triggers Checklist */}
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
              Event Broadcast Triggers
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {(Object.keys(EVENT_LABELS) as Array<keyof SlackEventToggles>).map((key) => {
                const info = EVENT_LABELS[key];
                const isChecked = events[key];
                return (
                  <div
                    key={key}
                    onClick={() => handleToggleEvent(key)}
                    className={`p-2.5 rounded-lg border cursor-pointer transition-all flex items-start gap-2.5 select-none ${
                      isChecked
                        ? 'bg-[var(--accent)]/5 border-[var(--accent)]/40 text-[var(--text-primary)]'
                        : 'bg-[var(--bg-base)] border-[var(--border)] text-[var(--text-tertiary)] opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}} // handled by parent div
                      className="mt-0.5 rounded border-[var(--border)] text-[var(--accent)] focus:ring-0 cursor-pointer"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold flex items-center gap-1.5 text-[var(--text-primary)]">
                        <span>{info.emoji}</span> {info.label}
                      </span>
                      <span className="text-[10px] text-[var(--text-tertiary)] leading-tight mt-0.5">
                        {info.desc}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </GModal>
  );
}
