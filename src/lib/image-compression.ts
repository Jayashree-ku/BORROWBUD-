const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_INPUT_BYTES = 12 * 1024 * 1024; // 12 MB raw input cap
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024; // 2 MB compressed cap

export async function compressImageToWebP(
  file: File,
  maxDimension = 1280
): Promise<Blob> {
  if (!ALLOWED_MIMES.has(file.type)) {
    throw new Error("Only JPEG, PNG, and WebP images are allowed.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("Image file is too large (max 12 MB before compression).");
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable for image compression.");

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.82)
  );
  if (!blob) throw new Error("Could not compress image to WebP.");
  if (blob.size > MAX_OUTPUT_BYTES) {
    throw new Error("Compressed image exceeds 2 MB limit. Choose a smaller image.");
  }
  return blob;
}
