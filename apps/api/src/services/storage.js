import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';

const ALLOWED_MIME_EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf'
};

export function validateUploadFile(file) {
  if (!file) {
    const err = new Error('No file uploaded');
    err.statusCode = 400;
    throw err;
  }
  const ext = ALLOWED_MIME_EXT[file.mimetype];
  if (!ext) {
    const err = new Error('Unsupported file type. Allowed: JPEG, PNG, WEBP, SVG, PDF.');
    err.statusCode = 400;
    throw err;
  }
  if (file.size > env.maxUploadMb * 1024 * 1024) {
    const err = new Error(`File exceeds maximum size of ${env.maxUploadMb} MB.`);
    err.statusCode = 400;
    throw err;
  }
  return ext;
}

class LocalStorageAdapter {
  constructor(baseDir) {
    this.baseDir = baseDir;
  }

  async putObject({ buffer, ext, folder = 'general' }) {
    const safeFolder = path.basename(folder).replace(/[^a-zA-Z0-9_-]/g, '');
    const targetDir = path.join(this.baseDir, safeFolder);
    await fs.mkdir(targetDir, { recursive: true });
    const filename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
    const fullPath = path.join(targetDir, filename);
    await fs.writeFile(fullPath, buffer);
    return {
      driver: 'local',
      key: `${safeFolder}/${filename}`,
      url: `/uploads/${safeFolder}/${filename}`
    };
  }
}

class S3StorageAdapter {
  constructor() {
    this.bucket = process.env.S3_BUCKET || '';
    this.region = process.env.S3_REGION || 'ap-south-1';
    this.endpoint = process.env.S3_ENDPOINT || '';
  }

  async putObject({ buffer, ext, folder = 'general' }) {
    if (!this.bucket || !process.env.S3_ACCESS_KEY_ID || !process.env.S3_SECRET_ACCESS_KEY) {
      throw new Error('S3 storage driver configured without S3_BUCKET / credentials. Use STORAGE_DRIVER=local for local runs.');
    }
    const safeFolder = path.basename(folder).replace(/[^a-zA-Z0-9_-]/g, '');
    const key = `${safeFolder}/${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
    // Adapter hook: signed AWS SigV4 PutObject implementation goes here when live bucket is attached.
    void buffer;
    return {
      driver: 's3',
      key,
      url: this.endpoint
        ? `${this.endpoint.replace(/\/$/, '')}/${this.bucket}/${key}`
        : `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key}`
    };
  }
}

export function getStorageAdapter() {
  if (env.storageDriver === 's3') {
    return new S3StorageAdapter();
  }
  return new LocalStorageAdapter(env.uploadDir);
}
