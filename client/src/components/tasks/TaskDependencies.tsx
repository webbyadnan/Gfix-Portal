import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Link, X, AlertTriangle, CheckCircle2 } from "lucide-react";
import { UISound } from "../../lib/animatedUi";
import { taskDepsApi, type TaskDep } from "../../api/taskDependencies";
import { useToast } from "../ui/Toast";

interface TaskDependenciesProps {
  taskId: string;
  isProjectTask?: boolean;
  canEdit?: boolean;
  availableTasks?: { id: string; title: string; status: string }[];
}

const statusColor = (s: string) => {
  if (s === "DONE") return "#22c55e";
  if (s === "IN_PROGRESS") return "#f59e0b";
  if (s === "PENDING_APPROVAL") return "#8b5cf6";
  return "var(--text-muted)";
};

export default function TaskDependencies({ taskId, isProjectTask, canEdit, availableTasks = [] }: TaskDependenciesProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(true);
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState("");

  const queryKey = isProjectTask ? ["project-deps", taskId] : ["deps", taskId];
  const { data: deps = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => (isProjectTask ? taskDepsApi.getProjectDependencies(taskId) : taskDepsApi.getDependencies(taskId)).then((r) => r.data),
  });

  const { mutate: addDep, isPending: adding_ } = useMutation({
    mutationFn: (blockerId: string) =>
      isProjectTask ? taskDepsApi.addProjectDependency(taskId, blockerId) : taskDepsApi.addDependency(taskId, blockerId),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey }); setAdding(false); setSelectedId(""); toast.success("Dependency added"); },
    onError: (e: any) => toast.error(e?.response?.data?.message || "Failed to add dependency"),
  });

  const { mutate: removeDep } = useMutation({
    mutationFn: (blockerId: string) =>
      isProjectTask ? taskDepsApi.removeProjectDependency(taskId, blockerId) : taskDepsApi.removeDependency(taskId, blockerId),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey }); toast.success("Dependency removed"); },
    onError: () => toast.error("Failed to remove dependency"),
  });

  const pendingCount = deps.filter((d: TaskDep) => d.status !== "DONE").length;
  const alreadyLinkedIds = new Set(deps.map((d: TaskDep) => d.id));
  const eligible = availableTasks.filter((t) => t.id !== taskId && !alreadyLinkedIds.has(t.id));

  return (
    <div style={{ marginTop: 16 }}>
      <button
        onClick={() => setExpanded((e) => { UISound.fold(!e); return !e; })}
        style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", cursor: "pointer", color: "var(--text-primary)", fontWeight: 600, fontSize: 14, padding: 0 }}
      >
        {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        <Link size={14} />
        Dependencies
        {pendingCount > 0 && (
          <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11, color: "#ef4444", background: "#fef2f2", padding: "1px 6px", borderRadius: 10, marginLeft: 4 }}>
            <AlertTriangle size={10} />{pendingCount} blocking
          </span>
        )}
        {deps.length > 0 && pendingCount === 0 && (
          <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11, color: "#22c55e", background: "#f0fdf4", padding: "1px 6px", borderRadius: 10, marginLeft: 4 }}>
            <CheckCircle2 size={10} />All done
          </span>
        )}
      </button>

      {expanded && (
        <div style={{ marginTop: 8 }}>
          {isLoading ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Loading…</p>
          ) : deps.length === 0 && !adding ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13 }}>No dependencies set.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {deps.map((dep: TaskDep) => (
                <div key={dep.id} style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "8px 12px", background: dep.status !== "DONE" ? "#fef2f2" : "var(--bg-surface)", border: `1px solid ${dep.status !== "DONE" ? "#fecaca" : "var(--border)"}`, borderRadius: 8 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: statusColor(dep.status), flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontSize: 14, color: "var(--text-primary)" }}>{dep.title}</span>
                  <span style={{ fontSize: 11, color: statusColor(dep.status), fontWeight: 600, flexShrink: 0 }}>{dep.status.replace("_", " ")}</span>
                  {canEdit && (
                    <button onClick={() => removeDep(dep.id)} title="Remove dependency" style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: 2, display: "flex", flexShrink: 0 }}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {canEdit && (
            adding ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                <div className="fw fw--sm" style={{ flex: "1 1 180px", minWidth: 0 }}>
                  <select
                    data-dropdown
                    value={selectedId}
                    onChange={(e) => setSelectedId(e.target.value)}
                  >
                    <option value="">Select a blocking task…</option>
                    {eligible.map((t) => <option key={t.id} value={t.id}>{t.title} [{t.status}]</option>)}
                  </select>
                </div>
                <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                  <button onClick={() => selectedId && addDep(selectedId)} disabled={!selectedId || adding_} style={{ padding: "6px 14px", background: "var(--accent)", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13 }}>Add</button>
                  <button onClick={() => { setAdding(false); setSelectedId(""); }} style={{ padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 6, background: "none", color: "var(--text-muted)", cursor: "pointer", fontSize: 13 }}>Cancel</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setAdding(true)} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, background: "none", border: "1px dashed var(--border)", borderRadius: 6, padding: "6px 12px", cursor: "pointer", color: "var(--text-muted)", fontSize: 13 }}>
                <Link size={14} />Add dependency
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
