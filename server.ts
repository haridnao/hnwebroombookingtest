import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AdminAuthStore,
  extractBearerToken,
  verifyAdminPasscode,
} from './server/adminAuth.ts';
import { loadGasModules, SHEET_SCHEMAS } from './server/gasFilesData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  const authStore = new AdminAuthStore();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.post('/api/admin/unlock', (req, res) => {
    const clientKey = req.ip || 'local';
    const rate = authStore.checkRateLimit(clientKey);
    if (!rate.allowed) {
      res.status(429).json({
        ok: false,
        retryAfterSec: rate.retryAfterSec,
        error: `ลองใส่รหัสผ่านผิดหลายครั้ง กรุณารอ ${rate.retryAfterSec} วินาทีแล้วลองใหม่`,
      });
      return;
    }

    const passcode = req.body?.passcode;
    if (typeof passcode !== 'string' || passcode.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'กรุณากรอกรหัสผ่านก่อนดำเนินการ',
      });
      return;
    }

    const isValid = verifyAdminPasscode(passcode, process.env.ADMIN_PASSCODE);
    if (!isValid) {
      authStore.recordFailedAttempt(clientKey);
      res.status(401).json({
        ok: false,
        error: 'รหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง',
      });
      return;
    }

    authStore.resetFailedAttempts(clientKey);
    const token = authStore.createSession();
    res.json({ ok: true, token });
  });

  app.get('/api/admin/session', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const unlocked = authStore.verifySession(token);
    res.json({ ok: true, unlocked });
  });

  app.post('/api/admin/lock', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (token) {
      authStore.revokeSession(token);
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/gas-modules', (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    if (!authStore.verifySession(token)) {
      res.status(401).json({
        ok: false,
        error: 'กรุณายืนยันสิทธิ์ผู้ดูแลระบบก่อนเข้าดูข้อมูล',
      });
      return;
    }

    res.json({
      ok: true,
      modules: loadGasModules(),
      schemas: SHEET_SCHEMAS,
    });
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RoomCraft server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
