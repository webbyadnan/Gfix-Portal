import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { motion as m } from 'framer-motion';
import { supportApi, type AiChatMessage } from '../../api/support';
import { useAuth } from '../../hooks/useAuth';
import { DUR, EASE_OUT } from '../../lib/motion';
import { ChatBubble, Composer, TypingDots } from './shared';
import { useScrollToBottom } from './supportFormat';

/**
 * Starters, shown until the first question.
 *
 * The assistant can now read the asker's own tasks, attendance, leave, review
 * and meetings, but nothing on screen says so. Left to guess, people ask "how
 * do I submit a task?" and never discover it knows theirs. These exist to
 * demonstrate the capability in one tap.
 */
const STARTERS = [
  'What are my role and permissions?',
  'Who are my team members?',
  "What's overdue for me?",
  'What are my active projects?',
];

// No dash punctuation anywhere in support copy: the same house style the
// server enforces on model output and agent replies.
function greeting(firstName?: string): string {
  const hi = firstName ? `Hi ${firstName}!` : 'Hi!';
  return `${hi} I'm the GFix portal assistant. I have full knowledge of your role, permissions, team members, projects, tasks, attendance, leave, reviews and meetings. Ask me about your work, your team, or anything in the portal.`;
}

/**
 * Path A. The transcript lives in this component's state only; it is never
 * persisted unless the user escalates, at which point the whole thing is
 * attached to the ticket as `aiChatContext`.
 */
export default function AIChat({
  onEscalate,
}: {
  onEscalate: (transcript: string) => void;
}) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<AiChatMessage[]>([]);

  const ask = useMutation({
    mutationFn: (history: AiChatMessage[]) =>
      // Only the last 20 turns go upstream; the server caps it at the same
      // number, so trimming here keeps the request from being rejected.
      supportApi.askAi(history.slice(-20)),
    onSuccess: (answer) => {
      setMessages((prev) => [...prev, { role: 'assistant', content: answer }]);
    },
    onError: () => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            "I couldn't reach the assistant just now. Please try again, or switch to Live Support below and someone from operations will help.",
        },
      ]);
    },
  });

  const send = (text: string) => {
    const next: AiChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(next);
    ask.mutate(next);
  };

  const scrollRef = useScrollToBottom(messages.length + (ask.isPending ? 1 : 0));

  const transcript = () =>
    messages.map((m) => `${m.role === 'user' ? 'User' : 'AI'}: ${m.content}`).join('\n\n');

  return (
    <div className="sw-chat">
      <div className="sw-messages" ref={scrollRef}>
        <ChatBubble mine={false} text={greeting(user?.name?.split(' ')[0])} />

        {/* Only before the first question. Once there is a conversation they
            are clutter, and the composer is the obvious way to continue. */}
        {messages.length === 0 && !ask.isPending && (
          <div className="sw-starters">
            {STARTERS.map((s, i) => (
              <m.button
                key={s}
                type="button"
                className="sw-starter"
                onClick={() => send(s)}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: DUR.med, ease: EASE_OUT, delay: 0.05 + i * 0.05 }}
                whileTap={{ scale: 0.97 }}
              >
                {s}
              </m.button>
            ))}
          </div>
        )}

        {messages.map((msg, i) => (
          <ChatBubble key={i} mine={msg.role === 'user'} text={msg.content} />
        ))}
        {ask.isPending && <TypingDots />}
      </div>

      <div className="sw-escalate">
        <button type="button" onClick={() => onEscalate(transcript())}>
          Still need help? → Live Support
        </button>
      </div>

      {/* The assistant only reads text, so attachments are ignored here. */}
      <Composer
        onSend={(text) => send(text)}
        disabled={ask.isPending}
        placeholder="Ask a question…"
      />
    </div>
  );
}
