const ACCEPTED_PHOTO_TYPES = /^image\/(jpeg|png|webp|avif|gif)$/;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

/** Validates a selected profile image file against supported formats and 5 MB limit. */
export function validateProfilePhotoFile(file: File): void {
  if (!ACCEPTED_PHOTO_TYPES.test(file.type) || file.size > MAX_PHOTO_BYTES) {
    throw new Error("Choose a JPG, PNG, WebP, AVIF, or GIF image under 5 MB.");
  }
}
