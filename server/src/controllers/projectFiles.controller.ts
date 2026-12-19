import { Response, NextFunction } from 'express';
import fs from 'fs';
import multer from 'multer';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { logActivity, ACTIVITY_ACTIONS } from '../lib/activityLog';
import { createNotifications, roleBasePath } from '../lib/notifications';
import {
  MAX_PROJECT_FILES_PER_UPLOAD,
  formatProjectFileMaxSize,
  getProjectFileMaxBytes,
  sanitizeMimeType,
  sanitizeProjectLinkTitle,
  sanitizeProjectLinkUrl,
  validateProjectFileCandidate,
  type ValidatedProjectFile,
} from '../lib/projectFileValidation';
import {
  deleteStoredProjectFile,
  deleteStoredProjectFiles,
  generateStoredName,
  resolveStoredProjectFilePath,
  storeProjectFile,
} from '../lib/projectFileStorage';

interface AccessProject {
  id: string;
  title: string;
  leaderId: string;
  leader: { id: string; name: string; role: string };
  members: {
    userId: string;
    user: { id: string; name: string; role: string };
  }[];
}

interface ProjectAccessContext {
  project: AccessProject;
  isLeader: boolean;
  isMember: boolean;
  isExec: boolean;
}

interface ProjectFileUploader {
  id: string;
  name: string;
  avatarUrl: string | null;
  role: string;
}

interface ProjectFileRow {
  id: string;
  projectId: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  createdAt: Date;
  uploader: ProjectFileUploader;
}

interface ProjectFileLinkRow {
  id: string;
  projectId: string;
  title: string;
  url: string;
  createdBy: string;
  createdAt: Date;
  creator: ProjectFileUploader;
}

const UPLOADER_SELECT = {
  id: true,
  name: true,
  avatarUrl: true,
  role: true,
} as const;

function getProjectAccess(res: Response): ProjectAccessContext {
  return (res.locals as { projectAccess?: ProjectAccessContext }).projectAccess as ProjectAccessContext;
}

function serializeProjectFile(
  file: ProjectFileRow,
  access: ProjectAccessContext,
  userId: string,
) {
  return {
    id: file.id,
    projectId: file.projectId,
    originalName: file.originalName,
    mimeType: file.mimeType,
    size: file.size,
    uploadedBy: file.uploadedBy,
    createdAt: file.createdAt,
    uploader: file.uploader,
    canDelete: file.uploadedBy === userId || access.isLeader || access.isExec,
  };
}

function serializeProjectFileLink(
  link: ProjectFileLinkRow,
  access: ProjectAccessContext,
  userId: string,
) {
  return {
    id: link.id,
    projectId: link.projectId,
    title: link.title,
    url: link.url,
    createdBy: link.createdBy,
    createdAt: link.createdAt,
    creator: link.creator,
    canDelete: link.createdBy === userId || access.isLeader || access.isExec,
  };
}

function buildContentDisposition(filename: string): string {
  const fallback =
    filename
      .normalize('NFKD')
      .replace(/[^\x20-\x7e]/g, '_')
      .replace(/["\\]/g, '_')
      .replace(/[\r\n]/g, '') || 'download';
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/**
 * Resolves the project plus the caller's relationship to it. Mounted before
 * multer so non-members are rejected before any upload bytes are buffered.
 */
export async function loadProjectAccess(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ message: 'Authentication required' });
      return;
    }

    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        leader: { select: { id: true, name: true, role: true } },
        members: {
          include: {
            user: { select: { id: true, name: true, role: true } },
          },
        },
      },
    });

    if (!project) {
      res.status(404).json({ message: 'Project not found' });
      return;
    }

    const isLeader = project.leaderId === userId;
    const isMember = project.members.some((member) => member.userId === userId);
    const isExec = req.userRole === 'CEO' || req.userRole === 'MD';
    const hasAccess = isLeader || isMember || isExec;

    if (!hasAccess) {
      res.status(403).json({ message: 'Access denied' });
      return;
    }

    (res.locals as { projectAccess?: ProjectAccessContext }).projectAccess = {
      project: project as unknown as AccessProject,
      isLeader,
      isMember,
      isExec,
    };
    next();
  } catch (err) {
    console.error('[projectFiles/loadProjectAccess]', err);
    res.status(500).json({ message: 'Failed to verify project access' });
  }
}

