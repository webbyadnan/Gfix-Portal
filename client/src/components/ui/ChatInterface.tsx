import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link2 } from 'lucide-react';
import './ChatInterface.css';

// ============================================================================
// TYPE DEFINITIONS
// ============================================================================

interface LoaderConfig {
  enabled: boolean;
  delay?: number;
  duration?: number;
}

interface Link {
  text: string;
}

export interface ChatMessage {
  id: string;
  sender: 'left' | 'right';
  type: 'text' | 'image' | 'text-with-links';
  content: string;
  maxWidth?: string;
  loader?: LoaderConfig;
  links?: Link[];
  authorName?: string;
  authorAvatar?: string;
}

interface Person {
  name: string;
  avatar: string;
}

interface ChatStyle {
  backgroundColor: string;
  textColor: string;
  borderColor: string;
  showBorder: boolean;
  nameColor?: string;
}

interface LinkBubbleStyle {
  backgroundColor: string;
  textColor: string;
  iconColor: string;
  borderColor: string;
}

export interface UiConfig {
  containerWidth?: number | string;
  containerHeight?: number | string;
  backgroundColor?: string;
  autoRestart?: boolean;
  restartDelay?: number;
  loader?: {
    dotColor?: string;
  };
  linkBubbles?: LinkBubbleStyle;
  leftChat?: ChatStyle;
  rightChat?: ChatStyle;
}

export interface ChatConfig {
  leftPerson: Person;
  rightPerson: Person;
  messages: ChatMessage[];
}

interface ChatComponentProps {
  config: ChatConfig;
  uiConfig?: UiConfig;
}

interface MessageLoaderProps {
  dotColor?: string;
}

interface LinkBadgeProps {
  link: Link;
  linkStyle: LinkBubbleStyle;
}

interface MessageBubbleProps {
  message: ChatMessage;
  isLeft: boolean;
  uiConfig: Required<UiConfig>;
  onContentReady?: () => void;
  isLoading: boolean;
  isVisible: boolean;
}

