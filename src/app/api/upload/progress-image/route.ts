import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import {
  isCloudinaryConfigured,
  uploadProgressImageToCloudinary,
} from "@/lib/cloudinary";
import { requireProgressActor } from "@/lib/crop-progress";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function matchesImageSignature(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;

  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }

  return false;
}

export async function POST(request: Request) {
  try {
    const authResult = await requireProgressActor();
    if (authResult.errorResponse) {
      return authResult.errorResponse;
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form data." },
        { status: 400 }
      );
    }

    const candidate = formData.get("file") ?? formData.get("image");
    if (!(candidate instanceof File) || candidate.size === 0) {
      return NextResponse.json(
        { error: "Please select an image file to upload." },
        { status: 400 }
      );
    }

    if (candidate.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Image file size must not exceed 5MB." },
        { status: 400 }
      );
    }

    const normalizedMime = candidate.type.toLowerCase();
    const ext = ALLOWED_MIME_EXTENSIONS[normalizedMime];
    if (!ext) {
      return NextResponse.json(
        { error: "Only JPEG, PNG, and WebP images are supported." },
        { status: 400 }
      );
    }

    const arrayBuffer = await candidate.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!matchesImageSignature(buffer, normalizedMime)) {
      return NextResponse.json(
        {
          error:
            "Uploaded file contents do not match a valid JPEG, PNG, or WebP image.",
        },
        { status: 400 }
      );
    }

    if (isCloudinaryConfigured()) {
      try {
        const { secureUrl, publicId } =
          await uploadProgressImageToCloudinary(buffer);
        return NextResponse.json(
          {
            imageUrl: secureUrl,
            publicId,
            storage: "cloudinary",
          },
          { status: 201 }
        );
      } catch (cloudError) {
        console.error("Cloudinary upload failed:", cloudError);
        return NextResponse.json(
          { error: "Cloud image upload failed. Please try again." },
          { status: 502 }
        );
      }
    }

    console.warn(
      "[HarvestAIQ] Cloudinary credentials (CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET) are not configured. Falling back to local storage in public/uploads/progress."
    );

    const uploadDir = path.join(
      process.cwd(),
      "public",
      "uploads",
      "progress"
    );
    await mkdir(uploadDir, { recursive: true });

    const filename = `${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
    const targetPath = path.join(uploadDir, filename);
    await writeFile(targetPath, buffer);

    return NextResponse.json(
      {
        imageUrl: `/uploads/progress/${filename}`,
        storage: "local",
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Progress image upload error:", error);
    return NextResponse.json(
      { error: "Unable to upload progress image." },
      { status: 500 }
    );
  }
}
