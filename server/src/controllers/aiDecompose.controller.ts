import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";
import { callGroq } from "../lib/groq";

// ── POST /api/ai/decompose-task ──────────────────────────────────────────────
export async function decomposeTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { title, description } = req.body as { title: string; description?: string };
    if (!title?.trim()) {
      res.status(400).json({ message: "Task title is required" });
      return;
    }

    const messages = [
      {
        role: "system" as const,
        content: `You are an elite project manager and technical lead at GFix Digital.
Your job is to break down a high-level task into 3 to 6 actionable, clear, granular sub-tasks.
Each sub-task must have:
- title: concise action-oriented title
- description: clear scope and deliverable
- estimatedHours: integer number of hours (1 to 16)
- priority: 1 (Low), 2 (Medium), 3 (High), or 4 (Urgent)

Return strictly valid JSON with this shape:
{
  "subtasks": [
    { "title": string, "description": string, "estimatedHours": number, "priority": number }
  ],
  "suggestedTags": string[]
}`,
      },
      {
        role: "user" as const,
        content: `Task Title: "${title}"
${description ? `Description: "${description}"` : ""}`,
      },
    ];

    const raw = await callGroq(messages, { jsonMode: true, temperature: 0.3, maxTokens: 900 });
    const parsed = JSON.parse(raw);

    res.json({
      subtasks: Array.isArray(parsed.subtasks) ? parsed.subtasks : [],
      suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags : [],
    });
  } catch (err: any) {
    console.error("[ai/decomposeTask]", err);
    res.status(500).json({ message: "Failed to decompose task using AI" });
  }
}

// ── POST /api/meetings/:id/generate-action-items ─────────────────────────────
export async function generateMeetingActionItems(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const meeting = await prisma.meeting.findUnique({
      where: { id },
      include: {
        invitees: {
          include: { user: { select: { id: true, name: true, role: true, department: { select: { name: true } } } } },
        },
      },
    });

    if (!meeting) {
      res.status(404).json({ message: "Meeting not found" });
      return;
    }

    const attendeesInfo = meeting.invitees.map((inv) => `- ${inv.user.name} (Role: ${inv.user.role}, Dept: ${inv.user.department?.name || "General"})`).join("\n");

    const messages = [
      {
        role: "system" as const,
        content: `You are an executive assistant summarizing a company meeting at GFix Digital.
Based on the meeting title and agenda/description, generate:
1. "summary": A concise, clear summary of key objectives and decisions (2 to 4 sentences).
2. "actionItems": A list of 2 to 6 specific, tangible action items.
Match assignees to the provided attendees whenever possible.

Attendees:
${attendeesInfo}

Return strictly valid JSON:
{
  "summary": string,
  "actionItems": [
    {
      "title": string,
      "assigneeName": string or null,
      "dueDateDays": number (days from now, e.g. 1, 3, 5, 7)
    }
  ]
}`,
      },
      {
        role: "user" as const,
        content: `Meeting Title: "${meeting.title}"
Scheduled At: ${meeting.scheduledAt.toISOString()}
Notes / Agenda:
"${meeting.description || "General coordination and status update meeting."}"`,
      },
    ];

    const raw = await callGroq(messages, { jsonMode: true, temperature: 0.3, maxTokens: 1000 });
    const parsed = JSON.parse(raw);

    const now = new Date();
    const actionItemsWithIds = (Array.isArray(parsed.actionItems) ? parsed.actionItems : []).map((item: any, idx: number) => {
      // Try to find matching invitee
      const matched = meeting.invitees.find((inv) =>
        item.assigneeName && inv.user.name.toLowerCase().includes(item.assigneeName.toLowerCase())
      );
      const days = typeof item.dueDateDays === "number" ? item.dueDateDays : 3;
      const dueDate = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

      return {
        id: `act-${Date.now()}-${idx}`,
        title: item.title,
        assigneeId: matched ? matched.user.id : null,
        assigneeName: matched ? matched.user.name : item.assigneeName || null,
        dueDate,
        status: "OPEN",
        taskId: null,
      };
    });

    const updated = await prisma.meeting.update({
      where: { id },
      data: {
        summary: parsed.summary || "",
        actionItems: actionItemsWithIds as any,
      },
      select: { id: true, summary: true, actionItems: true },
    });

    res.json(updated);
  } catch (err: any) {
    console.error("[meetings/generateActionItems]", err);
    res.status(500).json({ message: "Failed to generate meeting summary and action items" });
  }
}

// ── POST /api/meetings/:id/convert-action-item ────────────────────────────────
export async function convertMeetingActionItem(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const id = req.params.id as string;
    const { actionItemId, departmentId } = req.body as { actionItemId: string; departmentId?: string };

    const meeting = await prisma.meeting.findUnique({ where: { id } });
    if (!meeting) {
      res.status(404).json({ message: "Meeting not found" });
      return;
    }

    const items = (meeting.actionItems as any[]) || [];
    const itemIndex = items.findIndex((it) => it.id === actionItemId);
    if (itemIndex === -1) {
      res.status(404).json({ message: "Action item not found" });
      return;
    }

    const targetItem = items[itemIndex];
    const assigneeId = targetItem.assigneeId || userId;

    const assignee = await prisma.user.findUnique({
      where: { id: assigneeId },
      select: { departmentId: true },
    });

    // Create the task in database
    const task = await prisma.task.create({
      data: {
        title: targetItem.title,
        description: `Generated from meeting "${meeting.title}".`,
        assigneeId,
        createdById: userId,
        departmentId: departmentId || assignee?.departmentId || undefined,
        dueDate: targetItem.dueDate ? new Date(targetItem.dueDate) : null,
        priority: 2, // Medium
      },
    });

    // Update action item in meeting
    items[itemIndex] = {
      ...targetItem,
      status: "CONVERTED",
      taskId: task.id,
    };

    await prisma.meeting.update({
      where: { id },
      data: { actionItems: items as any },
    });

    res.json({ success: true, task });
  } catch (err: any) {
    console.error("[meetings/convertActionItem]", err);
    res.status(500).json({ message: "Failed to convert action item to task" });
  }
}
