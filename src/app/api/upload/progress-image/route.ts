import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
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
        { error: "Uploaded file contents do not match a valid JPEG, PNG, or WebP image." },
        { status: 400 }
      );
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (cloudName && apiKey && apiSecret) {
      const timestamp = Math.floor(Date.now() / 1000).toString();
      const folder = "harvestaiq/crop-progress";
      const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
      const signature = createHash("sha1")
        .update(signaturePayload)
        .digest("hex");

      const uploadForm = new FormData();
      uploadForm.append(
        "file",
        new Blob([buffer], { type: normalizedMime }),
        `progress-${Date.now()}.${ext}`
      );
      uploadForm.append("api_key", apiKey);
      uploadForm.append("timestamp", timestamp);
      uploadForm.append("folder", folder);
      uploadForm.append("signature", signature);

      const cloudinaryResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
        {
          method: "POST",
          body: uploadForm,
        }
      );

      const cloudinaryJson = (await cloudinaryResponse
        .json()
        .catch(() => ({}))) as {
        secure_url?: string;
        error?: { message?: string };
      };

      if (!cloudinaryResponse.ok || !cloudinaryJson.secure_url) {
        console.error("Cloudinary upload failed:", cloudinaryJson);
        return NextResponse.json(
          {
            error:
              cloudinaryJson.error?.message ||
              "Cloud image upload failed. Please try again.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json(
        {
          imageUrl: cloudinaryJson.secure_url,
          storage: "cloudinary",
        },
        { status: 201 }
      );
    }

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
