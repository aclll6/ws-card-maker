import cors, { type CorsOptions } from 'cors';
import express, {
  type ErrorRequestHandler,
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import multer from 'multer';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const CLEANUP_GRACE_MS = 10 * 60 * 1000;

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'image/svg+xml': '.svg',
};

const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function atomicReplaceFile(tmpPath: string, targetPath: string): Promise<void> {
  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      await fsp.rename(tmpPath, targetPath);
      return;
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < maxAttempts - 1) {
        await sleep(30 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }
}

function isValidStudioStatePayload(body: unknown): body is {
  cards: Array<{ id: string }>;
  presets?: unknown[];
  [key: string]: unknown;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }
  const candidate = body as { cards?: unknown };
  if (!Array.isArray(candidate.cards) || candidate.cards.length === 0) {
    return false;
  }
  return candidate.cards.every(
    (card) =>
      card !== null &&
      typeof card === 'object' &&
      !Array.isArray(card) &&
      typeof (card as { id?: unknown }).id === 'string' &&
      (card as { id: string }).id.trim().length > 0,
  );
}

function parseStateRequestBody(body: unknown): unknown {
  if (typeof body === 'string') {
    const trimmed = body.trim();
    if (!trimmed) return null;
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new HttpError(400, 'Invalid JSON body');
    }
  }
  return body;
}