/** Parses multipart uploads while turning multer errors into JSON 400s. */
export function projectFilesUpload(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void {
  const maxBytes = getProjectFileMaxBytes();
  const maxLabel = formatProjectFileMaxSize();

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: MAX_PROJECT_FILES_PER_UPLOAD,
      fields: 10,
    },
  }).fields([
    { name: 'files', maxCount: MAX_PROJECT_FILES_PER_UPLOAD },
    { name: 'file', maxCount: MAX_PROJECT_FILES_PER_UPLOAD },
  ]);

  upload(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      let message = `Upload rejected: ${err.message}`;
      if (err.code === 'LIMIT_FILE_SIZE') {
        message = `File is too large. Maximum size is ${maxLabel}.`;
      } else if (err.code === 'LIMIT_FILE_COUNT') {
        message = `Too many files. Maximum ${MAX_PROJECT_FILES_PER_UPLOAD} files per upload.`;
      } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        message = `Too many files or unexpected field. Maximum ${MAX_PROJECT_FILES_PER_UPLOAD} files per upload.`;
      }
      res.status(400).json({ message });
      return;
    }
    if (err) {
      res.status(400).json({
        message: err instanceof Error ? err.message : 'Upload rejected.',
      });
      return;
    }
    next();
  });
}

// GET /api/projects/:projectId/files
export async function getProjectFiles(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.userId as string;
    const access = getProjectAccess(res);

    const files = await prisma.projectFile.findMany({
      where: { projectId },
      include: { uploader: { select: UPLOADER_SELECT } },
      orderBy: { createdAt: 'desc' },
    });

    res.json(files.map((file) => serializeProjectFile(file as ProjectFileRow, access, userId)));
  } catch (err) {
    console.error('[projectFiles/getProjectFiles]', err);
    res.status(500).json({ message: 'Failed to fetch files' });
  }
}

// POST /api/projects/:projectId/files (multipart, fields "files" or "file")
export async function uploadProjectFiles(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.userId as string;
    const access = getProjectAccess(res);

    const rawFiles = req.files;
    let incoming: Express.Multer.File[] = [];
    if (Array.isArray(rawFiles)) {
      incoming = rawFiles;
    } else if (rawFiles && typeof rawFiles === 'object') {
      incoming = Object.values(rawFiles).flat();
    }

    if (incoming.length === 0) {
      res.status(400).json({ message: 'No files provided.' });
      return;
    }

    const maxBytes = getProjectFileMaxBytes();
    const validated: ValidatedProjectFile[] = [];
    const rejected: { name: string; message: string }[] = [];

    for (const raw of incoming) {
      const result = validateProjectFileCandidate(
        {
          originalname: raw.originalname || '',
          mimetype: raw.mimetype,
          buffer: raw.buffer,
          size: raw.size ?? raw.buffer?.length ?? 0,
        },
        maxBytes,
      );
      if (!result.ok) {
        rejected.push({
          name: (raw.originalname || 'Unnamed file').slice(0, 200),
          message: result.error,
        });
      } else {
        validated.push(result.file);
      }
    }

    if (rejected.length > 0) {
      res.status(400).json({ message: rejected[0].message, rejected });
      return;
    }

    const staged = validated.map((file) => ({
      ...file,
      storedName: generateStoredName(file.originalName),
    }));

    const written: string[] = [];
    try {
      for (const file of staged) {
        await storeProjectFile(file.storedName, file.buffer);
        written.push(file.storedName);
      }
    } catch (err) {
      console.error('[projectFiles/upload] failed to write file:', err);
      await deleteStoredProjectFiles(written);
      res.status(500).json({ message: 'Failed to save file.' });
      return;
    }

    let created: ProjectFileRow[];
    try {
      created = (await prisma.$transaction(
        staged.map((file) =>
          prisma.projectFile.create({
            data: {
              projectId,
              originalName: file.originalName,
              storedName: file.storedName,
              mimeType: file.mimeType,
              size: file.size,
              uploadedBy: userId,
            },
            include: { uploader: { select: UPLOADER_SELECT } },
          }),
        ),
      )) as ProjectFileRow[];
    } catch (err) {
      console.error('[projectFiles/upload] failed to create metadata:', err);
      await deleteStoredProjectFiles(staged.map((file) => file.storedName));
      res.status(500).json({ message: 'Failed to save file metadata.' });
      return;
    }

    await Promise.all(
      created.map((file) =>
        logActivity({
          actorId: userId,
          action: ACTIVITY_ACTIONS.PROJECT_FILE_UPLOADED,
          summary: `Uploaded "${file.originalName}" to project "${access.project.title}"`,
          targetType: 'PROJECT_FILE',
          targetId: file.id,
          metadata: {
            projectId,
            fileName: file.originalName,
            size: file.size,
            mimeType: file.mimeType,
          },
        }),
      ),
    );

    try {
      const recipients = new Map<string, string>();
      for (const member of access.project.members) {
        recipients.set(member.userId, member.user.role);
      }
      if (access.project.leader) {
        recipients.set(access.project.leader.id, access.project.leader.role);
      }
      recipients.delete(userId);

      if (recipients.size > 0) {
        const uploaderName = created[0]?.uploader?.name || 'A team member';
        const count = created.length;
        const names = created.map((file) => `"${file.originalName}"`);
        const preview =
          names.slice(0, 3).join(', ') +
          (names.length > 3 ? ` and ${names.length - 3} more` : '');
        const title =
          count === 1
            ? `New file uploaded to "${access.project.title}"`
            : `${count} new files uploaded to "${access.project.title}"`;
        const body = `${uploaderName} uploaded ${preview}`;

        await createNotifications(
          Array.from(recipients.entries()).map(([recipientId, role]) => ({
            userId: recipientId,
            type: 'PROJECT_FILE' as const,
            title,
            body: body.slice(0, 500),
            linkPath: `${roleBasePath(role)}/projects/${projectId}`,
            entityId: projectId,
          })),
        );
      }
    } catch (err) {
      // Notifications are best-effort and must not fail the upload response.
      console.error('[projectFiles/upload] failed to notify members:', err);
    }

    res.status(201).json({
      files: created.map((file) => serializeProjectFile(file, access, userId)),
      message:
        created.length === 1
          ? 'File uploaded successfully.'
          : `${created.length} files uploaded successfully.`,
    });
  } catch (err) {
    console.error('[projectFiles/uploadProjectFiles]', err);
    res.status(500).json({ message: 'Failed to upload file' });
  }
}

