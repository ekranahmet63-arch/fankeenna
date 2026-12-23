import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

const appRoot = fs.existsSync(path.resolve(process.cwd(), 'firebase-applet-config.json'))
  ? process.cwd()
  : import.meta.dirname;
const configPath = path.resolve(appRoot, 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(configPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
}

const adminApp = firebaseProjectId
  ? (getApps().length ? getApp() : initializeApp({ projectId: firebaseProjectId }))
  : null;

interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
}

async function requireVerifiedUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!adminApp) {
    res.status(503).json({ error: 'Firebase project configuration is not ready.' });
    return;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Empty ID token.' });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Verified email address is required.' });
      return;
    }
    req.authUser = decoded;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '2mb' }));

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'fankeenna-film-festival' });
  });

  // Cryptographically secure server-side random winner selection
  app.post('/api/winners/draw', requireVerifiedUser, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      sessionId?: unknown;
      eligibleParticipants?: unknown;
    };

    if (typeof body.sessionId !== 'string' || !/^thursday-[1-4]$/.test(body.sessionId)) {
      res.status(400).json({ error: 'Invalid sessionId. Expected thursday-1 through thursday-4.' });
      return;
    }

    if (!Array.isArray(body.eligibleParticipants) || body.eligibleParticipants.length === 0) {
      res.status(400).json({ error: 'At least one eligible participant is required to draw a winner.' });
      return;
    }

    // Deduplicate by participant id to guarantee strictly equal probability per eligible participant
    const seen = new Set<string>();
    const uniqueEligible: Array<{ id: string; name: string }> = [];

    for (const item of body.eligibleParticipants) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as { id?: unknown }).id === 'string' &&
        typeof (item as { name?: unknown }).name === 'string'
      ) {
        const id = (item as { id: string }).id.trim();
        const name = (item as { name: string }).name.trim();
        if (id && name && /^[a-zA-Z0-9_-]{1,128}$/.test(id) && name.length <= 120 && !seen.has(id)) {
          seen.add(id);
          uniqueEligible.push({ id, name });
        }
      }
    }

    if (uniqueEligible.length === 0) {
      res.status(400).json({ error: 'No valid eligible participants found.' });
      return;
    }

    const winnerIndex = crypto.randomInt(0, uniqueEligible.length);
    const winner = uniqueEligible[winnerIndex];
    const nonce = crypto.randomBytes(16).toString('hex');
    const drawnAtIso = new Date().toISOString();
    const drawProofHash = crypto
      .createHash('sha256')
      .update(`${body.sessionId}|${winner.id}|${uniqueEligible.length}|${drawnAtIso}|${nonce}`)
      .digest('hex');

    res.json({
      sessionId: body.sessionId,
      winner,
      eligibleCount: uniqueEligible.length,
      drawProofHash,
      drawnAtIso,
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(appRoot, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fankeenna Film Festival server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
