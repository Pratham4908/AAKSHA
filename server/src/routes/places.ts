import { Router } from 'express';
import { z } from 'zod';
import { fetchPlacePhotoStream, searchNearbyPhotoSpots } from '../services/placesService.js';

export const placesRouter = Router();

const nearbyQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radius: z.coerce.number().int().min(500).max(15000).optional().default(4000),
  theme: z
    .enum(['all', 'portraits', 'nature', 'sunset', 'street', 'architecture'])
    .optional()
    .default('all'),
});

placesRouter.get('/nearby', async (req, res) => {
  const parsed = nearbyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid location or search parameters.' });
    return;
  }

  try {
    const result = await searchNearbyPhotoSpots({
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      radiusMeters: parsed.data.radius,
      theme: parsed.data.theme,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch nearby photography spots.';
    const status = message.includes('not configured') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});

const photoQuerySchema = z.object({
  name: z.string().min(10).max(240),
  maxWidthPx: z.coerce.number().int().min(200).max(1000).optional().default(640),
});

placesRouter.get('/photo', async (req, res) => {
  const parsed = photoQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid photo resource name.' });
    return;
  }

  try {
    const { contentType, buffer } = await fetchPlacePhotoStream(
      parsed.data.name,
      parsed.data.maxWidthPx
    );
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(Buffer.from(buffer));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load place photo.';
    const status = message.includes('not configured') ? 503 : 502;
    res.status(status).json({ error: message });
  }
});