// GET /api/projects/:projectId/files/:fileId/download
export async function downloadProjectFile(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const fileId = req.params.fileId as string;

    const file = await prisma.projectFile.findUnique({ where: { id: fileId } });
    if (!file || file.projectId !== projectId) {
      res.status(404).json({ message: 'File not found' });
      return;
    }

    let fullPath: string;
    try {
      fullPath = resolveStoredProjectFilePath(file.storedName);
    } catch {
      res.status(404).json({ message: 'File not found' });
      return;
    }

    let stat: fs.Stats;
    try {
      stat = await fs.promises.stat(fullPath);
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        res.status(404).json({ message: 'File not found' });
        return;
      }
      throw err;
    }
    if (!stat.isFile()) {
      res.status(404).json({ message: 'File not found' });
      return;
    }

    res.setHeader('Content-Type', sanitizeMimeType(file.mimeType));
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', buildContentDisposition(file.originalName));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');

    const stream = fs.createReadStream(fullPath);
    stream.on('error', (err) => {
      console.error('[projectFiles/download] stream error:', err);
      if (!res.headersSent) {
        res.status(500).json({ message: 'Failed to download file' });
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  } catch (err) {
    console.error('[projectFiles/downloadProjectFile]', err);
    if (!res.headersSent) {
      res.status(500).json({ message: 'Failed to download file' });
    }
  }
}

// DELETE /api/projects/:projectId/files/:fileId
export async function deleteProjectFile(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const fileId = req.params.fileId as string;
    const userId = req.userId as string;
    const access = getProjectAccess(res);

    const file = await prisma.projectFile.findUnique({ where: { id: fileId } });
    if (!file || file.projectId !== projectId) {
      res.status(404).json({ message: 'File not found' });
      return;
    }

    const canDelete = file.uploadedBy === userId || access.isLeader || access.isExec;
    if (!canDelete) {
      res.status(403).json({
        message: 'Access denied. Only the uploader, project leader, or an executive can delete this file.',
      });
      return;
    }

    await prisma.projectFile.delete({ where: { id: file.id } });
    await deleteStoredProjectFile(file.storedName);

    await logActivity({
      actorId: userId,
      action: ACTIVITY_ACTIONS.PROJECT_FILE_DELETED,
      summary: `Deleted "${file.originalName}" from project "${access.project.title}"`,
      targetType: 'PROJECT_FILE',
      targetId: file.id,
      metadata: {
        projectId,
        fileName: file.originalName,
        size: file.size,
        mimeType: file.mimeType,
      },
    });

    res.json({ success: true, message: 'File deleted' });
  } catch (err) {
    console.error('[projectFiles/deleteProjectFile]', err);
    res.status(500).json({ message: 'Failed to delete file' });
  }
}

