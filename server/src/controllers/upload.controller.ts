import { Request, Response } from 'express';
import { imagekit } from '../lib/imagekit';

export async function uploadFile(req: Request, res: Response): Promise<void> {
  try {
    if (!req.file) {
      res.status(400).json({ message: 'No file provided' });
      return;
    }

    const result = await imagekit.upload({
      file: req.file.buffer,
      fileName: req.file.originalname,
      folder: '/gfix-portal',
    });

    res.json({
      url: result.url,
      fileId: result.fileId,
      name: result.name,
      size: result.size,
    });
  } catch (err) {
    console.error('[upload/uploadFile]', err);
    res.status(500).json({ message: 'Upload failed' });
  }
}

export async function uploadAuth(req: Request, res: Response): Promise<void> {
  try {
    const auth = imagekit.getAuthenticationParameters();
    res.json(auth);
  } catch (err) {
    console.error('[upload/auth]', err);
    res.status(500).json({ message: 'Auth failed' });
  }
}
