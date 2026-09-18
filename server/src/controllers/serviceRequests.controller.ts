import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { prisma } from "../lib/prisma";
import { ServiceRequestStatus, ServiceRequestPriority } from "@prisma/client";
import { createNotification } from "../lib/notifications";

// GET /api/service-requests
export async function getServiceRequests(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true, isOM: true },
    });

    const { type, departmentId, status, search } = req.query as Record<string, string | undefined>;
    const isExec = ["CEO", "MD"].includes(userRole) || !!user?.isOM;

    const deptId = departmentId || user?.departmentId || undefined;

    const where: any = {};

    if (type === "incoming" && deptId) {
      where.toDepartmentId = deptId;
    } else if (type === "outgoing" && deptId) {
      where.fromDepartmentId = deptId;
    } else if (!isExec && deptId) {
      // Non-executives only see requests involving their own department
      where.OR = [{ toDepartmentId: deptId }, { fromDepartmentId: deptId }];
    }

    if (status && status !== "ALL") {
      where.status = status as ServiceRequestStatus;
    }

    if (search?.trim()) {
      where.OR = [
        ...(where.OR || []),
        { title: { contains: search.trim(), mode: "insensitive" } },
        { description: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const requests = await prisma.serviceRequest.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      include: {
        fromDepartment: { select: { id: true, name: true, color: true } },
        toDepartment: { select: { id: true, name: true, color: true } },
        requester: { select: { id: true, name: true, avatarUrl: true, role: true } },
        assignee: { select: { id: true, name: true, avatarUrl: true, role: true } },
      },
    });

    res.json(requests);
  } catch (err) {
    console.error("[serviceRequests/getServiceRequests]", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

// GET /api/service-requests/:id
export async function getServiceRequestById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const request = await prisma.serviceRequest.findUnique({
      where: { id },
      include: {
        fromDepartment: { select: { id: true, name: true, color: true } },
        toDepartment: { select: { id: true, name: true, color: true } },
        requester: { select: { id: true, name: true, avatarUrl: true, role: true } },
        assignee: { select: { id: true, name: true, avatarUrl: true, role: true } },
      },
    });

    if (!request) {
      res.status(404).json({ message: "Service request not found" });
      return;
    }

    res.json(request);
  } catch (err) {
    console.error("[serviceRequests/getServiceRequestById]", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

// POST /api/service-requests
export async function createServiceRequest(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true, name: true },
    });

    const { title, description, toDepartmentId, priority, dueDate, attachments, fromDepartmentId } = req.body as {
      title: string;
      description: string;
      toDepartmentId: string;
      priority?: string;
      dueDate?: string;
      attachments?: any;
      fromDepartmentId?: string;
    };

    if (!title?.trim() || !description?.trim() || !toDepartmentId) {
      res.status(400).json({ message: "Title, description, and target department are required" });
      return;
    }

    const effectiveFromDeptId = fromDepartmentId || user?.departmentId;
    if (!effectiveFromDeptId) {
      res.status(400).json({ message: "Requester must belong to a department or specify fromDepartmentId" });
      return;
    }

    const sr = await prisma.serviceRequest.create({
      data: {
        title: title.trim(),
        description: description.trim(),
        fromDepartmentId: effectiveFromDeptId,
        toDepartmentId,
        requesterId: userId,
        priority: (priority as ServiceRequestPriority) || "NORMAL",
        dueDate: dueDate ? new Date(dueDate) : null,
        attachments: attachments || null,
        status: "PENDING",
      },
      include: {
        fromDepartment: { select: { id: true, name: true, color: true } },
        toDepartment: { select: { id: true, name: true, color: true } },
        requester: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    // Notify leaders in the target department
    const targetLeaders = await prisma.user.findMany({
      where: { departmentId: toDepartmentId, role: { in: ["LEADER"] }, isActive: true },
      select: { id: true },
    });

    for (const lead of targetLeaders) {
      createNotification({
        userId: lead.id,
        type: "TASK_ASSIGNED",
        title: "New Inter-Department Request",
        body: `${user?.name || "A user"} from ${sr.fromDepartment.name} submitted: "${sr.title}"`,
        linkPath: `/service-requests`,
        entityId: sr.id,
      }).catch(() => {});
    }

    res.status(201).json(sr);
  } catch (err) {
    console.error("[serviceRequests/createServiceRequest]", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

// PATCH /api/service-requests/:id
export async function updateServiceRequest(req: AuthRequest, res: Response): Promise<void> {
  try {
    const id = req.params.id as string;
    const { status, assigneeId, priority, resolutionNotes } = req.body as {
      status?: string;
      assigneeId?: string | null;
      priority?: string;
      resolutionNotes?: string;
    };

    const existing = await prisma.serviceRequest.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ message: "Service request not found" });
      return;
    }

    const isFinishing = status === "COMPLETED" || status === "REJECTED";

    const updated = await prisma.serviceRequest.update({
      where: { id },
      data: {
        ...(status ? { status: status as ServiceRequestStatus } : {}),
        ...(assigneeId !== undefined ? { assigneeId: assigneeId || null } : {}),
        ...(priority ? { priority: priority as ServiceRequestPriority } : {}),
        ...(resolutionNotes !== undefined ? { resolutionNotes } : {}),
        ...(isFinishing ? { completedAt: new Date() } : {}),
      },
      include: {
        fromDepartment: { select: { id: true, name: true, color: true } },
        toDepartment: { select: { id: true, name: true, color: true } },
        requester: { select: { id: true, name: true, avatarUrl: true } },
        assignee: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    // Notify requester if status changed
    if (status && status !== existing.status) {
      createNotification({
        userId: existing.requesterId,
        type: "TASK_ASSIGNED",
        title: `Service Request: ${status}`,
        body: `Your request "${existing.title}" is now ${status.replace("_", " ")}.`,
        linkPath: `/service-requests`,
        entityId: id,
      }).catch(() => {});
    }

    res.json(updated);
  } catch (err) {
    console.error("[serviceRequests/updateServiceRequest]", err);
    res.status(500).json({ message: "Internal server error" });
  }
}

// DELETE /api/service-requests/:id
export async function deleteServiceRequest(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId!;
    const userRole = req.userRole!;
    const id = req.params.id as string;

    const existing = await prisma.serviceRequest.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ message: "Service request not found" });
      return;
    }

    const isExec = ["CEO", "MD"].includes(userRole) || (req as any).isOM;
    if (!isExec && existing.requesterId !== userId) {
      res.status(403).json({ message: "Not authorized to delete this request" });
      return;
    }

    await prisma.serviceRequest.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error("[serviceRequests/deleteServiceRequest]", err);
    res.status(500).json({ message: "Internal server error" });
  }
}
