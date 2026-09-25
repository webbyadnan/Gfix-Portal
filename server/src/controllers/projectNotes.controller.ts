import { Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { ProjectNoteType } from '@prisma/client';

// Helper to check if user has read/write access to project
async function checkProjectAccess(projectId: string, userId: string, role?: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      members: {
        where: { userId },
      },
    },
  });

  if (!project) return null;

  const isLeader = project.leaderId === userId;
  const isMember = project.members.length > 0;
  const isExec = role === 'CEO' || role === 'MD';
  const hasAccess = isLeader || isMember || isExec;

  return { project, hasAccess, isLeader, isExec };
}

// GET /api/projects/:projectId/notes
export const getProjectNotes = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const projectId = req.params.projectId as string;
    const type = req.query.type as ProjectNoteType | undefined;
    const userId = req.userId as string;

    const access = await checkProjectAccess(projectId, userId, req.userRole);
    if (!access) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }
    if (!access.hasAccess) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    const notes = await prisma.projectNote.findMany({
      where: {
        projectId,
        ...(type ? { type } : {}),
      },
      include: {
        author: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
      orderBy: [
        { pinned: 'desc' },
        { createdAt: 'desc' },
      ],
    });

    res.json(notes);
  } catch (error) {
    console.error('Error fetching project notes:', error);
    res.status(500).json({ message: 'Failed to fetch notes' });
  }
};

// POST /api/projects/:projectId/notes
export const createProjectNote = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.userId as string;
    const { type, title, body, fileUrl, fileName, fileSize } = req.body;

    if (!type) {
      res.status(400).json({ message: 'Note type is required' });
      return;
    }

    const access = await checkProjectAccess(projectId, userId, req.userRole);
    if (!access) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }
    if (!access.hasAccess) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    const note = await prisma.projectNote.create({
      data: {
        projectId,
        authorId: userId,
        type: type as ProjectNoteType,
        title: title ? String(title).trim() : null,
        body: body ? String(body).trim() : null,
        fileUrl: fileUrl || null,
        fileName: fileName || null,
        fileSize: fileSize ? Number(fileSize) : null,
      },
      include: {
        author: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
    });

    res.status(201).json(note);
  } catch (error) {
    console.error('Error creating project note:', error);
    res.status(500).json({ message: 'Failed to create note' });
  }
};

// PATCH /api/projects/:projectId/notes/:noteId
export const updateProjectNote = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const projectId = req.params.projectId as string;
    const noteId = req.params.noteId as string;
    const userId = req.userId as string;
    const { title, body, fileUrl, fileName, fileSize } = req.body;

    const access = await checkProjectAccess(projectId, userId, req.userRole);
    if (!access) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    const note = await prisma.projectNote.findUnique({
      where: { id: noteId },
    });

    if (!note || note.projectId !== projectId) {
      res.status(404).json({ message: 'Note not found' });
      return;
    }

    const isAuthor = note.authorId === userId;
    if (!isAuthor && !access.isLeader && !access.isExec) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    const updatedNote = await prisma.projectNote.update({
      where: { id: noteId },
      data: {
        ...(title !== undefined ? { title: title ? String(title).trim() : null } : {}),
        ...(body !== undefined ? { body: body ? String(body).trim() : null } : {}),
        ...(fileUrl !== undefined ? { fileUrl: fileUrl || null } : {}),
        ...(fileName !== undefined ? { fileName: fileName || null } : {}),
        ...(fileSize !== undefined ? { fileSize: fileSize ? Number(fileSize) : null } : {}),
      },
      include: {
        author: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
    });

    res.json(updatedNote);
  } catch (error) {
    console.error('Error updating project note:', error);
    res.status(500).json({ message: 'Failed to update note' });
  }
};

// DELETE /api/projects/:projectId/notes/:noteId
export const deleteProjectNote = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const projectId = req.params.projectId as string;
    const noteId = req.params.noteId as string;
    const userId = req.userId as string;

    const access = await checkProjectAccess(projectId, userId, req.userRole);
    if (!access) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    const note = await prisma.projectNote.findUnique({
      where: { id: noteId },
    });

    if (!note || note.projectId !== projectId) {
      res.status(404).json({ message: 'Note not found' });
      return;
    }

    const isAuthor = note.authorId === userId;
    if (!isAuthor && !access.isLeader && !access.isExec) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    await prisma.projectNote.delete({
      where: { id: noteId },
    });

    res.json({ success: true, message: 'Note deleted' });
  } catch (error) {
    console.error('Error deleting project note:', error);
    res.status(500).json({ message: 'Failed to delete note' });
  }
};

// PATCH /api/projects/:projectId/notes/:noteId/pin
export const togglePinProjectNote = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const projectId = req.params.projectId as string;
    const noteId = req.params.noteId as string;
    const userId = req.userId as string;

    const access = await checkProjectAccess(projectId, userId, req.userRole);
    if (!access) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    if (!access.isLeader && !access.isExec) {
      res.status(403).json({ message: 'Access denied: Only project leader or executives can pin notes' });
      return;
    }

    const note = await prisma.projectNote.findUnique({
      where: { id: noteId },
    });

    if (!note || note.projectId !== projectId) {
      res.status(404).json({ message: 'Note not found' });
      return;
    }

    const updatedNote = await prisma.projectNote.update({
      where: { id: noteId },
      data: { pinned: !note.pinned },
      include: {
        author: {
          select: { id: true, name: true, avatarUrl: true },
        },
      },
    });

    res.json(updatedNote);
  } catch (error) {
    console.error('Error toggling pin on project note:', error);
    res.status(500).json({ message: 'Failed to toggle pin' });
  }
};