interface MessageWrapperProps {
  message: ChatMessage;
  config: ChatConfig;
  uiConfig: Required<UiConfig>;
  previousMessageComplete: boolean;
  onMessageComplete?: (messageId: string) => void;
  previousMessage: ChatMessage | null;
  nextMessage: ChatMessage | null;
  onVisibilityChange?: (messageId: string) => void;
  isNextVisible: boolean;
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

const hexToRgba = (hex: string, alpha: number): string => {
  if (!hex.startsWith('#')) return hex;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

// ============================================================================
// HELPER COMPONENTS
// ============================================================================

const MessageLoader = React.memo<MessageLoaderProps>(({ dotColor = '#9ca3af' }) => {
  const dotAnimation = { y: [0, -6, 0] };
  const dotTransition = (delay = 0) => ({
    duration: 0.6,
    repeat: Infinity,
    ease: "easeInOut" as const,
    delay
  });

  return (
    <motion.div
      className="ci-loader"
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
    >
      {[0, 0.15, 0.3].map((delay, i) => (
        <motion.div
          key={i}
          className="ci-loader-dot"
          style={{ backgroundColor: dotColor }}
          animate={dotAnimation}
          transition={dotTransition(delay)}
        />
      ))}
    </motion.div>
  );
});
MessageLoader.displayName = 'MessageLoader';

const LinkBadge = React.memo<LinkBadgeProps>(({ link, linkStyle }) => (
  <div
    className="ci-link-badge"
    style={{
      backgroundColor: linkStyle.backgroundColor,
      color: linkStyle.textColor,
      borderColor: linkStyle.borderColor
    }}
  >
    <Link2 size={12} color={linkStyle.iconColor} />
    <span>{link.text}</span>
  </div>
));
LinkBadge.displayName = 'LinkBadge';

// ============================================================================
// MESSAGE BUBBLE COMPONENT
// ============================================================================

const MessageBubble = React.memo<MessageBubbleProps>(({ message, isLeft, uiConfig, onContentReady, isLoading, isVisible }) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const chatStyle = isLeft ? uiConfig.leftChat! : uiConfig.rightChat!;

  useEffect(() => {
    if (isVisible && (message.type === 'text' || message.type === 'text-with-links')) {
      onContentReady?.();
    }
  }, [isVisible, message.type, onContentReady]);

  const handleImageLoad = useCallback(() => {
    setImageLoaded(true);
    onContentReady?.();
  }, [onContentReady]);

  const bubbleStyle = useMemo(() => ({
    backgroundColor: chatStyle.backgroundColor,
    color: chatStyle.textColor,
    borderColor: chatStyle.borderColor,
    borderWidth: chatStyle.showBorder ? '0.5px' : '0'
  }), [chatStyle.backgroundColor, chatStyle.textColor, chatStyle.borderColor, chatStyle.showBorder]);

  const roundedClass = isLeft ? "ci-bubble-left" : "ci-bubble-right";
  const paddingClass = message.type === 'image' ? 'ci-bubble-wrapper--image' : 'ci-bubble-wrapper--text';
  const maxWidth = message.maxWidth || '384px'; // max-w-sm approx

  return (
    <div
      className={`ci-bubble-wrapper ${roundedClass} ${paddingClass}`}
      style={{ ...bubbleStyle, maxWidth }}
    >
      <AnimatePresence mode="wait">
        {isLoading && !isVisible ? (
          <motion.div
            key="loader"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            <MessageLoader dotColor={uiConfig.loader?.dotColor} />
          </motion.div>
        ) : isVisible ? (
          <motion.div
            key="content"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            {message.type === 'text' && (
              <p className="ci-message-content" style={{ color: chatStyle.textColor }}>
                {message.content}
              </p>
            )}

            {message.type === 'image' && (
              <div className="ci-image-container">
                {!imageLoaded && (
                  <div className="ci-image-loader">
                    <MessageLoader dotColor={uiConfig.loader?.dotColor} />
                  </div>
                )}
                <img
                  src={message.content}
                  alt="Attachment"
                  className={`ci-image ${!imageLoaded ? 'hidden' : ''}`}
                  style={{ display: !imageLoaded ? 'none' : 'block' }}
                  onLoad={handleImageLoad}
                />
              </div>
            )}

            {message.type === 'text-with-links' && (
              <div>
                <p className={`ci-message-content ci-message-content--margin`} style={{ color: chatStyle.textColor }}>
                  {message.content}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                  {message.links?.map((link, index) => (
                    <LinkBadge key={index} link={link} linkStyle={uiConfig.linkBubbles!} />
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
});
MessageBubble.displayName = 'MessageBubble';

// ============================================================================
// MESSAGE WRAPPER COMPONENT
// ============================================================================

const MessageWrapper = React.memo<MessageWrapperProps>(({
  message,
  config,
  uiConfig,
  previousMessageComplete,
  onMessageComplete,
  previousMessage,
  nextMessage,
  onVisibilityChange,
  isNextVisible
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [messageCompleted, setMessageCompleted] = useState(false);

  const isLeft = message.sender === 'left';
  const person = {
    name: message.authorName || (isLeft ? config.leftPerson.name : config.rightPerson.name),
    avatar: message.authorAvatar || (isLeft ? config.leftPerson.avatar : config.rightPerson.avatar)
  };
  const chatStyle = isLeft ? uiConfig.leftChat! : uiConfig.rightChat!;

  const isContinuation = previousMessage?.sender === message.sender && previousMessage?.authorName === message.authorName;
  const nextMessageSameSender = nextMessage?.sender === message.sender && nextMessage?.authorName === message.authorName;
  const shouldShowAvatar = !nextMessageSameSender || !isNextVisible;

  useEffect(() => {
    if (!previousMessageComplete) return;

    const { loader } = message;
    const loaderDelay = 500;
    const totalDelay = loaderDelay + (loader?.duration || 1000);

    if (loader?.enabled) {
      const loaderTimeout = setTimeout(() => setIsLoading(true), loaderDelay);
      const messageTimeout = setTimeout(() => {
        setIsLoading(false);
        setIsVisible(true);
        onVisibilityChange?.(message.id);
      }, totalDelay);

      return () => {
        clearTimeout(loaderTimeout);
        clearTimeout(messageTimeout);
      };
    } else {
      const messageTimeout = setTimeout(() => {
        setIsVisible(true);
        onVisibilityChange?.(message.id);
      }, 0);
      return () => clearTimeout(messageTimeout);
    }
  }, [message, previousMessageComplete, onVisibilityChange]);

  const handleContentReady = useCallback(() => {
    if (!messageCompleted) {
      setMessageCompleted(true);
      setTimeout(() => onMessageComplete?.(message.id), 350);
    }
  }, [messageCompleted, onMessageComplete, message.id]);

  if (!isLoading && !isVisible) return null;

  return (
    <div className={`ci-message-row ${!isLeft ? 'ci-message-row--right' : ''}`}>
      <AnimatePresence mode="wait">
        {shouldShowAvatar ? (
          <motion.img
            key="avatar"
            src={person.avatar}
            alt={person.name}
            className="ci-avatar"
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0 }}
            transition={{ duration: 0.2 }}
          />
        ) : (
          <div className="ci-avatar-spacer" key="spacer" />
        )}
      </AnimatePresence>

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        style={{ display: 'flex', flexDirection: 'column', alignItems: isLeft ? 'flex-start' : 'flex-end' }}
      >
        {!isContinuation && (
          <motion.div
            className="ci-username"
            style={{ color: chatStyle.nameColor || '#582F0E' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.15, duration: 0.25 }}
          >
            {person.name}
          </motion.div>
        )}

        <MessageBubble
          message={message}
          isLeft={isLeft}
          uiConfig={uiConfig}
          onContentReady={handleContentReady}
          isLoading={isLoading}
          isVisible={isVisible}
        />
      </motion.div>
    </div>
  );
});
MessageWrapper.displayName = 'MessageWrapper';

// ============================================================================
// MAIN CHAT COMPONENT
// ============================================================================

export default function ChatComponent({ config, uiConfig = {} }: ChatComponentProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [completedMessages, setCompletedMessages] = useState<string[]>([]);
  const [visibleMessages, setVisibleMessages] = useState<string[]>([]);
  const [key, setKey] = useState(0);

  const defaultUiConfig: Required<UiConfig> = {
    containerWidth: '100%',
    containerHeight: '100%',
    backgroundColor: 'transparent',
    autoRestart: false,
    restartDelay: 3000,
    loader: { dotColor: '#9ca3af' },
    linkBubbles: {
      backgroundColor: '#f3f4f6',
      textColor: '#374151',
      iconColor: '#374151',
      borderColor: '#e5e7eb'
    },
    leftChat: {
      backgroundColor: '#ffffff',
      textColor: '#000000',
      borderColor: '#d1d1d1',
      showBorder: true,
      nameColor: '#000000'
    },
    rightChat: {
      backgroundColor: '#EDE0D4',
      textColor: '#582F0E',
      borderColor: '#d1d1d1',
      showBorder: false,
      nameColor: '#936639'
    }
  };

  const ui: Required<UiConfig> = { ...defaultUiConfig, ...uiConfig } as Required<UiConfig>;

  const handleMessageComplete = useCallback((messageId: string) => {
    setCompletedMessages(prev => {
      const newCompleted = [...prev, messageId];
      if (newCompleted.length === config.messages.length && ui.autoRestart) {
        setTimeout(() => {
          setCompletedMessages([]);
          setVisibleMessages([]);
          setKey(prevKey => prevKey + 1);
        }, ui.restartDelay);
      }
      return newCompleted;
    });
  }, [config.messages.length, ui.autoRestart, ui.restartDelay]);

  const handleVisibilityChange = useCallback((messageId: string) => {
    setVisibleMessages(prev =>
      prev.includes(messageId) ? prev : [...prev, messageId]
    );
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'end',
      inline: 'nearest'
    });
  }, []);

  useEffect(() => {
    const observer = new MutationObserver(scrollToBottom);
    if (containerRef.current) {
      observer.observe(containerRef.current, { childList: true, subtree: true });
    }
    return () => observer.disconnect();
  }, [key, scrollToBottom]);

  useEffect(() => {
    scrollToBottom();
  }, [config.messages, completedMessages, scrollToBottom]);

  const gradientBackground = useMemo(() => {
    if (ui.backgroundColor === 'transparent') return 'none';
    return `linear-gradient(to bottom, ${hexToRgba(ui.backgroundColor, 1)} 0%, ${hexToRgba(ui.backgroundColor, 0.95)} 20%, ${hexToRgba(ui.backgroundColor, 0.8)} 40%, ${hexToRgba(ui.backgroundColor, 0.4)} 70%, ${hexToRgba(ui.backgroundColor, 0)} 100%)`;
  }, [ui.backgroundColor]);

  return (
    <div
      key={key}
      className="ci-wrapper"
      style={{
        width: typeof ui.containerWidth === 'number' ? `${ui.containerWidth}px` : ui.containerWidth,
        height: typeof ui.containerHeight === 'number' ? `${ui.containerHeight}px` : ui.containerHeight,
        backgroundColor: ui.backgroundColor
      }}
    >
      <div className="ci-gradient" style={{ background: gradientBackground }} />
      <div ref={containerRef} className="ci-scroll-container">
        <div className="ci-messages-list">
          {config.messages.map((message, index) => {
            const previousMessageComplete = index === 0 || completedMessages.includes(config.messages[index - 1].id);
            const previousMessage = index > 0 ? config.messages[index - 1] : null;
            const nextMessage = index < config.messages.length - 1 ? config.messages[index + 1] : null;
            const isNextVisible = nextMessage ? visibleMessages.includes(nextMessage.id) : false;
            const isContinuation = previousMessage?.sender === message.sender;

            const spacing = index === 0 ? "0" : (isContinuation ? "6px" : "32px");

            return (
              <div key={message.id} style={{ marginTop: spacing }}>
                <MessageWrapper
                  message={message}
                  config={config}
                  uiConfig={ui}
                  previousMessageComplete={previousMessageComplete}
                  onMessageComplete={handleMessageComplete}
                  onVisibilityChange={handleVisibilityChange}
                  previousMessage={previousMessage}
                  nextMessage={nextMessage}
                  isNextVisible={isNextVisible}
                />
              </div>
            );
          })}
          <div ref={messagesEndRef} style={{ height: '32px' }} />
        </div>
      </div>
    </div>
  );
}
