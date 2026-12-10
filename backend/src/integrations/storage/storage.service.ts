import { Injectable, Logger, HttpStatus } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { DomainException } from '../../common/filters/http-exception.filter';
import { hmacSha256Hex, timingSafeEqualHex } from '../../common/utils/crypto.util';
import { loadEnv } from '../../config/env.config';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};
const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

@Injectable()
export class StorageProviderService {
  private readonly logger = new Logger(StorageProviderService.name);
  private readonly uploadRoot = path.resolve(process.cwd(), 'uploads');

  constructor() {
    fs.mkdirSync(this.uploadRoot, { recursive: true });
  }

  private normalizeSafeKey(fileKey: string): string {
    const clean = String(fileKey || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!clean || clean.includes('..') || !/^[a-zA-Z0-9_\-/:.]+$/.test(clean)) {
      throw new DomainException('INVALID_FILE_KEY', 'Invalid storage file key.', HttpStatus.BAD_REQUEST);
    }
    const resolved = path.resolve(this.uploadRoot, clean);
    if (!resolved.startsWith(this.uploadRoot + path.sep)) {
      throw new DomainException('INVALID_FILE_KEY', 'Unsafe file key path.', HttpStatus.BAD_REQUEST);
    }
    return clean;
  }

  createSignedUpload(params: {
    ownerId: string;
    purpose: 'avatar' | 'kyc_doc' | 'parcel_pod' | 'claim_evidence' | 'support';
    mimeType: string;
    sizeBytes: number;
  }): { uploadUrl: string; fileKey: string; maxBytes: number; expiresInSeconds: number; publicAccessible: boolean } {
    const env = loadEnv();
    const isDoc = params.purpose === 'kyc_doc' || params.purpose === 'support';
    const allowedSet = isDoc ? ALLOWED_DOC_MIMES : ALLOWED_IMAGE_MIMES;
    if (!allowedSet.has(params.mimeType)) {
      throw new DomainException('UNSUPPORTED_MIME_TYPE', `Unsupported MIME type "${params.mimeType}" for ${params.purpose}`, HttpStatus.BAD_REQUEST);
    }
    const maxBytes = isDoc ? 10 * 1024 * 1024 : 5 * 1024 * 1024;
    if (params.sizeBytes <= 0 || params.sizeBytes > maxBytes) {
      throw new DomainException('INVALID_FILE_SIZE', `File size must be between 1 byte and ${maxBytes} bytes.`, HttpStatus.BAD_REQUEST);
    }

    const ext = EXT_BY_MIME[params.mimeType] || 'bin';
    const safeOwner = params.ownerId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileKey = `${params.purpose}/${safeOwner}/${uuidv4()}.${ext}`;
    const base =
      env.STORAGE_PROVIDER === 's3' && env.STORAGE_ENDPOINT
        ? `${env.STORAGE_ENDPOINT.replace(/\/$/, '')}/${env.STORAGE_BUCKET}`
        : `${env.PUBLIC_API_URL}/api/v1/storage/files`;

    if (env.STORAGE_PROVIDER === 's3' && (!env.STORAGE_ACCESS_KEY || !env.STORAGE_SECRET_KEY)) {
      this.logger.warn('S3 storage selected without credentials; falling back to local backend storage.');
    }

    return {
      uploadUrl: `${base}?key=${encodeURIComponent(fileKey)}`,
      fileKey,
      maxBytes,
      expiresInSeconds: 300,
      publicAccessible: params.purpose === 'avatar',
    };
  }

  async saveBase64Upload(params: {
    ownerId: string;
    purpose: 'avatar' | 'kyc_doc' | 'parcel_pod' | 'claim_evidence' | 'support';
    mimeType: string;
    base64Data: string;
    fileKey?: string;
  }): Promise<{ fileKey: string; mimeType: string; sizeBytes: number; viewUrl: string }> {
    const rawB64 = String(params.base64Data || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!rawB64) {
      throw new DomainException('EMPTY_UPLOAD', 'Uploaded file content is empty.', HttpStatus.BAD_REQUEST);
    }
    const buf = Buffer.from(rawB64, 'base64');
    const signed = this.createSignedUpload({
      ownerId: params.ownerId,
      purpose: params.purpose,
      mimeType: params.mimeType,
      sizeBytes: buf.length,
    });
    const finalKey = params.fileKey ? this.normalizeSafeKey(params.fileKey) : signed.fileKey;
    const targetPath = path.resolve(this.uploadRoot, finalKey);
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.promises.writeFile(targetPath, buf);
    return {
      fileKey: finalKey,
      mimeType: params.mimeType,
      sizeBytes: buf.length,
      viewUrl: this.createSignedViewUrl(finalKey),
    };
  }

  createSignedViewUrl(fileKey: string, ttlSeconds = 3600): string {
    const env = loadEnv();
    const safeKey = this.normalizeSafeKey(fileKey);
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = hmacSha256Hex(`view:${safeKey}:${exp}`, env.OTP_HMAC_SECRET);
    return `/api/v1/storage/view?key=${encodeURIComponent(safeKey)}&exp=${exp}&sig=${sig}`;
  }

  verifySignedView(fileKey: string, expStr: string, sig: string): string {
    const env = loadEnv();
    const safeKey = this.normalizeSafeKey(fileKey);
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp * 1000 < Date.now()) {
      throw new DomainException('VIEW_URL_EXPIRED', 'Signed file URL expired.', HttpStatus.UNAUTHORIZED);
    }
    const expected = hmacSha256Hex(`view:${safeKey}:${exp}`, env.OTP_HMAC_SECRET);
    if (!sig || sig.length !== expected.length || !timingSafeEqualHex(sig, expected)) {
      throw new DomainException('VIEW_URL_INVALID', 'Invalid file signature.', HttpStatus.UNAUTHORIZED);
    }
    return safeKey;
  }

  async readFileBuffer(fileKey: string): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const safeKey = this.normalizeSafeKey(fileKey);
    const fullPath = path.resolve(this.uploadRoot, safeKey);
    if (!fs.existsSync(fullPath)) {
      throw new DomainException('FILE_NOT_FOUND', 'Uploaded file not found on storage.', HttpStatus.NOT_FOUND);
    }
    const buffer = await fs.promises.readFile(fullPath);
    const ext = path.extname(fullPath).replace('.', '').toLowerCase();
    return {
      buffer,
      mimeType: MIME_BY_EXT[ext] || 'application/octet-stream',
      filename: path.basename(fullPath),
    };
  }
}
