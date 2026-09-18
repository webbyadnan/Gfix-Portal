import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Plus, CheckCircle2, Circle, Clock, XCircle } from "lucide-react";
import { taskDepsApi, type SubTask } from "../../api/taskDependencies";
import { useToast } from "../ui/Toast";

interface SubTasksListProps {
  taskId: string;
  isProjectTask?: boolean;
  canEdit?: boolean;
  assigneeId?: string;
}

const statusIcon = (s: string) => {
  if (s === "DONE") return <CheckCircle2 size={14} color="#22c55e" />;
  if (s === "IN_PROGRESS") return <Clock size={14} color="#f59e0b" />;
  if (s === "CANCELLED") return <XCircle size={14} color="#ef4444" />;
  return <Circle size={14} color="var(--text-muted)" />;
};

const statusLabel: Record<string, string> = { TODO: "To Do", IN_PROGRESS: "In Progress", PENDING_APPROVAL: "Pending", DONE: "Done", CANCELLED: "Cancelled" };

export default function SubTasksList({ taskId, isProjectTask, canEdit, assigneeId }: SubTasksListProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(true);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");

  const queryKey = isProjectTask ? ["project-subtasks", taskId] : ["subtasks", taskId];
  const { data: subtasks = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => (isProjectTask ? taskDepsApi.getProjectSubtasks(taskId) : taskDepsApi.getSubtasks(taskId)).then((r) => r.data),
  });

  const { mutate: createSubtask, isPending } = useMutation({
    mutationFn: (title: string) =>
      isProjectTask
        ? taskDepsApi.createProjectSubtask(taskId, { title, assigneeId })
        : taskDepsApi.createSubtask(taskId, { title, assigneeId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      setNewTitle("");
      setAdding(false);
      toast.success("Sub-task created");
    },
    onError: () => toast.error("Failed to create sub-task"),
  });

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
          ) : subtasks.length === 0 && !adding ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13, padding: "4px 0" }}>No sub-tasks yet.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {subtasks.map((sub: SubTask) => (
                <div key={sub.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 8 }}>
                  {statusIcon(sub.status)}
                  <span style={{ flex: 1, fontSize: 14, color: sub.status === "DONE" ? "var(--text-muted)" : "var(--text-primary)", textDecoration: sub.status === "DONE" ? "line-through" : "none" }}>{sub.title}</span>
                  <span style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--bg-elevated)", padding: "2px 6px", borderRadius: 4 }}>{statusLabel[sub.status] || sub.status}</span>
                  {sub.assignee && <img src={sub.assignee.avatarUrl || `https://ui-avatars.com/api/?name=${sub.assignee.name}&size=20`} alt={sub.assignee.name} style={{ width: 20, height: 20, borderRadius: "50%", objectFit: "cover" }} />}
                </div>
              ))}
            </div>
          )}

          {canEdit && (
            adding ? (
              <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                <input
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && newTitle.trim()) createSubtask(newTitle.trim()); if (e.key === "Escape") { setAdding(false); setNewTitle(""); } }}
                  placeholder="Sub-task title…"
                  style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 6, background: "var(--bg-input)", color: "var(--text-primary)", fontSize: 13 }}
                />
                <button onClick={() => newTitle.trim() && createSubtask(newTitle.trim())} disabled={isPending || !newTitle.trim()} style={{ padding: "6px 14px", background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13 }}>Add</button>
                <button onClick={() => { setAdding(false); setNewTitle(""); }} style={{ padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 6, background: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 13 }}>Cancel</button>
              </div>
            ) : (
              <button onClick={() => setAdding(true)} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, background: "none", border: "1px dashed var(--border)", borderRadius: 6, padding: "6px 12px", cursor: "pointer", color: "var(--text-muted)", fontSize: 13 }}>
                <Plus size={14} />Add sub-task
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
