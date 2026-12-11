import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { getActiveProviderStatus, getServerConfig } from './config/env.js';
import { initDatabase } from './db/database.js';
import { createVisionProvider } from './providers/providerFactory.js';
import { createAgentRouter } from './routes/agentRoutes.js';
import { normalizeAndValidateScene, RoomDimensionsSchema } from './schemas/roomSceneSchema.js';
import { buildDemoRoomScene } from './data/demoRoomScene.js';
import { startBackendScheduler } from './services/schedulerService.js';

const config = getServerConfig();
initDatabase(config);
startBackendScheduler(config);

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use('/api', createAgentRouter(config));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 12 * 1024 * 1024, // 12MB per photo
    files: 12,
  },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype}. Please upload image files only.`));
    }
  },
});

app.get('/api/health', (_req, res) => {
  const status = getActiveProviderStatus(config);
  res.json({
    ok: true,
    service: 'roomtwin-server',
    provider: status,
  });
});

app.get('/api/demo-room', (req, res) => {
  const dims = RoomDimensionsSchema.safeParse({
    length: Number(req.query.length) || 18,
    width: Number(req.query.width) || 12,
    height: Number(req.query.height) || 10,
  });
  const dimensions = dims.success ? dims.data : { length: 18, width: 12, height: 10 };
  res.json({
    scene: buildDemoRoomScene(dimensions),
    providerStatus: getActiveProviderStatus(config),
  });
});

app.post('/api/analyze-room', upload.array('photos', 12), async (req, res) => {
  try {
    const files = (req.files as Express.Multer.File[]) || [];
    const useDemoFallback = req.body?.allowDemoFallback === 'true';

    const dimResult = RoomDimensionsSchema.safeParse({
      length: Number(req.body?.length) || 14,
      width: Number(req.body?.width) || 12,
      height: Number(req.body?.height) || 10,
    });

    if (!dimResult.success) {
      res.status(400).json({
        error: 'Invalid room dimensions provided.',
        details: dimResult.error.flatten(),
      });
      return;
    }

    const dimensions = dimResult.data;

    if (files.length === 0 && !useDemoFallback) {
      res.status(400).json({
        error: 'Please upload at least one photograph of your room.',
      });
      return;
    }

    const provider = createVisionProvider(config);

    if (!provider) {
      if (useDemoFallback) {
        const demoScene = buildDemoRoomScene(dimensions);
        res.json({
          scene: demoScene,
          mode: 'demo_preset',
          message:
            'No AI Vision API key is configured on the backend. Loaded calibrated Demo Preset clearly marked as sample data.',
        });
        return;
      }

      res.status(503).json({
        code: 'NO_AI_CREDENTIALS',
        error:
          'No AI Vision API key is configured on the server. Add GEMINI_API_KEY, OPENAI_API_KEY, or ANTHROPIC_API_KEY to .env, or load the Demo Preset explicitly.',
      });
      return;
    }

    const photos = files.map((file) => ({
      buffer: file.buffer,
      mimeType: file.mimetype,
      originalName: file.originalname,
    }));

    const rawScene = await provider.analyzeRoomPhotos(photos, dimensions);
    const validatedScene = normalizeAndValidateScene(rawScene, dimensions, {
      source: 'ai_reconstructed',
      provider: provider.name,
      model: provider.model,
      imageCount: photos.length,
    });

    res.json({
      scene: validatedScene,
      mode: 'ai_reconstructed',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected room analysis failure.';
    console.error('[RoomTwin /api/analyze-room error]', err);
    res.status(502).json({
      code: 'ANALYSIS_FAILED',
      error: message,
    });
  }
});

// Global error handler for multer/express errors
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : 'Server error';
  res.status(400).json({ error: message });
});

app.listen(config.port, () => {
  const status = getActiveProviderStatus(config);
  console.log(`RoomTwin backend listening on http://localhost:${config.port}`);
  console.log(
    `AI Provider: ${status.activeProvider} (${status.configured ? `model=${status.activeModel}` : 'DEMO MODE - no API key set'})`
  );
});
