import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Plus, CheckCircle2, Circle, Clock, XCircle, Sparkles, Loader2, Check } from "lucide-react";
import { taskDepsApi, type SubTask } from "../../api/taskDependencies";
import { aiDecomposeApi, type DecomposedSubtask } from "../../api/aiDecompose";
import { useToast } from "../ui/Toast";

interface SubTasksListProps {
  taskId: string;
  isProjectTask?: boolean;
  canEdit?: boolean;
  assigneeId?: string;
  parentTitle?: string;
  parentDescription?: string;
}

const statusIcon = (s: string) => {
  if (s === "DONE") return <CheckCircle2 size={14} color="#22c55e" />;
  if (s === "IN_PROGRESS") return <Clock size={14} color="#f59e0b" />;
  if (s === "CANCELLED") return <XCircle size={14} color="#ef4444" />;
  return <Circle size={14} color="var(--text-muted)" />;
};

const statusLabel: Record<string, string> = { TODO: "To Do", IN_PROGRESS: "In Progress", PENDING_APPROVAL: "Pending", DONE: "Done", CANCELLED: "Cancelled" };

export default function SubTasksList({ taskId, isProjectTask, canEdit, assigneeId, parentTitle, parentDescription }: SubTasksListProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [aiSuggestions, setAiSuggestions] = useState<DecomposedSubtask[]>([]);
  const [decomposing, setDecomposing] = useState(false);

  const queryKey = isProjectTask ? ["project-subtasks", taskId] : ["subtasks", taskId];
  const { data: subtasks = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => (isProjectTask ? taskDepsApi.getProjectSubtasks(taskId) : taskDepsApi.getSubtasks(taskId)).then((r) => r.data),
  });

  const { mutate: createSubtask, isPending } = useMutation({
    mutationFn: (sub: { title: string; description?: string; priority?: any }) =>
      isProjectTask
        ? taskDepsApi.createProjectSubtask(taskId, { title: sub.title, description: sub.description, assigneeId, priority: sub.priority ? "MEDIUM" : undefined })
        : taskDepsApi.createSubtask(taskId, { title: sub.title, description: sub.description, assigneeId, priority: sub.priority }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      setNewTitle("");
      setAdding(false);
      toast.success("Sub-task added");
    },
    onError: () => toast.error("Failed to create sub-task"),
  });

  const handleAiBreakdown = async () => {
    const titleToUse = parentTitle || "Task Breakdown";
    setDecomposing(true);
    try {
      const res = await aiDecomposeApi.decomposeTask({ title: titleToUse, description: parentDescription });
      setAiSuggestions(res.data.subtasks || []);
      if (res.data.subtasks?.length > 0) {
        toast.success(`AI generated ${res.data.subtasks.length} sub-tasks`);
      }
    } catch {
      toast.error("Failed to generate AI breakdown");
    } finally {
      setDecomposing(false);
    }
  };

  const handleAcceptAllSuggestions = async () => {
    for (const item of aiSuggestions) {
      if (isProjectTask) {
        await taskDepsApi.createProjectSubtask(taskId, { title: item.title, description: item.description, assigneeId });
      } else {
        await taskDepsApi.createSubtask(taskId, { title: item.title, description: item.description, assigneeId, priority: item.priority });
      }
    }
    queryClient.invalidateQueries({ queryKey });
    setAiSuggestions([]);
    toast.success("All AI sub-tasks created");
  };

  const done = subtasks.filter((s) => s.status === "DONE").length;

  return (
    <div style={{ marginTop: 16 }}>
      <button
        onClick={() => setExpanded((e) => !e)}
        style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: "var(--text-primary)", fontWeight: 600, fontSize: 14, padding: 0 }}
      >
        {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        Sub-tasks
        {subtasks.length > 0 && (
          <span style={{ fontSize: 12, color: "var(--text-muted)", fontWeight: 400, marginLeft: 4 }}>({done}/{subtasks.length} done)</span>
        )}
      </button>

      {expanded && (
        <div style={{ marginTop: 8 }}>
          {isLoading ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13, padding: "4px 0" }}>Loading…</p>
          ) : subtasks.length === 0 && !adding && aiSuggestions.length === 0 ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13, padding: "4px 0" }}>No sub-tasks yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {subtasks.map((sub: SubTask) => (
                <div key={sub.id} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "8px 12px", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 8 }}>
                  {statusIcon(sub.status)}
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontSize: 14, color: sub.status === "DONE" ? "var(--text-muted)" : "var(--text-primary)", textDecoration: sub.status === "DONE" ? "line-through" : "none" }}>{sub.title}</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--bg-elevated)", padding: "2px 6px", borderRadius: 4, flexShrink: 0 }}>{statusLabel[sub.status] || sub.status}</span>
                  {sub.assignee && <img src={sub.assignee.avatarUrl || `https://ui-avatars.com/api/?name=${sub.assignee.name}&size=20`} alt={sub.assignee.name} style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />}
                </div>
              ))}
            </div>
          )}

          {/* AI Suggestions Box */}
          {aiSuggestions.length > 0 && (
            <div style={{ marginTop: 12, padding: 12, background: "rgba(99, 102, 241, 0.06)", border: "1px solid rgba(99, 102, 241, 0.2)", borderRadius: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: "#6366f1", display: "flex", alignItems: "center", gap: 5 }}>
                  <Sparkles size={13} /> Proposed Sub-tasks ({aiSuggestions.length})
                </span>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button onClick={handleAcceptAllSuggestions} style={{ padding: "3px 10px", background: "#6366f1", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 11, fontWeight: 600 }}>
                    Accept All
                  </button>
                  <button onClick={() => setAiSuggestions([])} style={{ padding: "3px 8px", background: "none", border: "1px solid rgba(99,102,241,0.3)", color: "#6366f1", borderRadius: 6, cursor: "pointer", fontSize: 11 }}>
                    Dismiss
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {aiSuggestions.map((item, idx) => (
                  <div key={idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, padding: "6px 10px", background: "var(--bg-surface)", borderRadius: 6, fontSize: 12, border: "1px solid var(--border)" }}>
                    <div style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
                      <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>{item.title}</span>
                      {item.estimatedHours && <span style={{ color: "var(--text-muted)", marginLeft: 6 }}>({item.estimatedHours}h)</span>}
                    </div>
                    <button
                      onClick={() => {
                        createSubtask({ title: item.title, description: item.description, priority: item.priority });
                        setAiSuggestions((prev) => prev.filter((_, i) => i !== idx));
                      }}
                      style={{ padding: "2px 8px", background: "rgba(99,102,241,0.15)", color: "#6366f1", border: "none", borderRadius: 4, cursor: "pointer", fontSize: 11, flexShrink: 0 }}
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {canEdit && (
            adding ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                <div className="fw"><input
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && newTitle.trim()) createSubtask({ title: newTitle.trim() }); if (e.key === "Escape") { setAdding(false); setNewTitle(""); } }}
                  placeholder="Sub-task title…"
                  style={{ flex: "1 1 160px", minWidth: 0, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 6, background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 13 }}
                /></div>
                <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                  <button onClick={() => newTitle.trim() && createSubtask({ title: newTitle.trim() })} disabled={isPending || !newTitle.trim()} style={{ padding: "6px 14px", background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13 }}>Add</button>
                  <button onClick={() => { setAdding(false); setNewTitle(""); }} style={{ padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 6, background: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 13 }}>Cancel</button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <button onClick={() => setAdding(true)} style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "1px dashed var(--border)", borderRadius: 6, padding: "6px 12px", cursor: "pointer", color: "var(--text-muted)", fontSize: 13 }}>
                  <Plus size={14} />Add sub-task
                </button>
                <button
                  onClick={handleAiBreakdown}
                  disabled={decomposing}
                  style={{ display: "flex", alignItems: "center", gap: 5, background: "rgba(99, 102, 241, 0.08)", border: "1px solid rgba(99, 102, 241, 0.25)", borderRadius: 6, padding: "6px 12px", cursor: "pointer", color: "#6366f1", fontSize: 13, fontWeight: 500 }}
                >
                  {decomposing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                  {decomposing ? "AI decomposing…" : "AI Breakdown"}
                </button>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}
