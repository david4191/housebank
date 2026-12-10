'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const sharp = require('sharp');
const { env } = require('../config/env');
const { logger } = require('./logger');

const PUBLIC_ROOT = path.join(__dirname, '..', '..', 'public');
const PUBLIC_UPLOADS_DIR = path.resolve(
  process.env.PUBLIC_UPLOADS_DIR || path.join(PUBLIC_ROOT, 'uploads')
);
const STORAGE_ROOT = path.join(__dirname, '..', '..', 'storage');

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOCUMENT_MIME = new Set(['image/jpeg', 'image/png', 'application/pdf']);

// file-type is ESM-only (v17+) while this project stays CommonJS for
// broad compatibility with cPanel's Node.js Selector/Passenger — so it's
// loaded via dynamic import() and cached, rather than require(). This is
// the CURRENT (patched) major version deliberately: file-type 13-21.3.0
// has a known infinite-loop DoS in its ASF parser
// (GHSA-5v7r-6r5c-r473). Sniffing the real file content (not trusting
// the client's declared MIME type or filename extension) is the whole
// point of this module, so this dependency has to be current.
let fileTypeModulePromise = null;
function getFileType() {
  if (!fileTypeModulePromise) {
    fileTypeModulePromise = import('file-type');
  }
  return fileTypeModulePromise;
}

/**
 * Multer configured with memoryStorage (not diskStorage) — files land as
 * an in-memory Buffer, not on disk, so we can sniff and validate the
 * REAL content type before anything ever touches the filesystem. This
 * mirrors the PHP version's approach: never trust the client-supplied
 * filename, extension, or Content-Type header.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.UPLOAD_MAX_SIZE, files: 15 },
});

const PROPERTY_IMAGE_MAX_SIZE = 2 * 1024 * 1024;
const propertyImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: PROPERTY_IMAGE_MAX_SIZE, files: 15 },
}).array('images', 15);

function uploadPropertyImages(req, res, next) {
  propertyImageUpload(req, res, (err) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      const validationError = new Error('Each property image must be 2 MB or smaller.');
      validationError.status = 422;
      validationError.field = 'images';
      return next(validationError);
    }
    return next(err);
  });
}

function randomFilename(ext) {
  return `${crypto.randomBytes(16).toString('hex')}.${ext}`;
}

function extForMime(mime) {
  return { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[mime];
}

/**
 * Store a PUBLIC image (property photo, avatar, company logo).
 * Re-encodes through sharp, which decodes and re-draws the pixel data —
 * anything in the original file that isn't genuine image data (a
 * polyglot payload, embedded script, malformed trailer bytes) does not
 * survive the round trip. Also caps dimensions so a 40MP phone photo
 * doesn't chew through a shared-hosting storage quota.
 *
 * @param {Buffer} buffer
 * @param {string} subfolder e.g. "properties"
 * @returns {Promise<string>} relative path under public/, e.g. "uploads/properties/xxxx.jpg"
 */
async function storeImage(buffer, subfolder) {
  const { fileTypeFromBuffer } = await getFileType();
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_IMAGE_MIME.has(detected.mime)) {
    const err = new Error('Only JPG, PNG or WEBP images are allowed.');
    err.status = 422;
    err.field = 'file';
    throw err;
  }

  const outputExt = detected.mime === 'image/png' ? 'png' : 'jpg';
  const filename = randomFilename(outputExt);
  const destDir = path.join(PUBLIC_UPLOADS_DIR, subfolder);
  const destPath = path.join(destDir, filename);

  let outputBuffer;
  try {
    const image = sharp(buffer, { limitInputPixels: 100_000_000 }).rotate().resize({
      width: 2000,
      height: 2000,
      fit: 'inside',
      withoutEnlargement: true,
    });
    outputBuffer = detected.mime === 'image/png'
      ? await image.png().toBuffer()
      : await image.jpeg({ quality: 85 }).toBuffer();
  } catch {
    const err = new Error('Uploaded file is not a valid image.');
    err.status = 422;
    err.field = 'file';
    throw err;
  }

  fs.mkdirSync(destDir, { recursive: true });
  fs.writeFileSync(destPath, outputBuffer, { mode: 0o644 });
  fs.chmodSync(destPath, 0o644);

  return path.posix.join('uploads', subfolder, filename);
}

async function deletePropertyImage(filePath) {
  const normalizedPath = filePath.replace(/\\/g, '/');
  const prefix = 'uploads/properties/';
  if (!normalizedPath.startsWith(prefix)) {
    const err = new Error('Stored property image path is invalid.');
    err.status = 500;
    throw err;
  }

  const targetPath = path.resolve(PUBLIC_UPLOADS_DIR, normalizedPath.slice('uploads/'.length));
  const relativePath = path.relative(PUBLIC_UPLOADS_DIR, targetPath);
  if (
    !relativePath
    || relativePath === '..'
    || relativePath.startsWith(`..${path.sep}`)
    || path.isAbsolute(relativePath)
  ) {
    const err = new Error('Stored property image path is invalid.');
    err.status = 500;
    throw err;
  }

  try {
    await fs.promises.unlink(targetPath);
  } catch (err) {
    if (err.code === 'ENOENT') return;
    throw err;
  }
}

/**
 * Store a PRIVATE/sensitive document (government ID, CAC certificate,
 * title deed, proof of payment). Lands under storage/ — outside the web
 * root — and is only ever readable through an authenticated, ownership-
 * checked download route. Never re-encoded (can't re-draw a PDF the way
 * we re-draw an image), so validation here rests entirely on real
 * content-type sniffing plus the size cap.
 *
 * @returns {Promise<string>} absolute path on disk (stored as-is in the DB column)
 */
async function storeDocument(buffer, subfolder) {
  const { fileTypeFromBuffer } = await getFileType();
  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_DOCUMENT_MIME.has(detected.mime)) {
    const err = new Error('Only JPG, PNG or PDF documents are allowed.');
    err.status = 422;
    err.field = 'file';
    throw err;
  }

  const ext = extForMime(detected.mime);
  const filename = randomFilename(ext);
  const destDir = path.join(STORAGE_ROOT, 'uploads', 'documents', subfolder);
  fs.mkdirSync(destDir, { recursive: true, mode: 0o750 });
  const destPath = path.join(destDir, filename);

  fs.writeFileSync(destPath, buffer, { mode: 0o640 });
  logger.info('Document stored', { path: destPath });

  return destPath;
}

module.exports = {
  upload,
  uploadPropertyImages,
  storeImage,
  deletePropertyImage,
  storeDocument,
  PUBLIC_UPLOADS_DIR,
  STORAGE_ROOT,
};
