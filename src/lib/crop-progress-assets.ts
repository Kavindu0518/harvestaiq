import { unlink } from "node:fs/promises";
import path from "node:path";
import { deleteCloudinaryImageByUrl } from "./cloudinary";
import { prisma } from "./prisma";

/**
 * Deletes an uploaded progress asset (either Cloudinary or local filesystem)
 * once no remaining `CropProgressImage` database records reference `imageUrl`.
 */
export async function removeProgressImageAssetIfUnused(
  imageUrl: string
): Promise<void> {
  const remaining = await prisma.cropProgressImage.count({
    where: { imageUrl },
  });
  if (remaining > 0) {
    return;
  }

  if (imageUrl.startsWith("/uploads/progress/")) {
    const filename = path.basename(imageUrl);
    const fullPath = path.join(
      process.cwd(),
      "public",
      "uploads",
      "progress",
      filename
    );
    await unlink(fullPath).catch(() => undefined);
    return;
  }

  await deleteCloudinaryImageByUrl(imageUrl);
}
