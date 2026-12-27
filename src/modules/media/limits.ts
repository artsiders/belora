/** Limites partagées entre le navigateur et le serveur. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_VENUE_IMAGES = 8;
export const mediaUrl = (id: string) => `/api/media/${id}`;
