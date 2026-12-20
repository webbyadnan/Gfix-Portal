import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Loader2, MessageSquare, Send } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { aiApi } from '../../api/ai';
import { getApiErrorMessage } from '../../lib/apiError';
import './aiAssistant.css';

interface AiAssistantProps {
  taskId: string;
}

function renderMarkdown(text: string) {
  if (!text) return null;
  
  const lines = text.split('\n');
  const renderedElements: React.ReactNode[] = [];
  
  let currentList: { type: 'ul' | 'ol'; items: React.ReactNode[] } | null = null;
  
  const parseInlineMarkdown = (inlineText: string) => {
    // Replace **text** with bold elements
    const parts = inlineText.split(/\*\*([^*]+)\*\*/g);
    return parts.map((part, index) => {
      if (index % 2 === 1) {
        return <strong key={index} className="font-semibold text-slate-900 dark:text-slate-100">{part}</strong>;
      }
      return part;
    });
  };

  const flushList = (key: number) => {
    if (!currentList) return null;
    const ListTag = currentList.type;
    const listClass = currentList.type === 'ol' 
      ? 'list-decimal pl-5 space-y-1.5 my-2.5 text-slate-700 dark:text-slate-300' 
      : 'list-disc pl-5 space-y-1.5 my-2.5 text-slate-700 dark:text-slate-300';
    const element = (
      <ListTag key={`list-${key}`} className={listClass}>
        {currentList.items}
      </ListTag>
    );
    currentList = null;
    return element;
  };

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    
    // Heading 3: ### Title
    if (trimmed.startsWith('###')) {
      if (currentList) {
        renderedElements.push(flushList(index));
      }
      const headerText = trimmed.replace(/^###\s*/, '');
      renderedElements.push(
        <h5 key={index} className="text-xs font-bold text-[#ff8a3d] dark:text-[#ff8a3d] uppercase tracking-wider mt-4 mb-2 first:mt-0 pb-1 border-b border-slate-200 dark:border-slate-800">
          {parseInlineMarkdown(headerText)}
        </h5>
      );
      return;
    }
    
    // Heading 2: ## Title
    if (trimmed.startsWith('##')) {
      if (currentList) {
        renderedElements.push(flushList(index));
      }
      const headerText = trimmed.replace(/^##\s*/, '');
      renderedElements.push(
        <h4 key={index} className="text-sm font-bold text-slate-800 dark:text-slate-100 mt-5 mb-2 first:mt-0">
          {parseInlineMarkdown(headerText)}
        </h4>
      );
      return;
    }

    // Heading 1: # Title
    if (trimmed.startsWith('#')) {
      if (currentList) {
        renderedElements.push(flushList(index));
      }
      const headerText = trimmed.replace(/^#\s*/, '');
      renderedElements.push(
        <h3 key={index} className="text-base font-extrabold text-slate-800 dark:text-slate-100 mt-6 mb-3 first:mt-0">
          {parseInlineMarkdown(headerText)}
        </h3>
      );
      return;
    }

    // Ordered list item: 1. Item or 1) Item
    const olMatch = trimmed.match(/^(\d+)[.)]\s+(.*)/);
    if (olMatch) {
      if (currentList && currentList.type !== 'ol') {
        renderedElements.push(flushList(index));
      }
      if (!currentList) {
        currentList = { type: 'ol', items: [] };
      }
      currentList.items.push(
        <li key={`li-${index}`} className="text-sm leading-relaxed">
          {parseInlineMarkdown(olMatch[2])}
        </li>
      );
      return;
    }

    // Unordered list item: * Item or - Item
    const ulMatch = trimmed.match(/^[*+-]\s+(.*)/);
    if (ulMatch) {
      if (currentList && currentList.type !== 'ul') {
        renderedElements.push(flushList(index));
      }
      if (!currentList) {
        currentList = { type: 'ul', items: [] };
      }
      currentList.items.push(
        <li key={`li-${index}`} className="text-sm leading-relaxed">
          {parseInlineMarkdown(ulMatch[1])}
        </li>
      );
      return;
    }

    // Empty line: flush list if open
    if (trimmed === '') {
      if (currentList) {
        renderedElements.push(flushList(index));
      }
      return;
    }

    // Regular paragraph
    if (currentList) {
      renderedElements.push(flushList(index));
    }
    renderedElements.push(
      <p key={index} className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 my-2">
        {parseInlineMarkdown(trimmed)}
      </p>
    );
  });

  if (currentList) {
    renderedElements.push(flushList(lines.length));
  }

  return <div className="space-y-1">{renderedElements}</div>;
}

