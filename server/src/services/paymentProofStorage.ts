import { supabaseAdmin } from '../config/supabase';

export const PAYMENT_PROOFS_BUCKET = 'payment-proofs';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const MAX_BYTES = 10 * 1024 * 1024;

export class PaymentProofStorageError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'PaymentProofStorageError';
    this.statusCode = statusCode;
  }
}

function normalizeContentType(value: string): string {
  const clean = String(value || '').trim().toLowerCase();
  if (clean === 'image/jpg') return 'image/jpeg';
  return clean;
}

function extensionForContentType(contentType: string): string {
  switch (contentType) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/gif':
      return 'gif';
    case 'image/avif':
      return 'avif';
    default:
      return 'jpg';
  }
}

function sanitizeFileName(fileName: unknown, contentType: string): string {
  const raw = String(fileName || '').trim();
  const safe = raw
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  if (safe) {
    return /\.[a-z0-9]{2,5}$/i.test(safe)
      ? safe
      : `${safe}.${extensionForContentType(contentType)}`;
  }
  return `payment-proof.${extensionForContentType(contentType)}`;
}

export interface UploadedPaymentProofImage {
  path: string;
  url: string;
  contentType: string;
}

export async function uploadPaymentProofImage(input: {
  tranId: string;
  data: string;
  fileName?: string;
  contentType?: string;
}): Promise<UploadedPaymentProofImage> {
  const rawData = String(input.data || '').trim();
  if (!rawData) {
    throw new PaymentProofStorageError('Payment screenshot is empty.');
  }

  const dataUrlMatch = rawData.match(/^data:([^;]+);base64,(.*)$/s);
  const resolvedContentType = normalizeContentType(
    dataUrlMatch ? dataUrlMatch[1] : String(input.contentType || 'image/jpeg')
  );

  if (!ALLOWED_IMAGE_TYPES.has(resolvedContentType)) {
    throw new PaymentProofStorageError(
      'Unsupported image type. Use JPG, PNG, WebP, GIF, or AVIF.'
    );
  }

  const cleanBase64 = (dataUrlMatch ? dataUrlMatch[2] : rawData).replace(/\s/g, '');
  if (!cleanBase64) {
    throw new PaymentProofStorageError('Payment screenshot is empty.');
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (!buffer.length) {
    throw new PaymentProofStorageError('Payment screenshot is empty.');
  }
  if (buffer.length > MAX_BYTES) {
    throw new PaymentProofStorageError('Payment screenshot must be 10MB or smaller.', 413);
  }

  const safeTranId = String(input.tranId || 'order')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 40);
  const safeFileName = sanitizeFileName(input.fileName, resolvedContentType);
  const storagePath = `proofs/${safeTranId}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}-${safeFileName}`;

  const bucket = supabaseAdmin.storage.from(PAYMENT_PROOFS_BUCKET);
  const upload = () =>
    bucket.upload(storagePath, buffer, {
      contentType: resolvedContentType,
      upsert: false,
    });

  let { error: uploadError } = await upload();

  // Convenience for environments where only the migration columns were applied
  // manually: create the public bucket on first use when it is missing.
  if (uploadError && /bucket.*not found|not found.*bucket/i.test(uploadError.message)) {
    const { error: createError } = await supabaseAdmin.storage.createBucket(PAYMENT_PROOFS_BUCKET, {
      public: true,
    });
    if (createError && !/already exists|duplicate/i.test(createError.message)) {
      throw new PaymentProofStorageError(
        `Could not prepare payment-proof storage: ${createError.message}`,
        500
      );
    }
    ({ error: uploadError } = await upload());
  }

  if (uploadError) {
    throw new PaymentProofStorageError(
      `Failed to upload payment screenshot: ${uploadError.message}`,
      500
    );
  }

  const { data: publicUrlData } = bucket.getPublicUrl(storagePath);
  return {
    path: storagePath,
    url: publicUrlData.publicUrl,
    contentType: resolvedContentType,
  };
}

export async function removePaymentProofImage(path?: string | null): Promise<void> {
  if (!path) return;
  try {
    await supabaseAdmin.storage.from(PAYMENT_PROOFS_BUCKET).remove([path]);
  } catch {
    // Best-effort cleanup only.
  }
}
