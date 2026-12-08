import { Router } from 'express';
import { z } from 'zod';
import { getGoldenHourReport } from '../services/goldenHourService.js';

export const goldenHourRouter = Router();

const querySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

goldenHourRouter.get('/', async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
    return;
  }

  try {
    const report = await getGoldenHourReport(parsed.data.lat, parsed.data.lng);
    res.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to compute golden hour forecast.';
    res.status(502).json({ error: message });
  }
});
