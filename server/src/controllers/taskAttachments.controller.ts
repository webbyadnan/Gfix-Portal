import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { imagekit } from '../lib/imagekit';
import { TaskStatus } from '@prisma/client';

// GET /api/tasks/:taskId/attachments
export async function getTaskAttachments(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId } = req.params as { taskId: string };

    const attachments = await prisma.taskAttachment.findMany({
      where: { taskId },
      orderBy: { uploadedAt: 'desc' },
      include: {
        uploadedBy: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    res.json(attachments);
  } catch (err) {
    console.error('[attachments/getTaskAttachments]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// POST /api/tasks/:taskId/attachments/upload
export async function uploadTaskAttachment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId } = req.params as { taskId: string };

    if (!req.file) {
      res.status(400).json({ message: 'No file provided' });
      return;
    }

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const result = await imagekit.upload({
      file: req.file.buffer,
      fileName: req.file.originalname,
      folder: '/gfix-portal/tasks',
    });

    const attachment = await prisma.taskAttachment.create({
      data: {
        taskId,
        fileName: result.name,
        fileUrl: result.url,
        fileSize: result.size,
        uploadedById: req.userId ?? null,
      },
      include: {
        uploadedBy: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    res.status(201).json(attachment);
  } catch (err) {
    console.error('[attachments/uploadTaskAttachment]', err);
    res.status(500).json({ message: 'Upload failed' });
  }
}

// POST /api/tasks/:taskId/attachments/drive-link
export async function addDriveLink(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId } = req.params as { taskId: string };
    const { fileName, driveLink } = req.body as { fileName: string; driveLink: string };

    if (!fileName?.trim() || !driveLink?.trim()) {
      res.status(400).json({ message: 'File name and drive link are required' });
      return;
    }

    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { id: true },
    });

    if (!task) {
      res.status(404).json({ message: 'Task not found' });
      return;
    }

    const attachment = await prisma.taskAttachment.create({
      data: {
        taskId,
        fileName: fileName.trim(),
        driveLink: driveLink.trim(),
        uploadedById: req.userId ?? null,
      },
      include: {
        uploadedBy: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    res.status(201).json(attachment);
  } catch (err) {
    console.error('[attachments/addDriveLink]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}

// DELETE /api/tasks/:taskId/attachments/:id
export async function deleteTaskAttachment(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { taskId, id } = req.params as { taskId: string; id: string };

    const attachment = await prisma.taskAttachment.findUnique({
      where: { id },
    });

    if (!attachment || attachment.taskId !== taskId) {
      res.status(404).json({ message: 'Attachment not found' });
      return;
    }

    await prisma.taskAttachment.delete({ where: { id } });

    const task = await prisma.task.findUnique({ where: { id: taskId }, select: { status: true } });
    if (task?.status === TaskStatus.PENDING_APPROVAL) {
      await prisma.task.update({ where: { id: taskId }, data: { status: TaskStatus.IN_PROGRESS, submittedAt: null } });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('[attachments/deleteTaskAttachment]', err);
    res.status(500).json({ message: 'Internal server error' });
  }
}
