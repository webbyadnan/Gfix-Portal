import { apiClient } from "./client";

export interface ServiceRequestDept {
  id: string;
  name: string;
  color: string;
}

export interface ServiceRequestUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
}

export interface ServiceRequest {
  id: string;
  number: number;
  title: string;
  description: string;
  fromDepartmentId: string;
  toDepartmentId: string;
  requesterId: string;
  assigneeId: string | null;
  status: "PENDING" | "ACCEPTED" | "IN_PROGRESS" | "COMPLETED" | "REJECTED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  dueDate: string | null;
  attachments: { url: string; type: string; name: string }[] | null;
  resolutionNotes: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  fromDepartment: ServiceRequestDept;
  toDepartment: ServiceRequestDept;
  requester: ServiceRequestUser;
  assignee: ServiceRequestUser | null;
}

export const serviceRequestsApi = {
  list: (params?: { type?: "incoming" | "outgoing" | "all"; departmentId?: string; status?: string; search?: string }) =>
    apiClient.get<ServiceRequest[]>("/api/service-requests", { params }),

  getById: (id: string) =>
    apiClient.get<ServiceRequest>(`/api/service-requests/${id}`),

  create: (data: {
    title: string;
    description: string;
    toDepartmentId: string;
    priority?: string;
    dueDate?: string;
    attachments?: any;
    fromDepartmentId?: string;
  }) => apiClient.post<ServiceRequest>("/api/service-requests", data),

  update: (
    id: string,
    data: {
      status?: string;
      assigneeId?: string | null;
      priority?: string;
      resolutionNotes?: string;
    }
  ) => apiClient.patch<ServiceRequest>(`/api/service-requests/${id}`, data),

  delete: (id: string) =>
    apiClient.delete<{ success: boolean }>(`/api/service-requests/${id}`),
};