function extractUploadFilename(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const prefix = '/projects/uploads/';
  if (!url.startsWith(prefix)) return null;
  const name = url.slice(prefix.length).split(/[?#]/)[0];
  return name && !name.includes('/') && !name.includes('\\') && name !== '.' && name !== '..'
    ? name
    : null;
}

function collectReferencedUploadFilenames(state: unknown): Set<string> {
  const referenced = new Set<string>();
  if (!state || typeof state !== 'object') return referenced;
  const s = state as {
    cards?: Array<{
      artwork?: { fileUrl?: unknown };
      logoUrl?: unknown;
      signature?: { imageUrl?: unknown };
    }>;
    presets?: Array<{ logoUrl?: unknown }>;
  };
  for (const card of s.cards ?? []) {
    for (const candidate of [
      card.artwork?.fileUrl,
      card.logoUrl,
      card.signature?.imageUrl,
    ]) {
      const name = extractUploadFilename(candidate);
      if (name) referenced.add(name);
    }
  }
  for (const preset of s.presets ?? []) {
    const name = extractUploadFilename(preset.logoUrl);
    if (name) referenced.add(name);
  }
  return referenced;
}

export interface StudioServerOptions {
  host?: string;
  port?: number;
  projectsDir?: string;
  distDir?: string;
  serveDist?: boolean;
  extraAllowedOrigins?: string[];
}

export interface StudioServerHandle {
  app: Express;
  projectsDir: string;
  uploadsDir: string;
  start: () => Promise<{ host: string; port: number; url: string }>;
  stop: () => Promise<void>;
}

export function createStudioServer(options: StudioServerOptions = {}): StudioServerHandle {
  const host = options.host ?? process.env.HOST ?? '127.0.0.1';
  const port = options.port ?? Number(process.env.PORT || 3001);
  const projectsDir = path.resolve(options.projectsDir ?? path.join(process.cwd(), 'projects'));
  const uploadsDir = path.join(projectsDir, 'uploads');
  const stateFile = path.join(projectsDir, 'studio-state.json');
  const stateBackupFile = path.join(projectsDir, 'studio-state.json.bak');
  const thumbsDir = path.join(projectsDir, '.thumbs');
  const distDir = path.resolve(options.distDir ?? path.join(process.cwd(), 'dist'));

  const extraAllowedOrigins = new Set(
    [
      ...(options.extraAllowedOrigins ?? []),
      ...(process.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ],
  );

  fs.mkdirSync(uploadsDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      fsp
        .mkdir(uploadsDir, { recursive: true })
        .then(() => cb(null, uploadsDir))
        .catch((err) => cb(err as Error, uploadsDir));
    },
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_MIMES[file.mimetype] || '.png';
      const origExt = path.extname(file.originalname || '');
      const rawBase = path.basename(file.originalname || 'asset', origExt);
      const safeBase =
        rawBase.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'asset';
      const unique = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
      cb(null, `${unique}-${safeBase}${ext}`);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: MAX_UPLOAD_BYTES },
    fileFilter: (_req, file, cb) => {
      if (!Object.prototype.hasOwnProperty.call(ALLOWED_IMAGE_MIMES, file.mimetype)) {
        cb(
          new HttpError(
            400,
            `不支持的图片格式（${file.mimetype || 'unknown'}），仅支持 PNG/JPG/WebP/GIF/AVIF/SVG`,
          ),
        );
        return;
      }
      cb(null, true);
    },
  });

  const corsOptions: CorsOptions = {
    origin(origin, cb) {
      if (!origin) {
        cb(null, true);
        return;
      }
      if (LOCAL_ORIGIN_RE.test(origin) || extraAllowedOrigins.has(origin)) {
        cb(null, true);
        return;
      }
      cb(new HttpError(403, `CORS origin not allowed: ${origin}`));
    },
  };

  const app = express();
  app.disable('x-powered-by');
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '25mb' }));
  app.use(express.text({ type: 'text/plain', limit: '25mb' }));

  // Only expose user-uploaded images under /projects/uploads (never studio-state.json / .tmp / .bak)
  app.use(
    '/projects/uploads',
    express.static(uploadsDir, {
      maxAge: '7d',
      dotfiles: 'ignore',
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (path.extname(filePath).toLowerCase() === '.svg') {
          res.setHeader(
            'Content-Security-Policy',
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          );
        }
      },
    }),
  );

  // Portable disk thumbnail cache for WS Deck Builder (/projects/thumbs/<cardId>__<hash>.webp)
  const SAFE_THUMB_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
  const SAFE_THUMB_HASH_RE = /^[a-fA-F0-9]{6,32}$/;
  const SAFE_THUMB_FILE_RE = /^([a-zA-Z0-9_-]{1,80})__([a-fA-F0-9]{6,32})\.webp$/;

  app.get('/projects/thumbs/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename ?? '');
    if (!SAFE_THUMB_FILE_RE.test(filename)) {
      res.status(400).end();
      return;
    }
    const targetPath = path.join(thumbsDir, filename);
    if (!fs.existsSync(targetPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filename, { root: thumbsDir });
  });

  // Serialized async write queue to prevent concurrent save races & Windows rename collisions
  let stateWriteChain: Promise<void> = Promise.resolve();
  let writeSeq = 0;

  async function writeStudioStateSerialized(payload: unknown): Promise<void> {
    const serialized = JSON.stringify(payload, null, 2);
    const task = stateWriteChain.then(async () => {
      await fsp.mkdir(projectsDir, { recursive: true });
      const tmpFile = `${stateFile}.${process.pid}.${Date.now()}.${++writeSeq}.tmp`;
      try {
        await fsp.writeFile(tmpFile, serialized, 'utf8');
        if (fs.existsSync(stateFile)) {
          await fsp.copyFile(stateFile, stateBackupFile).catch(() => {});
        }
        await atomicReplaceFile(tmpFile, stateFile);
      } catch (err) {
        await fsp.unlink(tmpFile).catch(() => {});
        throw err;
      }
    });
    stateWriteChain = task.catch(() => {});
    return task;
  }

  async function readStudioStateFromDisk(): Promise<unknown> {
    for (const candidate of [stateFile, stateBackupFile]) {
      try {
        const raw = await fsp.readFile(candidate, 'utf8');
        const parsed = JSON.parse(raw) as unknown;
        if (isValidStudioStatePayload(parsed)) {
          return parsed;
        }
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === 'ENOENT') continue;
        console.warn(`Failed to parse ${path.basename(candidate)}, trying fallback:`, err);
      }
    }
    return null;
  }

  let activePort = port;

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, host, port: activePort });
  });

  app.get('/api/state', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const state = await readStudioStateFromDisk();
      res.json(state);
    } catch (err) {
      next(err);
    }
  });

  async function handleSaveState(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const payload = parseStateRequestBody(req.body);
      if (!isValidStudioStatePayload(payload)) {
        res.status(400).json({
          error: 'Invalid studio state payload: cards must be a non-empty array of card objects',
        });
        return;
      }
      await writeStudioStateSerialized(payload);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }

  app.put('/api/state', handleSaveState);
  app.post('/api/state', handleSaveState);

  app.post('/api/state/reset', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      let backedUp: string | null = null;
      if (fs.existsSync(stateFile)) {
        const archiveName = `studio-state.recovery-${Date.now()}.json`;
        const archivePath = path.join(projectsDir, archiveName);
        await fsp.copyFile(stateFile, archivePath).catch(() => {});
        backedUp = archiveName;
      }
      await fsp.unlink(stateFile).catch(() => {});
      await fsp.unlink(stateBackupFile).catch(() => {});
      res.json({ ok: true, backedUp });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/upload', upload.single('file'), (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }
    res.json({
      url: `/projects/uploads/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size,
    });
  });

  app.get('/api/thumbs', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const thumbs: Record<string, { hash: string; url: string }> = {};
      if (fs.existsSync(thumbsDir)) {
        const entries = await fsp.readdir(thumbsDir);
        for (const entry of entries) {
          const match = SAFE_THUMB_FILE_RE.exec(entry);
          if (!match) continue;
          const [, cardId, hash] = match;
          thumbs[cardId] = { hash, url: `/projects/thumbs/${entry}` };
        }
      }
      res.json({ thumbs });
    } catch (err) {
      next(err);
    }
  });

  app.put(
    '/api/thumbs/:cardId/:hash',
    express.raw({ type: 'image/webp', limit: '2mb' }),
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const cardId = String(req.params.cardId ?? '');
        const hash = String(req.params.hash ?? '');
        if (!SAFE_THUMB_ID_RE.test(cardId) || !SAFE_THUMB_HASH_RE.test(hash)) {
          res.status(400).json({ error: 'Invalid thumbnail identifier' });
          return;
        }
        const buf = req.body;
        if (!Buffer.isBuffer(buf) || buf.length === 0) {
          res.status(400).json({ error: 'Empty thumbnail payload' });
          return;
        }
        await fsp.mkdir(thumbsDir, { recursive: true });
        const filename = `${cardId}__${hash}.webp`;
        const targetPath = path.join(thumbsDir, filename);
        const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
        try {
          await fsp.writeFile(tmpPath, buf);
          await atomicReplaceFile(tmpPath, targetPath);
        } catch (writeErr) {
          await fsp.unlink(tmpPath).catch(() => {});
          throw writeErr;
        }
        // Remove stale hashes for this cardId
        const prefix = `${cardId}__`;
        const existing = await fsp.readdir(thumbsDir).catch(() => []);
        for (const file of existing) {
          if (file.startsWith(prefix) && file !== filename && file.endsWith('.webp')) {
            await fsp.unlink(path.join(thumbsDir, file)).catch(() => {});
          }
        }
        res.json({ ok: true, url: `/projects/thumbs/${filename}` });
      } catch (err) {
        next(err);
      }
    },
  );

  app.post('/api/thumbs/gc', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = req.body as { validCardIds?: unknown } | null;
      const validIds = new Set<string>(
        Array.isArray(body?.validCardIds)
          ? body.validCardIds.filter((id): id is string => typeof id === 'string')
          : [],
      );
      if (validIds.size === 0 || !fs.existsSync(thumbsDir)) {
        res.json({ ok: true, deleted: 0 });
        return;
      }
      let deleted = 0;
      const entries = await fsp.readdir(thumbsDir);
      for (const entry of entries) {
        const match = SAFE_THUMB_FILE_RE.exec(entry);
        if (!match) continue;
        if (!validIds.has(match[1])) {
          await fsp.unlink(path.join(thumbsDir, entry)).catch(() => {});
          deleted += 1;
        }
      }
      res.json({ ok: true, deleted });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/cleanup-uploads', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await stateWriteChain;
      const state = await readStudioStateFromDisk();
      if (!state || !fs.existsSync(uploadsDir)) {
        res.json({ ok: true, deleted: 0 });
        return;
      }

      const referenced = collectReferencedUploadFilenames(state);
      const cutoff = Date.now() - CLEANUP_GRACE_MS;
      let deleted = 0;

      const entries = await fsp.readdir(uploadsDir);
      for (const entry of entries) {
        if (referenced.has(entry)) continue;
        const fullPath = path.join(uploadsDir, entry);
        try {
          const stat = await fsp.stat(fullPath);
          if (stat.isFile() && stat.mtimeMs < cutoff) {
            await fsp.unlink(fullPath);
            deleted += 1;
          }
        } catch (err) {
          console.warn(`Skipped orphan upload cleanup for ${entry}:`, err);
        }
      }
      res.json({ ok: true, deleted });
    } catch (err) {
      next(err);
    }
  });

  const shouldServeDist =
    Boolean(options.serveDist) && fs.existsSync(path.join(distDir, 'index.html'));

  if (shouldServeDist) {
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        index: false,
      }),
    );
    app.get('/{*splat}', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/projects/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const message =
        err.code === 'LIMIT_FILE_SIZE'
          ? `上传文件超过 ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))}MB 限制`
          : err.message;
      res.status(status).json({ error: message, code: err.code });
      return;
    }

    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }

    const maybeBodyErr = err as { status?: number; type?: string; message?: string };
    if (maybeBodyErr.type === 'entity.too.large') {
      res.status(413).json({ error: '请求体超过 25MB 限制' });
      return;
    }
    if (err instanceof SyntaxError && maybeBodyErr.status === 400) {
      res.status(400).json({ error: '请求 JSON 格式无效' });
      return;
    }

    console.error('Unhandled API error:', err);
    res.status(500).json({ error: 'Internal server error' });
  };

  app.use(errorHandler);

  let server: http.Server | null = null;

  return {
    app,
    projectsDir,
    uploadsDir,
    start() {
      return new Promise((resolve, reject) => {
        if (server) {
          resolve({ host, port: activePort, url: `http://${host}:${activePort}` });
          return;
        }
        const srv = http.createServer(app);
        srv.once('error', reject);
        srv.listen(port, host, () => {
          srv.off('error', reject);
          server = srv;
          const addr = srv.address() as AddressInfo | null;
          activePort = addr?.port ?? port;
          resolve({ host, port: activePort, url: `http://${host}:${activePort}` });
        });
      });
    },
    async stop() {
      const srv = server;
      server = null;
      if (srv) {
        await new Promise<void>((resolve) => {
          const forceTimer = setTimeout(() => resolve(), 1200);
          srv.close(() => {
            clearTimeout(forceTimer);
            resolve();
          });
        });
      }
      // Always flush any in-flight atomic studio-state.json write before process exit
      await stateWriteChain.catch(() => {});
    },
  };
}
