import { linkify } from '../../lib/linkify';
import React, { useState } from 'react';
import { Smile, MessageSquare, CornerDownRight, X, Loader2, Send, Edit2, Trash2 } from 'lucide-react';
import VoiceNoteRecorder from '../ui/VoiceNoteRecorder';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface CommentAuthor {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

interface CommentData {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string | Date;
  author?: CommentAuthor;
  replyToId?: string | null;
  reactions?: any;
  editedAt?: string | Date | null;
}

interface CommentThreadProps {
  comments: any[];
  currentUserId: string;
  onSubmitComment: (body: string, replyToId?: string) => any;
  onToggleReaction: (commentId: string, emoji: string) => any;
  onEditComment?: (commentId: string, body: string) => any;
  onDeleteComment?: (commentId: string) => any;
  isSubmitting: boolean;
}

const EMOJIS = ['👍', '❤️', '😄', '🎉', '🚀'];

export function CommentThread({
  comments,
  currentUserId,
  onSubmitComment,
  onToggleReaction,
  onEditComment,
  onDeleteComment,
  isSubmitting
}: CommentThreadProps) {
  const [commentBody, setCommentBody] = useState('');
  const [replyTo, setReplyTo] = useState<CommentData | null>(null);
  const [showEmojiPickerFor, setShowEmojiPickerFor] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const getInitials = (name?: string) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  const formatDate = (dateStr: string | Date | undefined) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return '';
    }
  };

  const handleSubmit = () => {
    const body = commentBody.trim();
    if (!body) return;
    // Fire-and-forget: clear the input immediately so the user feels instant
    // feedback; the mutation's own onError handles failures via toast.
    const replyId = replyTo?.id;
    setCommentBody('');
    setReplyTo(null);
    Promise.resolve(onSubmitComment(body, replyId)).catch((err) => {
      console.error(err);
    });
  };

  // Group comments into map for fast lookup
  const commentMap = new Map<string, CommentData>();
  comments.forEach((c) => commentMap.set(c.id, c));

  // Top level comments (either no replyToId, or the parent comment doesn't exist in comments array anymore)
  const topLevelComments = comments.filter((c) => !c.replyToId || !commentMap.has(c.replyToId));
  
  // Child comments grouped by their parent ID
  const repliesMap = new Map<string, CommentData[]>();
  comments.forEach((c) => {
    if (c.replyToId) {
      const parentId = c.replyToId;
      const list = repliesMap.get(parentId) || [];
      list.push(c);
      repliesMap.set(parentId, list);
    }
  });

  const renderComment = (c: CommentData, isReply = false) => {
    const reactions = c.reactions || {};
    const hasReactions = Object.keys(reactions).length > 0;
    
    return (
      <div key={c.id} className={`flex gap-2.5 sm:gap-3 group relative ${isReply ? 'pl-4 sm:pl-8 border-l-2 border-slate-100 dark:border-slate-800/60 mt-3.5' : 'mt-5 first:mt-0'}`}>
        {/* Avatar */}
        <div className="flex-shrink-0">
          {c.author?.avatarUrl ? (
            <img 
              src={c.author.avatarUrl} 
              alt={c.author.name} 
              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-800"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
              {getInitials(c.author?.name)}
            </div>
          )}
        </div>

        {/* Bubble & details */}
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {c.author?.name ?? 'Unknown'}
            </span>
            <span className="text-[10px] text-slate-400 dark:text-slate-500">
              {formatDate(c.createdAt)}
              {c.editedAt && ' (edited)'}
            </span>
          </div>

          <div className="bg-slate-50/50 dark:bg-slate-900/30 rounded-xl p-3 border border-slate-100/50 dark:border-slate-800/40">
            {editingCommentId === c.id ? (
              <div className="space-y-2">
                <div className="fw">
                  <textarea
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    className="w-full text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded p-2 focus:ring-1 focus:ring-accent outline-none resize-none"
                    rows={2}
                  />
                </div>
                <div className="flex gap-2 justify-end">
                  <button 
                    onClick={() => setEditingCommentId(null)}
                    className="text-xs px-2 py-1 text-slate-500 hover:text-slate-700"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={() => {
                      if (editBody.trim() && onEditComment) {
                        onEditComment(c.id, editBody.trim());
                      }
                      setEditingCommentId(null);
                    }}
                    className="text-xs px-2 py-1 bg-brand text-white rounded"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <div>
                {c.body.includes('[voice-note:') ? (
                  (() => {
                    const match = c.body.match(/\[voice-note:(https?:\/\/[^\]]+)\]/);
                    const audioUrl = match ? match[1] : null;
                    const textWithoutAudio = c.body.replace(/\[voice-note:[^\]]+\]/, '').trim();
                    return (
                      <div>
                        {audioUrl && (
                          <div className="my-1">
                            <audio controls src={audioUrl} style={{ height: 32, width: '100%', maxWidth: 260 }} />
                          </div>
                        )}
                        {textWithoutAudio && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                            {linkify(textWithoutAudio)}
                          </p>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                    {linkify(c.body)}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Action row & Reactions */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px]">
            {/* Render reaction badges */}
            {hasReactions && (
              <div className="flex items-center gap-1">
                {Object.entries(reactions).map(([emoji, userIds]) => {
                  const userIdsList = Array.isArray(userIds) ? userIds : [];
                  const hasReacted = userIdsList.includes(currentUserId);
                  return (
                    <button
                      key={emoji}
                      onClick={() => onToggleReaction(c.id, emoji)}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[10px] transition-all ${
                        hasReacted 
                          ? 'bg-[#ff8a3d]/10 border-[#ff8a3d] text-[#ff8a3d]' 
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{emoji}</span>
                      <span className="font-semibold">{userIdsList.length}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Quick action buttons */}
            <div className="flex items-center gap-2 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
              {/* Add Reaction Button */}
              <div className="relative">
                <button
                  onClick={() => setShowEmojiPickerFor(showEmojiPickerFor === c.id ? null : c.id)}
                  className="flex items-center gap-0.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors p-0.5"
                  title="React"
                >
                  <Smile size={12} />
                  <span>React</span>
                </button>

                {showEmojiPickerFor === c.id && (
                  <>
                    {/* Backdrop */}
                    <div 
                      className="fixed inset-0 z-40" 
                      onClick={() => setShowEmojiPickerFor(null)}
                    />
                    {/* Picker box */}
                    <div className="absolute left-0 bottom-full mb-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 shadow-lg flex gap-1 z-50 animate-in fade-in slide-in-from-bottom-1 duration-150">
                      {EMOJIS.map((emoji) => {
                        const userIds = Array.isArray(reactions[emoji]) ? reactions[emoji] : [];
                        const hasReacted = userIds.includes(currentUserId);
                        return (
                          <button
                            key={emoji}
                            onClick={() => {
                              onToggleReaction(c.id, emoji);
                              setShowEmojiPickerFor(null);
                            }}
                            className={`w-6 h-6 flex items-center justify-center rounded text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                              hasReacted ? 'bg-[#ff8a3d]/10' : ''
                            }`}
                          >
                            {emoji}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Reply Button */}
              {!isReply && (
                <button
                  onClick={() => setReplyTo(c)}
                  className="flex items-center gap-0.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors p-0.5"
                  title="Reply"
                >
                  <MessageSquare size={12} />
                  <span>Reply</span>
                </button>
              )}

              {/* Edit / Delete Buttons */}
              {c.authorId === currentUserId && (
                <>
                  <button
                    onClick={() => { setEditingCommentId(c.id); setEditBody(c.body); }}
                    className="flex items-center gap-0.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors p-0.5"
                    title="Edit"
                  >
                    <Edit2 size={12} />
                    <span>Edit</span>
                  </button>
                  <button
                    onClick={() => {
                      if (onDeleteComment) setDeleteTargetId(c.id);
                    }}
                    className="flex items-center gap-0.5 text-slate-500 hover:text-red-500 transition-colors p-0.5"
                    title="Delete"
                  >
                    <Trash2 size={12} />
                    <span>Delete</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Render child comments recursively (limit to 1 level of visual nesting) */}
          {!isReply && (
            <div className="space-y-1">
              {repliesMap.get(c.id)?.map((reply) => renderComment(reply, true))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
    <div className="space-y-4">
      {/* Comments List */}
      <div className="max-h-[380px] overflow-y-auto pr-1">
        {topLevelComments.length > 0 ? (
          <div className="divide-y divide-slate-100/50 dark:divide-slate-800/40">
            {topLevelComments.map((c) => renderComment(c))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 dark:text-slate-500 italic py-2">No comments yet.</p>
        )}
      </div>

      {/* Input area */}
      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/60">
        {replyTo && (
          <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800 text-xs">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <CornerDownRight size={12} />
              Replying to <strong className="text-slate-700 dark:text-slate-300">{replyTo.author?.name}</strong>
            </span>
            <button 
              onClick={() => setReplyTo(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X size={13} />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2 relative">
          <div className="fw fw--fill">
            <textarea
              placeholder={replyTo ? "Write a reply…" : "Add a comment…"}
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              rows={2}
              className="w-full text-xs bg-slate-50/50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 pr-20 outline-none resize-none transition-all dark:text-slate-200"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />
          </div>
          <div className="absolute right-2 bottom-2 flex items-center gap-1.5">
            <VoiceNoteRecorder
              onSend={(att) => {
                onSubmitComment(`[voice-note:${att.url}]`, replyTo?.id);
                setReplyTo(null);
              }}
              disabled={isSubmitting}
            />
            <button
              onClick={handleSubmit}
              disabled={!commentBody.trim() || isSubmitting}
              className="p-1.5 rounded-md bg-[#ff8a3d] text-white disabled:opacity-40 hover:bg-[#e0752d] transition-colors"
            >
              {isSubmitting ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Send size={13} />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>

    <ConfirmDialog
      open={!!deleteTargetId}
      title="Delete Comment"
      message="Delete this comment?"
      confirmLabel="Delete"
      onConfirm={() => {
        if (deleteTargetId && onDeleteComment) onDeleteComment(deleteTargetId);
        setDeleteTargetId(null);
      }}
      onCancel={() => setDeleteTargetId(null)}
    />
    </>
  );
}