// GET /api/projects/:projectId/file-links
export async function getProjectFileLinks(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.userId as string;
    const access = getProjectAccess(res);

    const links = await prisma.projectFileLink.findMany({
      where: { projectId },
      include: { creator: { select: UPLOADER_SELECT } },
      orderBy: { createdAt: 'desc' },
    });

    res.json(
      links.map((link) => serializeProjectFileLink(link as ProjectFileLinkRow, access, userId)),
    );
  } catch (err) {
    console.error('[projectFiles/getProjectFileLinks]', err);
    res.status(500).json({ message: 'Failed to fetch links' });
  }
}

// POST /api/projects/:projectId/file-links { url, title? }
export async function addProjectFileLink(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const userId = req.userId as string;
    const access = getProjectAccess(res);

    const urlResult = sanitizeProjectLinkUrl(req.body?.url);
    if ('error' in urlResult) {
      res.status(400).json({ message: urlResult.error });
      return;
    }

    const titleResult = sanitizeProjectLinkTitle(req.body?.title, urlResult.url);
    if ('error' in titleResult) {
      res.status(400).json({ message: titleResult.error });
      return;
    }

    const link = (await prisma.projectFileLink.create({
      data: {
        projectId,
        title: titleResult.title,
        url: urlResult.url,
        createdBy: userId,
      },
      include: { creator: { select: UPLOADER_SELECT } },
    })) as ProjectFileLinkRow;

    await logActivity({
      actorId: userId,
      action: ACTIVITY_ACTIONS.PROJECT_FILE_LINK_ADDED,
      summary: `Added link "${link.title}" to project "${access.project.title}"`,
      targetType: 'PROJECT_FILE_LINK',
      targetId: link.id,
      metadata: {
        projectId,
        title: link.title,
        url: link.url,
      },
    });

    try {
      const recipients = new Map<string, string>();
      for (const member of access.project.members) {
        recipients.set(member.userId, member.user.role);
      }
      if (access.project.leader) {
        recipients.set(access.project.leader.id, access.project.leader.role);
      }
      recipients.delete(userId);

      if (recipients.size > 0) {
        const creatorName = link.creator?.name || 'A team member';
        await createNotifications(
          Array.from(recipients.entries()).map(([recipientId, role]) => ({
            userId: recipientId,
            type: 'PROJECT_FILE' as const,
            title: `New file link added to "${access.project.title}"`,
            body: `${creatorName} added "${link.title}" (${link.url})`.slice(0, 500),
            linkPath: `${roleBasePath(role)}/projects/${projectId}`,
            entityId: projectId,
          })),
        );
      }
    } catch (err) {
      // Notifications are best-effort and must not fail the add-link response.
      console.error('[projectFiles/addProjectFileLink] failed to notify members:', err);
    }

    res.status(201).json({
      link: serializeProjectFileLink(link, access, userId),
      message: 'Link added successfully.',
    });
  } catch (err) {
    console.error('[projectFiles/addProjectFileLink]', err);
    res.status(500).json({ message: 'Failed to add link' });
  }
}

// DELETE /api/projects/:projectId/file-links/:linkId
export async function deleteProjectFileLink(req: AuthRequest, res: Response): Promise<void> {
  try {
    const projectId = req.params.projectId as string;
    const linkId = req.params.linkId as string;
    const userId = req.userId as string;
    const access = getProjectAccess(res);

    const link = await prisma.projectFileLink.findUnique({ where: { id: linkId } });
    if (!link || link.projectId !== projectId) {
      res.status(404).json({ message: 'Link not found' });
      return;
    }

    const canDelete = link.createdBy === userId || access.isLeader || access.isExec;
    if (!canDelete) {
      res.status(403).json({
        message: 'Access denied. Only the person who added this link, the project leader, or an executive can delete this link.',
      });
      return;
    }

    await prisma.projectFileLink.delete({ where: { id: link.id } });

    await logActivity({
      actorId: userId,
      action: ACTIVITY_ACTIONS.PROJECT_FILE_LINK_DELETED,
      summary: `Deleted link "${link.title}" from project "${access.project.title}"`,
      targetType: 'PROJECT_FILE_LINK',
      targetId: link.id,
      metadata: {
        projectId,
        title: link.title,
        url: link.url,
      },
    });

    res.json({ success: true, message: 'Link deleted' });
  } catch (err) {
    console.error('[projectFiles/deleteProjectFileLink]', err);
    res.status(500).json({ message: 'Failed to delete link' });
  }
}
