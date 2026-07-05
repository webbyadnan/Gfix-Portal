import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Loader2, MessageSquare, Send } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { aiApi } from '../../api/ai';

interface AiAssistantProps {
  taskId: string;
}

export function AiAssistant({ taskId }: AiAssistantProps) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);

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
    <Card className="border-emerald-200 dark:border-emerald-900/50 shadow-sm bg-gradient-to-br from-emerald-50/50 to-teal-50/50 dark:from-emerald-950/20 dark:to-teal-950/20">
      <CardHeader className="pb-3 border-b border-emerald-100 dark:border-emerald-900/30">
        <CardTitle className="text-lg flex items-center gap-2 text-emerald-800 dark:text-emerald-400">
          <Sparkles className="w-5 h-5" />
          AI Assistant
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 space-y-6">
        
        {/* Summary Section */}
        <div className="space-y-3">
          <h4 className="text-sm font-semibold text-emerald-900 dark:text-emerald-300 flex items-center justify-between">
            Task Summary & Next Steps
            {summaryError && (
              <Button variant="ghost" size="sm" onClick={() => refetchSummary()} className="h-6 px-2 text-xs text-emerald-700">
                Retry
              </Button>
            )}
          </h4>
          
          <div className="bg-white/60 dark:bg-black/20 rounded-lg p-3 text-sm text-slate-700 dark:text-slate-300 min-h-[80px]">
            {loadingSummary ? (
              <div className="flex items-center justify-center h-full text-emerald-600 dark:text-emerald-500 py-4">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Generating summary...
              </div>
            ) : summaryError ? (
              <div className="text-red-500 dark:text-red-400 py-2">
                Failed to generate summary. Please try again.
              </div>
            ) : summaryData?.summary ? (
              <div className="prose prose-sm prose-emerald dark:prose-invert max-w-none whitespace-pre-wrap">
                {summaryData.summary}
              </div>
            ) : (
              <div className="text-slate-500 italic">No summary available.</div>
            )}
          </div>
        </div>

        {/* Q&A Section */}
        <div className="space-y-3 pt-2 border-t border-emerald-100 dark:border-emerald-900/30">
          <h4 className="text-sm font-semibold text-emerald-900 dark:text-emerald-300 flex items-center gap-1">
            <MessageSquare className="w-4 h-4" /> Ask a question about this task
          </h4>
          
          <div className="flex gap-2">
            <Textarea 
              placeholder="e.g. What is blocking this task? or What should I do next?"
              value={question}
              onChange={e => setQuestion(e.target.value)}
              className="min-h-[40px] h-10 resize-none bg-white dark:bg-slate-900 border-emerald-200 dark:border-emerald-800 focus-visible:ring-emerald-500"
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleAsk();
                }
              }}
            />
            <Button 
              onClick={handleAsk}
              disabled={asking || !question.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
            >
              {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </div>

          {answer && (
            <div className="mt-3 bg-emerald-100/50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
              {answer}
            </div>
          )}
        </div>

      </CardContent>
    </Card>
  );
}
