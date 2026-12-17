import express from 'express';
import multer from 'multer';
import { asyncHandler } from '../middleware/errorHandler.js';
import { resolvePortalSession } from '../middleware/auth.js';
import { getStorageAdapter, validateUploadFile } from '../services/storage.js';
import { env } from '../config/env.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024 }
});

router.post(
  '/uploads',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    // Allow authenticated buyer, seller, or admin upload
    const buyer = await resolvePortalSession(req, 'BUYER');
    const seller = await resolvePortalSession(req, 'SELLER');
    const admin = await resolvePortalSession(req, 'ADMIN');
    if (!buyer && !seller && !admin) {
      return res.status(401).json({ success: false, message: 'Authentication required to upload files.' });
    }

    const ext = validateUploadFile(req.file);
    const folder = String(req.body?.folder || 'general');
    const adapter = getStorageAdapter();
    const stored = await adapter.putObject({
      buffer: req.file.buffer,
      ext,
      folder
    });

    res.status(201).json({ success: true, file: stored });
  })
);

export default router;
