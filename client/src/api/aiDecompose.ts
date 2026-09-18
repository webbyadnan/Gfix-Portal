import { apiClient } from "./client";

export interface DecomposedSubtask {
  title: string;
  description: string;
  estimatedHours: number;
  priority: number;
}

export interface DecomposeResponse {
  subtasks: DecomposedSubtask[];
  suggestedTags: string[];
}

export interface MeetingActionItem {
  id: string;
  title: string;
  assigneeId: string | null;
  assigneeName: string | null;
  dueDate: string;
  status: "OPEN" | "CONVERTED";
  taskId?: string | null;
}

export interface MeetingSummaryResponse {
  id: string;
  summary: string;
  actionItems: MeetingActionItem[];
}

export const aiDecomposeApi = {
  decomposeTask: (data: { title: string; description?: string }) =>
    apiClient.post<DecomposeResponse>("/api/ai/decompose-task", data),

  generateMeetingActionItems: (meetingId: string) =>
    apiClient.post<MeetingSummaryResponse>(`/api/meetings/${meetingId}/generate-action-items`, {}),

  convertActionItemToTask: (meetingId: string, data: { actionItemId: string; departmentId?: string }) =>
    apiClient.post<{ success: boolean; task: any }>(`/api/meetings/${meetingId}/convert-action-item`, data),
};