export function AiAssistant({ taskId }: AiAssistantProps) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);

  // Auto-fetch summary when opened
  const { data: summaryData, isLoading: loadingSummary, error: summaryError, refetch: refetchSummary } = useQuery({
    queryKey: ['ai', 'summary', taskId],
    queryFn: () => aiApi.summarizeTask(taskId),
    staleTime: Infinity, // don't refetch automatically to save tokens
    retry: false
  });

  const handleAsk = async () => {
    if (!question.trim()) return;
    setAsking(true);
    setAnswer('');
    try {
      const res = await aiApi.askTaskQuestion(taskId, question);
      setAnswer(res.answer);
    } catch (err) {
      setAnswer('Sorry, I encountered an error while processing your request.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <Card className="ai-assistant-card">
      <div className="ai-assistant-card__inner">
        <CardHeader className="pb-3 border-b border-white/5">
          <CardTitle className="text-lg flex items-center gap-2">
            <Sparkles className="w-5 h-5 ai-sparkle-icon" />
            <span className="ai-title-gradient">GFix AI Assistant</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 space-y-5">
          
          {/* Summary Section */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 flex items-center justify-between">
              Task Summary & Insights
              {summaryError && (
                <Button 
                  variant="ghost" 
                  size="sm" 
                  onClick={() => refetchSummary()} 
                  className="h-6 px-2 text-xs text-[#ff8a3d] hover:bg-[#ff8a3d]/10"
                >
                  Retry
                </Button>
              )}
            </h4>
            
            <div className="ai-summary-box">
              {loadingSummary ? (
                <div className="ai-shimmer-loader">
                  <div className="ai-shimmer-line"></div>
                  <div className="ai-shimmer-line"></div>
                  <div className="ai-shimmer-line"></div>
                </div>
              ) : summaryError ? (
                <div className="text-red-500 dark:text-red-400 py-2 text-sm">
                  {getApiErrorMessage(summaryError, 'Failed to generate summary. Please try again.')}
                </div>
              ) : summaryData?.summary ? (
                <div className="flex flex-col items-center">
                  <div className={`text-sm leading-relaxed text-slate-700 dark:text-slate-300 w-full ${!isSummaryExpanded ? 'ai-summary-content--collapsed' : ''}`}>
                    {renderMarkdown(summaryData.summary)}
                  </div>
                  <button 
                    onClick={() => setIsSummaryExpanded(!isSummaryExpanded)}
                    className="mt-3 text-xs font-medium text-[#ff8a3d] hover:text-[#ea580c] dark:hover:text-[#ff8a3d] transition-colors focus:outline-none flex flex-col items-center gap-0.5"
                  >
                    <span>{isSummaryExpanded ? 'Show Less' : 'Show More'}</span>
                  </button>
                </div>
              ) : (
                <div className="text-slate-500 italic text-sm">No summary available.</div>
              )}
            </div>
          </div>

          {/* Q&A Section */}
          <div className="space-y-3 pt-3 border-t border-white/5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-400 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-[#ff8a3d]" /> Ask a question about this task
            </h4>
            
            <div className="ai-input-wrapper">
              <div className="fw fw--fill fw--surface2">
                <textarea 
                  placeholder="Ask GFix AI something about this task..."
                  value={question}
                  onChange={e => setQuestion(e.target.value)}
                  className="ai-textarea"
                  rows={1}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAsk();
                    }
                  }}
                />
              </div>
              <button 
                onClick={handleAsk}
                disabled={asking || !question.trim()}
                className="ai-send-btn"
                title="Send"
              >
                {asking ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {answer && (
              <div className="ai-answer-bubble">
                {renderMarkdown(answer)}
              </div>
            )}
          </div>

        </CardContent>
      </div>
    </Card>
  );
}
