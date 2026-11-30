import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";

const PROGRESS_UPLOAD_FOLDER = "harvestaiq/progress";

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      process.env.CLOUDINARY_API_KEY?.trim() &&
      process.env.CLOUDINARY_API_SECRET?.trim()
  );
}

function getConfiguredCloudinary() {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME?.trim(),
    api_key: process.env.CLOUDINARY_API_KEY?.trim(),
    api_secret: process.env.CLOUDINARY_API_SECRET?.trim(),
    secure: true,
  });
  return cloudinary;
}

/**
 * Uploads an image Buffer to Cloudinary (`harvestaiq/progress`) with automatic
 * format/quality optimization and returns the HTTPS URL + public ID.
 */
export async function uploadProgressImageToCloudinary(
  buffer: Buffer
): Promise<{ secureUrl: string; publicId: string }> {
  const client = getConfiguredCloudinary();

  const result = await new Promise<UploadApiResponse>((resolve, reject) => {
    const uploadStream = client.uploader.upload_stream(
      {
        folder: PROGRESS_UPLOAD_FOLDER,
        resource_type: "image",
        fetch_format: "auto",
        quality: "auto",
        unique_filename: true,
      },
      (error, uploadResult) => {
        if (error || !uploadResult) {
          reject(error ?? new Error("Cloudinary returned an empty response."));
          return;
        }
        resolve(uploadResult);
      }
    );

    uploadStream.end(buffer);
  });

  return {
    secureUrl: result.secure_url,
    publicId: result.public_id,
  };
}

/**
 * Extracts the Cloudinary `public_id` from a `res.cloudinary.com` delivery URL,
 * skipping any transformation segments and optional `v<digits>` version prefix.
 */
export function extractCloudinaryPublicId(imageUrl: string): string | null {
  try {
    const parsed = new URL(imageUrl);
    if (
      parsed.hostname !== "res.cloudinary.com" &&
      !parsed.hostname.endsWith(".cloudinary.com")
    ) {
      return null;
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    const uploadIdx = segments.findIndex((seg) => seg === "upload");
    if (uploadIdx === -1 || uploadIdx + 1 >= segments.length) {
      return null;
    }

    const afterUpload = segments.slice(uploadIdx + 1);
    let cursor = 0;

    // Skip comma-delimited or standard transformation segments (e.g., f_auto,q_auto)
    while (
      cursor < afterUpload.length - 1 &&
      !afterUpload[cursor].match(/^v\d+$/) &&
      (afterUpload[cursor].includes(",") ||
        /^(?:[a-z]{1,3}_[^/]+)$/.test(afterUpload[cursor]))
    ) {
      cursor += 1;
    }

    // Skip optional Cloudinary asset version segment (v1730000000)
    if (cursor < afterUpload.length && /^v\d+$/.test(afterUpload[cursor])) {
      cursor += 1;
    }

    if (cursor >= afterUpload.length) {
      return null;
    }

    const joined = afterUpload.slice(cursor).join("/");
    const withoutExt = joined.replace(/\.[a-zA-Z0-9]+$/, "");
    return withoutExt.length > 0 ? withoutExt : null;
  } catch {
    return null;
  }
}

/**
 * Deletes a Cloudinary image referenced by its delivery URL when Cloudinary is configured.
 */
export async function deleteCloudinaryImageByUrl(
  imageUrl: string
): Promise<void> {
  if (!isCloudinaryConfigured()) {
    return;
  }

  const publicId = extractCloudinaryPublicId(imageUrl);
  if (!publicId) {
    return;
  }

  try {
    const client = getConfiguredCloudinary();
    await client.uploader.destroy(publicId, {
      resource_type: "image",
      invalidate: true,
    });
  } catch (error) {
    console.error("Failed to delete Cloudinary asset:", publicId, error);
  }
}
