import { useState, useMemo } from "react";
import { Calendar, Clock, ChevronLeft, ChevronRight, Layers, CheckCircle2, AlertCircle, Link as LinkIcon, User } from "lucide-react";
import { GAvatar } from "../ui/GAvatar";
import { type ProjectTask } from "../../api/ceoProjects";

interface ProjectGanttTimelineProps {
  tasks: ProjectTask[];
  onTaskClick?: (taskId: string) => void;
  phases?: { id: string; title: string }[];
}

const STATUS_CONFIG: Record<string, { label: string; bg: string; border: string }> = {
  TODO: { label: "To Do", bg: "#64748b", border: "#475569" },
  IN_PROGRESS: { label: "In Progress", bg: "#3b82f6", border: "#2563eb" },
  PENDING_APPROVAL: { label: "Pending", bg: "#8b5cf6", border: "#7c3aed" },
  DONE: { label: "Done", bg: "#10b981", border: "#059669" },
};

function formatShortDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function ProjectGanttTimeline({ tasks, onTaskClick, phases = [] }: ProjectGanttTimelineProps) {
  const [selectedPhase, setSelectedPhase] = useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = useState<string>("ALL");

  // Filter tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (selectedPhase !== "ALL" && (t as any).phaseId !== selectedPhase) return false;
      if (selectedStatus !== "ALL" && t.status !== selectedStatus) return false;
      return true;
    });
  }, [tasks, selectedPhase, selectedStatus]);

  // Determine timeline bounds
  const { startDate, endDate, totalDays, daysList } = useMemo(() => {
    const now = new Date();
    let minTime = now.getTime() - 7 * 86400000;
    let maxTime = now.getTime() + 21 * 86400000;

    tasks.forEach((t) => {
      const created = new Date(t.createdAt).getTime();
      if (created < minTime) minTime = created;
      if (t.dueDate) {
        const due = new Date(t.dueDate).getTime();
        if (due > maxTime) maxTime = due;
      }
    });

    const start = new Date(minTime);
    start.setHours(0, 0, 0, 0);

    const end = new Date(maxTime + 2 * 86400000);
    end.setHours(23, 59, 59, 999);

    const count = Math.max(14, Math.round((end.getTime() - start.getTime()) / 86400000));
    const days: Date[] = [];
    for (let i = 0; i < count; i++) {
      days.push(new Date(start.getTime() + i * 86400000));
    }

    return { startDate: start, endDate: end, totalDays: count, daysList: days };
  }, [tasks]);

  const DAY_WIDTH = 42; // px per day column

  const getPositionForTask = (task: ProjectTask) => {
    const created = new Date(task.createdAt).getTime();
    const taskStart = Math.max(startDate.getTime(), created);
    const taskEnd = task.dueDate ? new Date(task.dueDate).getTime() : taskStart + 3 * 86400000;

    const startOffsetDays = Math.max(0, (taskStart - startDate.getTime()) / 86400000);
    const durationDays = Math.max(1, (taskEnd - taskStart) / 86400000);

    const left = startOffsetDays * DAY_WIDTH;
    const width = Math.max(DAY_WIDTH * 0.9, durationDays * DAY_WIDTH);

    return { left, width };
  };

  const todayOffset = useMemo(() => {
    const now = new Date();
    const diffDays = (now.getTime() - startDate.getTime()) / 86400000;
    return diffDays * DAY_WIDTH;
  }, [startDate]);

  return (
    <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: 14, overflow: "hidden" }}>
      {/* Top Filter Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", borderBottom: "1px solid var(--border)", flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Calendar size={16} style={{ color: "var(--accent)" }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text-primary)" }}>Gantt Timeline</span>
          <span style={{ fontSize: 11, color: "var(--text-muted)", background: "var(--bg-elevated)", padding: "1px 6px", borderRadius: 4 }}>
            {filteredTasks.length} tasks
          </span>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", maxWidth: "100%" }}>
          {phases.length > 0 && (
            <div className="fw fw--auto fw--elevated">
              <select
                value={selectedPhase}
                onChange={(e) => setSelectedPhase(e.target.value)}
                style={{ fontSize: 12, padding: "5px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg-elevated)", color: "var(--text-primary)", maxWidth: "100%" }}
              >
                <option value="ALL">All Phases</option>
                {phases.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
          )}

          <div className="fw fw--auto fw--elevated">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              style={{ fontSize: 12, padding: "5px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "var(--bg-elevated)", color: "var(--text-primary)", maxWidth: "100%" }}
            >
              <option value="ALL">All Statuses</option>
              <option value="TODO">To Do</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="PENDING_APPROVAL">Pending</option>
              <option value="DONE">Done</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Gantt Canvas Layout */}
      <div className="gantt-grid">
        {/* Left Column: Task list rail */}
        <div style={{ borderRight: "1px solid var(--border)", background: "var(--bg-surface)", zIndex: 2, minWidth: 0 }}>
          {/* Header */}
          <div style={{ height: 42, display: "flex", alignItems: "center", padding: "0 14px", borderBottom: "1px solid var(--border)", fontSize: 11, fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase" }}>
            Task
          </div>

          {/* Task Names */}
          <div>
            {filteredTasks.map((t) => (
              <div
                key={t.id}
                onClick={() => onTaskClick?.(t.id)}
                style={{
                  height: 48,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0 14px",
                  borderBottom: "1px solid var(--border-subtle, rgba(255,255,255,0.05))",
                  cursor: "pointer",
                  transition: "background 0.1s",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-elevated)")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, overflow: "hidden" }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: STATUS_CONFIG[t.status]?.bg || "#94a3b8", flexShrink: 0 }} />
                  <span style={{ fontSize: 13, color: "var(--text-primary)", fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {t.title}
                  </span>
                </div>
                {t.assignee && (
                  <GAvatar size="xs" name={t.assignee.name} src={t.assignee.avatarUrl} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Scrollable Timeline Grid */}
        <div style={{ overflowX: "auto", position: "relative", minHeight: 280, minWidth: 0 }}>
          <div style={{ width: totalDays * DAY_WIDTH, position: "relative" }}>
            {/* Days Header */}
            <div style={{ display: "flex", height: 42, borderBottom: "1px solid var(--border)" }}>
              {daysList.map((day, i) => {
                const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                const isToday = day.toDateString() === new Date().toDateString();
                return (
                  <div
                    key={i}
                    style={{
                      width: DAY_WIDTH,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRight: "1px solid var(--border)",
                      background: isToday ? "rgba(255, 138, 61, 0.12)" : isWeekend ? "var(--bg-elevated)" : "transparent",
                      fontSize: 10,
                      fontWeight: isToday ? 700 : 500,
                      color: isToday ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    <span>{day.toLocaleDateString(undefined, { weekday: "narrow" })}</span>
                    <span>{day.getDate()}</span>
                  </div>
                );
              })}
            </div>

            {/* Today indicator line */}
            {todayOffset >= 0 && todayOffset <= totalDays * DAY_WIDTH && (
              <div
                style={{
                  position: "absolute",
                  left: todayOffset,
                  top: 0,
                  bottom: 0,
                  width: 2,
                  background: "#ff8a3d",
                  zIndex: 3,
                  pointerEvents: "none",
                }}
              >
                <div style={{ position: "absolute", top: 2, left: -16, background: "#ff8a3d", color: "#fff", fontSize: 9, fontWeight: 700, padding: "1px 4px", borderRadius: 3 }}>
                  Today
                </div>
              </div>
            )}

            {/* Task Bars */}
            <div style={{ position: "relative" }}>
              {filteredTasks.map((t) => {
                const { left, width } = getPositionForTask(t);
                const cfg = STATUS_CONFIG[t.status] || STATUS_CONFIG.TODO;

                return (
                  <div
                    key={t.id}
                    style={{
                      height: 48,
                      position: "relative",
                      borderBottom: "1px solid var(--border-subtle, rgba(255,255,255,0.05))",
                    }}
                  >
                    <div
                      onClick={() => onTaskClick?.(t.id)}
                      title={`${t.title} (${cfg.label})`}
                      style={{
                        position: "absolute",
                        left,
                        width,
                        top: 10,
                        height: 28,
                        background: cfg.bg,
                        border: `1px solid ${cfg.border}`,
                        borderRadius: 6,
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        padding: "0 8px",
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: "pointer",
                        boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        zIndex: 2,
                        transition: "transform 0.1s",
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.transform = "scaleY(1.08)")}
                      onMouseLeave={(e) => (e.currentTarget.style.transform = "scaleY(1)")}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{t.title}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
