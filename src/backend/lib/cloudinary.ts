import { v2 as cloudinary } from "cloudinary";

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
  );
}

function configureCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });

  return cloudinary;
}

export type UploadedImageAsset = {
  secureUrl: string;
  publicId: string;
  format: string;
  width: number | null;
  height: number | null;
  bytes: number;
};

const ALLOWED_FORMATS = ["jpg", "jpeg", "png", "webp", "gif"];

/**
 * Upload an image buffer and return the full Cloudinary asset metadata
 * (Phase 07.2 media library records). Used for both covers and in-body
 * images; the caller has already validated size + magic bytes.
 */
export async function uploadImageAsset(
  buffer: Buffer,
  folder: string,
): Promise<UploadedImageAsset> {
  const client = configureCloudinary();

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        allowed_formats: ALLOWED_FORMATS,
      },
      (error, result) => {
        if (error || !result?.secure_url || !result?.public_id) {
          reject(
            error ??
              new Error("Cloudinary did not return an image URL."),
          );
          return;
        }

        resolve({
          secureUrl: result.secure_url,
          publicId: result.public_id,
          format: result.format ?? "unknown",
          width: typeof result.width === "number" ? result.width : null,
          height: typeof result.height === "number" ? result.height : null,
          bytes:
            typeof result.bytes === "number"
              ? result.bytes
              : buffer.byteLength,
        });
      },
    );

    stream.end(buffer);
  });
}

export async function uploadCoverImage(buffer: Buffer): Promise<string> {
  const asset = await uploadImageAsset(buffer, "inkspace/covers");
  return asset.secureUrl;
}

/**
 * Delete an asset by public id. Resolves true when the asset is gone
 * (including "not found", which makes retries after a partial failure
 * safe); resolves false/throws on provider errors so callers keep the
 * database row and can retry.
 */
export async function destroyImageAsset(publicId: string): Promise<boolean> {
  const client = configureCloudinary();
  const result = await client.uploader.destroy(publicId, {
    resource_type: "image",
    // Without invalidation the CDN can keep serving the cached asset
    // at the same URL after deletion.
    invalidate: true,
  });
  return result?.result === "ok" || result?.result === "not found";
}
