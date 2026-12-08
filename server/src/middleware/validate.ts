import { z } from 'zod';

const DATA_URL_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

export const base64ImageSchema = z
  .string()
  .min(32)
  .max(7_000_000, 'Image payload exceeds 5MB compressed limit. Please resize client-side before sending.')
  .refine(
    (val) => DATA_URL_IMAGE_RE.test(val) || /^[A-Za-z0-9+/=]{32,}$/.test(val),
    'Invalid base64 image format. Expected JPEG, PNG, or WebP.'
  );

export function parseBase64Image(input: string): { mimeType: string; data: string } {
  const match = input.match(DATA_URL_IMAGE_RE);
  if (match) {
    const ext = match[1] === 'jpg' ? 'jpeg' : match[1];
    return { mimeType: `image/${ext}`, data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: input };
}
