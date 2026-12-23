import { getSupabaseAdminClient } from '../db/supabaseClient';

export const NITRO_SITE_IMAGES_BUCKET = 'nitro-site-images';
export const ALLOWED_STORAGE_IMAGE_MIMES = [
  'image/png',
  'image/webp',
  'image/jpeg',
  'image/gif',
  'image/avif',
];
export const MAX_STORAGE_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

const SUPABASE_PUBLIC_MARKER = `/storage/v1/object/public/${NITRO_SITE_IMAGES_BUCKET}/`;

/**
 * Checks if the permanent Supabase Storage bucket for lossless storefront images exists.
 */
export async function checkNitroSiteImagesBucket(): Promise<{
  available: boolean;
  exists: boolean;
  bucketName: string;
}> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return { available: false, exists: false, bucketName: NITRO_SITE_IMAGES_BUCKET };
  }

  const { data, error } = await admin.storage.listBuckets();
  if (error || !Array.isArray(data)) {
    return { available: false, exists: false, bucketName: NITRO_SITE_IMAGES_BUCKET };
  }

  const exists = data.some((b) => b.name === NITRO_SITE_IMAGES_BUCKET || b.id === NITRO_SITE_IMAGES_BUCKET);
  return { available: true, exists, bucketName: NITRO_SITE_IMAGES_BUCKET };
}

/**
 * Creates the public-read `nitro-site-images` bucket restricted strictly to raster image MIME types.
 * Writes are allowed ONLY through our authenticated server route using SUPABASE_SECRET_KEY.
 */
export async function ensureNitroSiteImagesBucket(): Promise<{
  ok: boolean;
  created: boolean;
  bucketName: string;
  message: string;
}> {
  const admin = getSupabaseAdminClient();
  if (!admin) {
    return {
      ok: false,
      created: false,
      bucketName: NITRO_SITE_IMAGES_BUCKET,
      message: 'Server-side Supabase secret client is not configured.',
    };
  }

  const status = await checkNitroSiteImagesBucket();
  if (!status.available) {
    return {
      ok: false,
      created: false,
      bucketName: NITRO_SITE_IMAGES_BUCKET,
      message: 'Unable to list Supabase Storage buckets.',
    };
  }

  if (status.exists) {
    return {
      ok: true,
      created: false,
      bucketName: NITRO_SITE_IMAGES_BUCKET,
      message: `Bucket "${NITRO_SITE_IMAGES_BUCKET}" already exists.`,
    };
  }

  const { error } = await admin.storage.createBucket(NITRO_SITE_IMAGES_BUCKET, {
    public: true,
    fileSizeLimit: MAX_STORAGE_FILE_SIZE_BYTES,
    allowedMimeTypes: ALLOWED_STORAGE_IMAGE_MIMES,
  });

  if (error) {
    return {
      ok: false,
      created: false,
      bucketName: NITRO_SITE_IMAGES_BUCKET,
      message: error.message || 'Failed to create Storage bucket.',
    };
  }

  return {
    ok: true,
    created: true,
    bucketName: NITRO_SITE_IMAGES_BUCKET,
    message: `Created public image bucket "${NITRO_SITE_IMAGES_BUCKET}" (25 MB limit, raster images only).`,
  };
}

/**
 * Uploads an already-lossless-compressed image buffer to Supabase Storage if the bucket exists.
 * Returns null cleanly when the bucket is not yet created so local disk fallback continues seamlessly.
 */
export async function uploadLosslessImageToSupabase(options: {
  buffer: Buffer;
  filename: string;
  contentType: string;
  folder?: string;
}): Promise<{ publicUrl: string; storagePath: string } | null> {
  const admin = getSupabaseAdminClient();
  if (!admin) return null;

  const status = await checkNitroSiteImagesBucket();
  if (!status.exists) return null;

  const safeFolder = options.folder
    ? options.folder.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
    : '';
  const objectPath = safeFolder ? `${safeFolder}/${options.filename}` : options.filename;

  const { error } = await admin.storage
    .from(NITRO_SITE_IMAGES_BUCKET)
    .upload(objectPath, options.buffer, {
      contentType: options.contentType,
      cacheControl: '31536000',
      upsert: true,
    });

  if (error) {
    console.warn('[SupabaseStorage] Upload failed, using local fallback:', error.message);
    return null;
  }

  const { data } = admin.storage.from(NITRO_SITE_IMAGES_BUCKET).getPublicUrl(objectPath);
  if (!data?.publicUrl) return null;

  return {
    publicUrl: data.publicUrl,
    storagePath: `supabase://${NITRO_SITE_IMAGES_BUCKET}/${objectPath}`,
  };
}

/**
 * Safely deletes a previously uploaded storefront image from Supabase Storage when replaced/reset.
 * Strictly ignores non-Supabase URLs and path traversal attempts.
 */
export function deleteSupabaseSiteImageIfManaged(imageUrlOrPath?: string | null): void {
  if (!imageUrlOrPath || typeof imageUrlOrPath !== 'string') return;

  let objectPath = '';
  const supabaseScheme = `supabase://${NITRO_SITE_IMAGES_BUCKET}/`;
  if (imageUrlOrPath.startsWith(supabaseScheme)) {
    objectPath = imageUrlOrPath.slice(supabaseScheme.length).split('?')[0];
  } else {
    const markerIdx = imageUrlOrPath.indexOf(SUPABASE_PUBLIC_MARKER);
    if (markerIdx !== -1) {
      objectPath = decodeURIComponent(
        imageUrlOrPath.slice(markerIdx + SUPABASE_PUBLIC_MARKER.length).split('?')[0]
      );
    }
  }

  if (!objectPath || objectPath.includes('..') || objectPath.startsWith('/')) {
    return;
  }

  const admin = getSupabaseAdminClient();
  if (!admin) return;

  void admin.storage
    .from(NITRO_SITE_IMAGES_BUCKET)
    .remove([objectPath])
    .catch((err) => {
      console.warn('[SupabaseStorage] Failed to remove old asset:', objectPath, err);
    });
}
