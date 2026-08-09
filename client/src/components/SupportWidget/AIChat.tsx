import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { supportApi, type AiChatMessage } from '../../api/support';
import { ChatBubble, Composer, TypingDots } from './shared';
import { useScrollToBottom } from './supportFormat';

// No dash punctuation anywhere in support copy: the same house style the
// server enforces on model output and agent replies.
const GREETING =
  "Hi! I'm the GFix portal assistant. Ask me about tasks, attendance, reviews, projects, the leaderboard, or anything else in the portal.";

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
        <ChatBubble mine={false} text={GREETING} />
        {messages.map((m, i) => (
          <ChatBubble key={i} mine={m.role === 'user'} text={m.content} />
        ))}
        {ask.isPending && <TypingDots />}
      </div>

      <div className="sw-escalate">
        <button type="button" onClick={() => onEscalate(transcript())}>
          Still need help? → Live Support
        </button>
      </div>

      <Composer onSend={send} disabled={ask.isPending} placeholder="Ask a question…" />
    </div>
  );
}
