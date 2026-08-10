import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { verifyToken } from '../middleware/auth';
import { uploadFile, uploadAuth } from '../controllers/upload.controller';
import { upload } from '../lib/upload';

const router = Router();

/**
 * Turns multer's rejections into a normal JSON 400.
 *
 * Without this, a blocked extension or an oversized file rejects inside the
 * middleware and falls through to Express's default handler, which answers with
 * an HTML error page and a 500. The client's axios layer would surface that as
 * "Upload failed" with no reason, so the user has no idea their 30MB video was
 * simply too big.
 */
function handleUpload(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'That file is larger than the 20MB limit.'
          : `Upload rejected: ${err.message}`;
      res.status(400).json({ message });
      return;
    }
    if (err) {
      // Our own fileFilter error — its message already names the extension.
      res.status(400).json({ message: err instanceof Error ? err.message : 'Upload rejected.' });
      return;
    }
    next();
  });
}

router.post('/', verifyToken, handleUpload, uploadFile);
router.get('/auth', verifyToken, uploadAuth);

export default router;
