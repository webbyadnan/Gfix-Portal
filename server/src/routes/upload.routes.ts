import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { uploadFile, uploadAuth } from '../controllers/upload.controller';
import { upload } from '../lib/upload';

const router = Router();

router.post('/', verifyToken, upload.single('file'), uploadFile);
router.get('/auth', verifyToken, uploadAuth);

export default router;
