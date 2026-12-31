import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_POSTS } from './src/data/defaultPosts.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_HISTORY_ENTRIES = 100;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 5;

const DEFAULT_LOGO_PATH = '/assets/aistudio/file_00000000e50c92118e04f6e5b0f80c31_6dbe70b8.png';

const CATEGORIES = [
  'গণিত ও বিজ্ঞান',
  'ইংরেজি',
  'আইসিটি',
  'সাধারণ জ্ঞান',
  'মডেল টেস্ট',
  'অন্যান্য',
] as const;

type HistoryAction = 'created' | 'updated' | 'deleted' | 'reordered' | 'settings';

interface StoredPost {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string;
  category: string;
  metaNote: string;
  createdAt: string;
}

interface StoredProfile {
  brandName: string;
  bio: string;
  footerText: string;
  avatarUrl: string;
  bannerLeftUrl: string;
  bannerRightUrl: string;
  logoUrl: string;
  useLogo: boolean;
  bgColor: string;
  textColor: string;
  showFooter: boolean;
  showCopyButton: boolean;
  bannerCompact: boolean;
  contactUrl: string;
  shareUrl: string;
}

interface StoredHistoryEntry {
  id: string;
  action: HistoryAction;
  title: string;
  url?: string;
  thumbnailUrl?: string;
  timestamp: string;
}

interface StoredAdminAuth {
  salt: string;
  hash: string;
  updatedAt: string;
}

interface DataStore {
  adminAuth: StoredAdminAuth | null;
  profile: StoredProfile;
  posts: StoredPost[];
  history: StoredHistoryEntry[];
}

function ensureDirectories(): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getDefaultStore(): DataStore {
  return {
    adminAuth: null,
    profile: {
      brandName: 'Deshi Video',
      bio: 'সব প্রয়োজনীয় ভিডিও ক্লাস, পিডিএফ নোটস ও সাজেশন এখন এক জায়গায়। নিয়মিত পড়াশোনার সেরা রিসোর্স পেতে নিচের লিংকগুলো ভিজিট করুন।',
      footerText: 'Powered by Deshi Video',
      avatarUrl: '/src/assets/images/edu_avatar_1798686713839.jpg',
      bannerLeftUrl: '/src/assets/images/edu_banner_left_1798686714244.jpg',
      bannerRightUrl: '/src/assets/images/edu_banner_right_1798686715821.jpg',
      logoUrl: DEFAULT_LOGO_PATH,
      useLogo: true,
      bgColor: '#ece9f6',
      textColor: '#191147',
      showFooter: true,
      showCopyButton: true,
      bannerCompact: false,
      contactUrl: 'https://t.me/Mim_ApuBot',
      shareUrl: 'https://t.me/Mim_ApuBot?start=ref',
    },
    posts: DEFAULT_POSTS.map((post) => ({ ...post })),
    history: DEFAULT_POSTS.map((post) => ({
      id: `hist-${post.id}`,
      action: 'created' as const,
      title: post.title,
      url: post.url,
      thumbnailUrl: post.thumbnailUrl,
      timestamp: post.createdAt,
    })),
  };
}

function readStore(): DataStore {
  ensureDirectories();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = getDefaultStore();
    writeStoreAtomic(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DataStore>;
    const defaults = getDefaultStore();
    return {
      adminAuth: parsed.adminAuth ?? null,
      profile: { ...defaults.profile, ...(parsed.profile ?? {}) },
      posts: Array.isArray(parsed.posts) ? parsed.posts : defaults.posts,
      history: Array.isArray(parsed.history) ? parsed.history : defaults.history,
    };
  } catch {
    const initial = getDefaultStore();
    writeStoreAtomic(initial);
    return initial;
  }
}

function writeStoreAtomic(store: DataStore): void {
  ensureDirectories();
  const tempPath = path.resolve(DATA_DIR, `store.${crypto.randomUUID()}.tmp`);
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

function appendHistory(
  store: DataStore,
  entry: Omit<StoredHistoryEntry, 'id' | 'timestamp'>
): void {
  store.history.unshift({
    id: `hist-${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  if (store.history.length > MAX_HISTORY_ENTRIES) {
    store.history = store.history.slice(0, MAX_HISTORY_ENTRIES);
  }
}

// --- Password Hashing & Verification ---

async function hashPassword(password: string): Promise<{ salt: string; hash: string }> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return { salt, hash: derived.toString('hex') };
}

async function verifyPasswordHash(password: string, auth: StoredAdminAuth): Promise<boolean> {
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, auth.salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  const storedBuf = Buffer.from(auth.hash, 'hex');
  if (storedBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(storedBuf, derived);
}

function verifyEnvPasscode(input: string, configured: string): boolean {
  const digestA = crypto.createHash('sha256').update(input, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(configured, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function getImgbbApiKey(): string {
  return (process.env.IMGBB_API_KEY ?? '').trim();
}

function getGithubConfig(): {
  token: string;
  repo: string;
  branch: string;
  configured: boolean;
} {
  const token = (process.env.GITHUB_TOKEN ?? '').trim();
  let repo = (process.env.GITHUB_REPO ?? '').trim();
  // Safely normalize full GitHub URLs like https://github.com/owner/repo(.git)
  const urlMatch = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(
    repo
  );
  if (urlMatch) {
    repo = urlMatch[1];
  } else if (repo.endsWith('.git')) {
    repo = repo.slice(0, -4);
  }
  const rawBranch = (process.env.GITHUB_BRANCH ?? 'main').trim() || 'main';
  const validRepo = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo);
  const validBranch = /^[A-Za-z0-9_./-]+$/.test(rawBranch);
  return {
    token,
    repo: validRepo ? repo : '',
    branch: validBranch ? rawBranch : 'main',
    configured: token.length > 0 && validRepo,
  };
}

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist']);
const IGNORED_ROOT_DIRS = new Set(['data']);
const ALLOWED_DOTFILES = new Set(['.env.example', '.gitignore']);
const MAX_GITHUB_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file

function collectPushableFiles(rootDir: string): Array<{ relPath: string; contentBase64: string }> {
  const files: Array<{ relPath: string; contentBase64: string }> = [];
  const normalizedRoot = path.resolve(rootDir);

  function walk(currentDir: string): void {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const name = entry.name;
      if (entry.isSymbolicLink()) continue;

      if (entry.isDirectory()) {
        const relDir = path
          .relative(normalizedRoot, path.resolve(currentDir, name))
          .split(path.sep)
          .join('/');
        if (IGNORED_DIRS.has(name) || IGNORED_ROOT_DIRS.has(relDir) || name.startsWith('.')) {
          continue;
        }
        walk(path.resolve(currentDir, name));
        continue;
      }

      if (!entry.isFile()) continue;
      if (name.startsWith('.') && !ALLOWED_DOTFILES.has(name)) continue;
      if (name.endsWith('.tmp') || name.endsWith('.log')) continue;

      const absPath = path.resolve(currentDir, name);
      if (!absPath.startsWith(normalizedRoot + path.sep)) continue;

      const relPath = path.relative(normalizedRoot, absPath).split(path.sep).join('/');
      // Skip unreferenced debug/screenshot attachments in public/assets/aistudio
      if (relPath.startsWith('public/assets/aistudio/Screenshot_')) continue;

      const stat = fs.lstatSync(absPath);
      if (stat.isSymbolicLink() || !stat.isFile() || stat.size > MAX_GITHUB_FILE_BYTES) continue;

      const contentBase64 = fs.readFileSync(absPath).toString('base64');
      files.push({ relPath, contentBase64 });
    }
  }

  walk(normalizedRoot);
  return files;
}

// --- In-memory Session & Rate Limiter ---

interface SessionRecord {
  expiresAt: number;
}

const sessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [token, record] of sessions.entries()) {
    if (record.expiresAt <= now) {
      sessions.delete(token);
    }
  }
}

function issueSession(): string {
  cleanupExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  const record = sessions.get(token);
  if (!record) return false;
  if (record.expiresAt <= Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'অনুগ্রহ করে প্রথমে অ্যাডমিন হিসেবে লগইন করুন।' });
    return;
  }
  next();
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

// --- Validation Helpers ---

function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeThumbnailUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === '') return true;
  if (/^\/api\/uploads\/[a-f0-9-]{36}\.(png|jpg|webp)$/.test(trimmed)) return true;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(trimmed)) return true;
  if (/^\/assets\/aistudio\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp)$/.test(trimmed)) return true;
  return isSafeExternalUrl(trimmed);
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function detectImageExtension(buffer: Buffer): { ext: '.png' | '.jpg' | '.webp'; mime: string } | null {
  if (buffer.length < 12) return null;
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

function deleteUploadIfUnused(url: string, store: DataStore): void {
  const match = /^\/api\/uploads\/([a-f0-9-]{36}\.(png|jpg|webp))$/.exec(url);
  if (!match) return;
  const filename = match[1];
  const stillReferenced =
    store.profile.avatarUrl === url ||
    store.profile.bannerLeftUrl === url ||
    store.profile.bannerRightUrl === url ||
    store.profile.logoUrl === url ||
    store.posts.some((post) => post.thumbnailUrl === url);
  if (stillReferenced) return;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) return;
  if (fs.existsSync(targetPath)) {
    try {
      fs.unlinkSync(targetPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

// --- Express App ---

async function startServer(): Promise<void> {
  ensureDirectories();
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public content endpoint (never leaks adminAuth, salts, hashes, or admin history)
  app.get('/api/public', (_req, res) => {
    const store = readStore();
    res.json({
      profile: store.profile,
      posts: store.posts,
      categories: CATEGORIES,
    });
  });

  // Serve validated local uploaded images strictly inside UPLOADS_DIR
  app.get('/api/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-f0-9-]{36}\.(png|jpg|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid file request' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const ext = path.extname(filename).toLowerCase();
    const contentType =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Admin auth status
  app.get('/api/admin/status', (req, res) => {
    const store = readStore();
    const envConfigured = getEnvPasscode().length > 0;
    const needsSetup = !envConfigured && store.adminAuth === null;
    const token = extractBearerToken(req);
    const gh = getGithubConfig();
    res.json({
      needsSetup,
      envConfigured,
      authenticated: isTokenValid(token),
      imgbbConfigured: getImgbbApiKey().length > 0,
      githubConfigured: gh.configured,
      githubRepo: gh.repo,
      githubBranch: gh.branch,
    });
  });

  // One-time first-run admin setup
  app.post('/api/admin/setup', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    const limit = checkRateLimit(clientIp);
    if (!limit.allowed) {
      res.status(429).json({
        error: `অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে ${Math.ceil(limit.retryAfterSec / 60)} মিনিট পর আবার চেষ্টা করুন।`,
      });
      return;
    }

    if (getEnvPasscode().length > 0) {
      res.status(409).json({ error: 'সার্ভার এনভায়রনমেন্টে অ্যাডমিন পাসকোড আগে থেকেই সেট করা আছে।' });
      return;
    }

    const store = readStore();
    if (store.adminAuth !== null) {
      res.status(409).json({ error: 'অ্যাডমিন পাসওয়ার্ড ইতিমধ্যেই সেট করা হয়েছে। অনুগ্রহ করে লগইন করুন।' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (password.length < 8) {
      res.status(400).json({ error: 'নিরাপত্তার জন্য অন্তত ৮ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।' });
      return;
    }
    if (password.length > 128) {
      res.status(400).json({ error: 'পাসওয়ার্ড সর্বোচ্চ ১২৮ অক্ষরের হতে পারবে।' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'উভয় পাসওয়ার্ড একই হতে হবে।' });
      return;
    }

    const hashed = await hashPassword(password);
    store.adminAuth = {
      salt: hashed.salt,
      hash: hashed.hash,
      updatedAt: new Date().toISOString(),
    };
    writeStoreAtomic(store);
    clearAttempts(clientIp);

    const token = issueSession();
    res.status(201).json({ token });
  });

  // Admin login
  app.post('/api/admin/login', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    const limit = checkRateLimit(clientIp);
    if (!limit.allowed) {
      res.status(429).json({
        error: `অনেকবার ভুল চেষ্টা করা হয়েছে। ${Math.ceil(limit.retryAfterSec / 60)} মিনিট পর আবার চেষ্টা করুন।`,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'অনুগ্রহ করে পাসওয়ার্ড লিখুন।' });
      return;
    }

    const envPasscode = getEnvPasscode();
    const store = readStore();
    let valid = false;

    if (envPasscode.length > 0) {
      valid = verifyEnvPasscode(password, envPasscode);
    } else if (store.adminAuth) {
      valid = await verifyPasswordHash(password, store.adminAuth);
    } else {
      res.status(409).json({ error: 'প্রথমে অ্যাডমিন পাসওয়ার্ড সেটআপ করুন।' });
      return;
    }

    if (!valid) {
      recordFailedAttempt(clientIp);
      res.status(401).json({ error: 'পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।' });
      return;
    }

    clearAttempts(clientIp);
    const token = issueSession();
    res.json({ token });
  });

  // Admin logout
  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) sessions.delete(token);
    res.json({ ok: true });
  });

  // Change admin password
  app.post('/api/admin/change-password', requireAdmin, async (req, res) => {
    if (getEnvPasscode().length > 0) {
      res.status(400).json({
        error: 'পাসওয়ার্ড এনভায়রনমেন্ট সিক্রেট (ADMIN_PASSCODE) দ্বারা পরিচালিত হচ্ছে। সেখান থেকে পরিবর্তন করুন।',
      });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword =
      typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (newPassword.length < 8) {
      res.status(400).json({ error: 'নতুন পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে।' });
      return;
    }
    if (newPassword.length > 128) {
      res.status(400).json({ error: 'নতুন পাসওয়ার্ড সর্বোচ্চ ১২৮ অক্ষরের হতে পারবে।' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: 'নতুন পাসওয়ার্ড দুটি মিলছে না।' });
      return;
    }

    const store = readStore();
    if (!store.adminAuth) {
      res.status(400).json({ error: 'কোনো সংরক্ষিত পাসওয়ার্ড পাওয়া যায়নি।' });
      return;
    }

    const matches = await verifyPasswordHash(currentPassword, store.adminAuth);
    if (!matches) {
      res.status(401).json({ error: 'বর্তমান পাসওয়ার্ড সঠিক নয়।' });
      return;
    }

    const hashed = await hashPassword(newPassword);
    store.adminAuth = {
      salt: hashed.salt,
      hash: hashed.hash,
      updatedAt: new Date().toISOString(),
    };
    writeStoreAtomic(store);

    sessions.clear();
    const token = issueSession();
    res.json({ ok: true, token });
  });

  // Upload image (validates magic bytes; proxies to ImgBB when IMGBB_API_KEY is set)
  app.post('/api/admin/upload', requireAdmin, async (req, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'শুধুমাত্র PNG, JPG অথবা WebP ছবি আপলোড করা যাবে।' });
      return;
    }

    const base64Body = match[2];
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'ছবির সাইজ ২ মেগাবাইটের (2 MB) কম হতে হবে।' });
      return;
    }

    const detected = detectImageExtension(buffer);
    if (!detected) {
      res.status(400).json({ error: 'অবৈধ ছবির ফরম্যাট শনাক্ত হয়েছে। সঠিক PNG, JPG বা WebP ফাইল দিন।' });
      return;
    }

    const imgbbKey = getImgbbApiKey();
    if (imgbbKey.length > 0) {
      try {
        const form = new URLSearchParams();
        form.set('image', base64Body);
        const endpoint = new URL('https://api.imgbb.com/1/upload');
        endpoint.searchParams.set('key', imgbbKey);

        const upstream = await fetch(endpoint.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
        });

        const payload = (await upstream.json()) as {
          success?: boolean;
          data?: { display_url?: string; url?: string };
          error?: { message?: string };
        };

        const hostedUrl = payload?.data?.display_url || payload?.data?.url || '';
        if (upstream.ok && payload.success && isSafeExternalUrl(hostedUrl) && hostedUrl.startsWith('https://')) {
          res.status(201).json({ url: hostedUrl, provider: 'imgbb' });
          return;
        }
        res.status(502).json({
          error: payload?.error?.message || 'ImgBB-তে ছবি আপলোড ব্যর্থ হয়েছে। API কী যাচাই করুন।',
        });
        return;
      } catch {
        res.status(502).json({ error: 'ImgBB সার্ভারের সাথে সংযোগ করা যায়নি।' });
        return;
      }
    }

    // Fallback: store locally inside UPLOADS_DIR when IMGBB_API_KEY is not configured
    const filename = `${crypto.randomUUID()}${detected.ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'ফাইল সংরক্ষণ করা যায়নি।' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/api/uploads/${filename}`, provider: 'local' });
  });

  // Get admin activity history
  app.get('/api/admin/history', requireAdmin, (_req, res) => {
    const store = readStore();
    res.json({ history: store.history });
  });

  // Clear admin activity history
  app.delete('/api/admin/history', requireAdmin, (_req, res) => {
    const store = readStore();
    store.history = [];
    writeStoreAtomic(store);
    res.json({ history: [] });
  });

  // Create study post
  app.post('/api/admin/posts', requireAdmin, (req, res) => {
    const title = sanitizeText(req.body?.title, 180);
    const url = sanitizeText(req.body?.url, 1000);
    const thumbnailUrl = sanitizeText(req.body?.thumbnailUrl, 1000);
    const rawCategory = sanitizeText(req.body?.category, 60);
    const metaNote = sanitizeText(req.body?.metaNote, 80);

    if (!title) {
      res.status(400).json({ error: 'অনুগ্রহ করে পোস্টের টাইটেল লিখুন।' });
      return;
    }
    if (!url || !isSafeExternalUrl(url)) {
      res.status(400).json({ error: 'একটি সঠিক লিংক দিন (https:// অথবা http:// দিয়ে শুরু হতে হবে)।' });
      return;
    }
    if (!isSafeThumbnailUrl(thumbnailUrl)) {
      res.status(400).json({ error: 'ছবির লিংকটি নিরাপদ নয়।' });
      return;
    }

    const category = CATEGORIES.includes(rawCategory as (typeof CATEGORIES)[number])
      ? rawCategory
      : 'অন্যান্য';

    const store = readStore();
    const newPost: StoredPost = {
      id: `post-${crypto.randomUUID()}`,
      title,
      url,
      thumbnailUrl,
      category,
      metaNote,
      createdAt: new Date().toISOString(),
    };

    store.posts.unshift(newPost);
    appendHistory(store, {
      action: 'created',
      title: newPost.title,
      url: newPost.url,
      thumbnailUrl: newPost.thumbnailUrl,
    });
    writeStoreAtomic(store);
    res.status(201).json({ post: newPost, posts: store.posts, history: store.history });
  });

  // Reorder posts (must be defined before :id route)
  app.put('/api/admin/posts/reorder', requireAdmin, (req, res) => {
    const order = Array.isArray(req.body?.order) ? req.body.order : null;
    if (!order || !order.every((item: unknown) => typeof item === 'string')) {
      res.status(400).json({ error: 'অবৈধ ক্রম তালিকা।' });
      return;
    }

    const store = readStore();
    const postMap = new Map(store.posts.map((p) => [p.id, p]));
    const reordered: StoredPost[] = [];

    for (const id of order as string[]) {
      const found = postMap.get(id);
      if (found) {
        reordered.push(found);
        postMap.delete(id);
      }
    }
    for (const remaining of postMap.values()) {
      reordered.push(remaining);
    }

    store.posts = reordered;
    appendHistory(store, {
      action: 'reordered',
      title: 'পোস্টের ক্রম পরিবর্তন করা হয়েছে',
    });
    writeStoreAtomic(store);
    res.json({ posts: store.posts, history: store.history });
  });

  // Update post
  app.put('/api/admin/posts/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const store = readStore();
    const index = store.posts.findIndex((p) => p.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'পোস্টটি পাওয়া যায়নি।' });
      return;
    }

    const title = sanitizeText(req.body?.title, 180);
    const url = sanitizeText(req.body?.url, 1000);
    const thumbnailUrl = sanitizeText(req.body?.thumbnailUrl, 1000);
    const rawCategory = sanitizeText(req.body?.category, 60);
    const metaNote = sanitizeText(req.body?.metaNote, 80);

    if (!title) {
      res.status(400).json({ error: 'অনুগ্রহ করে পোস্টের টাইটেল লিখুন।' });
      return;
    }
    if (!url || !isSafeExternalUrl(url)) {
      res.status(400).json({ error: 'একটি সঠিক লিংক দিন (https:// অথবা http:// দিয়ে শুরু হতে হবে)।' });
      return;
    }
    if (!isSafeThumbnailUrl(thumbnailUrl)) {
      res.status(400).json({ error: 'ছবির লিংকটি নিরাপদ নয়।' });
      return;
    }

    const previousThumb = store.posts[index].thumbnailUrl;
    const category = CATEGORIES.includes(rawCategory as (typeof CATEGORIES)[number])
      ? rawCategory
      : 'অন্যান্য';

    store.posts[index] = {
      ...store.posts[index],
      title,
      url,
      thumbnailUrl,
      category,
      metaNote,
    };

    appendHistory(store, {
      action: 'updated',
      title,
      url,
      thumbnailUrl,
    });
    writeStoreAtomic(store);
    if (previousThumb && previousThumb !== thumbnailUrl) {
      deleteUploadIfUnused(previousThumb, store);
    }

    res.json({ post: store.posts[index], posts: store.posts, history: store.history });
  });

  // Delete post
  app.delete('/api/admin/posts/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const store = readStore();
    const target = store.posts.find((p) => p.id === id);
    if (!target) {
      res.status(404).json({ error: 'পোস্টটি পাওয়া যায়নি।' });
      return;
    }

    store.posts = store.posts.filter((p) => p.id !== id);
    appendHistory(store, {
      action: 'deleted',
      title: target.title,
      url: target.url,
      thumbnailUrl: target.thumbnailUrl,
    });
    writeStoreAtomic(store);
    if (target.thumbnailUrl) {
      deleteUploadIfUnused(target.thumbnailUrl, store);
    }
    res.json({ posts: store.posts, history: store.history });
  });

  // Update full website profile & appearance settings
  app.put('/api/admin/profile', requireAdmin, (req, res) => {
    const store = readStore();
    const brandName = sanitizeText(req.body?.brandName, 60);
    const bio = sanitizeText(req.body?.bio, 600);
    const footerText = sanitizeText(req.body?.footerText, 120);
    const avatarUrl = sanitizeText(req.body?.avatarUrl, 1000);
    const bannerLeftUrl = sanitizeText(req.body?.bannerLeftUrl, 1000);
    const bannerRightUrl = sanitizeText(req.body?.bannerRightUrl, 1000);
    const logoUrl = sanitizeText(req.body?.logoUrl, 1000);
    const useLogo = Boolean(req.body?.useLogo);
    const showFooter = Boolean(req.body?.showFooter);
    const showCopyButton = Boolean(req.body?.showCopyButton);
    const bannerCompact = Boolean(req.body?.bannerCompact);
    const rawContactUrl = sanitizeText(req.body?.contactUrl, 500) || 'https://t.me/Mim_ApuBot';
    const rawShareUrl = sanitizeText(req.body?.shareUrl, 500) || 'https://t.me/Mim_ApuBot?start=ref';
    const bgColor = sanitizeHexColor(req.body?.bgColor, store.profile.bgColor);
    const textColor = sanitizeHexColor(req.body?.textColor, store.profile.textColor);

    if (!brandName) {
      res.status(400).json({ error: 'সাইটের নাম ফাঁকা রাখা যাবে না।' });
      return;
    }
    if (!isSafeExternalUrl(rawContactUrl) || !isSafeExternalUrl(rawShareUrl)) {
      res.status(400).json({ error: 'Contact বা Share লিংক অবশ্যই https:// অথবা http:// হতে হবে।' });
      return;
    }
    if (
      !isSafeThumbnailUrl(avatarUrl) ||
      !isSafeThumbnailUrl(bannerLeftUrl) ||
      !isSafeThumbnailUrl(bannerRightUrl) ||
      !isSafeThumbnailUrl(logoUrl)
    ) {
      res.status(400).json({ error: 'এক বা একাধিক ছবির লিংক নিরাপদ নয়।' });
      return;
    }

    const oldUrls = [
      store.profile.avatarUrl,
      store.profile.bannerLeftUrl,
      store.profile.bannerRightUrl,
      store.profile.logoUrl,
    ];

    store.profile = {
      brandName,
      bio,
      footerText,
      avatarUrl,
      bannerLeftUrl,
      bannerRightUrl,
      logoUrl,
      useLogo,
      bgColor,
      textColor,
      showFooter,
      showCopyButton,
      bannerCompact,
      contactUrl: rawContactUrl,
      shareUrl: rawShareUrl,
    };

    appendHistory(store, {
      action: 'settings',
      title: `ওয়েবসাইট সেটিংস আপডেট করা হয়েছে (${brandName})`,
    });
    writeStoreAtomic(store);
    for (const oldUrl of oldUrls) {
      if (oldUrl) deleteUploadIfUnused(oldUrl, store);
    }

    res.json({ profile: store.profile, history: store.history });
  });

  // Push project code to GitHub using server-side GITHUB_TOKEN & GITHUB_REPO env vars
  app.post('/api/admin/github/push', requireAdmin, async (_req, res) => {
    const gh = getGithubConfig();
    if (!gh.configured) {
      res.status(400).json({
        error:
          'Settings → Secrets-এ GITHUB_TOKEN এবং GITHUB_REPO (owner/repo ফরম্যাটে) সেট করুন।',
      });
      return;
    }

    const headers = {
      Authorization: `Bearer ${gh.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'DeshiVideo-App',
      'Content-Type': 'application/json',
    };

    try {
      const baseApi = `https://api.github.com/repos/${gh.repo}`;
      const files = collectPushableFiles(__dirname);
      if (files.length === 0) {
        res.status(400).json({ error: 'পুশ করার মতো কোনো ফাইল পাওয়া যায়নি।' });
        return;
      }

      // Check existing branch head; initialize empty repo if needed
      const encodedBranchPath = gh.branch
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');
      let refRes = await fetch(`${baseApi}/git/refs/heads/${encodedBranchPath}`, {
        headers,
      });

      if (refRes.status === 404 || refRes.status === 409) {
        const initRes = await fetch(`${baseApi}/contents/README.md`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            message: 'Initialize repository',
            content: Buffer.from('# Deshi Video\n', 'utf8').toString('base64'),
            branch: gh.branch,
          }),
        });
        if (!initRes.ok) {
          const initErr = (await initRes.json().catch(() => ({}))) as { message?: string };
          res.status(502).json({
            error: initErr.message || 'GitHub রিপোজিটরি চালু করা যায়নি। টোকেন ও রিপোজিটরি নাম যাচাই করুন।',
          });
          return;
        }
        refRes = await fetch(`${baseApi}/git/refs/heads/${encodedBranchPath}`, {
          headers,
        });
      }

      if (!refRes.ok) {
        const errBody = (await refRes.json().catch(() => ({}))) as { message?: string };
        res.status(502).json({
          error: errBody.message || 'GitHub ব্রাঞ্চ পড়া যায়নি। টোকেনের পারমিশন যাচাই করুন।',
        });
        return;
      }

      const refData = (await refRes.json()) as { object?: { sha?: string } };
      const parentSha = refData.object?.sha;
      if (!parentSha) {
        res.status(502).json({ error: 'GitHub সর্বশেষ কমিট খুঁজে পাওয়া যায়নি।' });
        return;
      }

      const commitMetaRes = await fetch(`${baseApi}/git/commits/${parentSha}`, { headers });
      if (!commitMetaRes.ok) {
        res.status(502).json({ error: 'GitHub কমিট তথ্য পড়া যায়নি।' });
        return;
      }
      const commitMeta = (await commitMetaRes.json()) as { tree?: { sha?: string } };
      const baseTreeSha = commitMeta.tree?.sha;

      // Upload blobs sequentially in small batches to avoid secondary rate limits
      const treeEntries: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string | null }> = [];
      for (const file of files) {
        const blobRes = await fetch(`${baseApi}/git/blobs`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ content: file.contentBase64, encoding: 'base64' }),
        });
        if (!blobRes.ok) {
          res.status(502).json({
            error: `ফাইল আপলোড ব্যর্থ হয়েছে: ${file.relPath}`,
          });
          return;
        }
        const blobData = (await blobRes.json()) as { sha?: string };
        if (blobData.sha) {
          treeEntries.push({
            path: file.relPath,
            mode: '100644',
            type: 'blob',
            sha: blobData.sha,
          });
        }
      }

      // Remove stale public/_redirects if present on the remote branch (breaks Cloudflare Workers SPA)
      const oldRedirectsRes = await fetch(
        `${baseApi}/contents/public/_redirects?ref=${encodeURIComponent(gh.branch)}`,
        { headers }
      );
      if (oldRedirectsRes.ok) {
        treeEntries.push({
          path: 'public/_redirects',
          mode: '100644',
          type: 'blob',
          sha: null,
        });
      }

      const treeRes = await fetch(`${baseApi}/git/trees`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          base_tree: baseTreeSha,
          tree: treeEntries,
        }),
      });
      if (!treeRes.ok) {
        res.status(502).json({ error: 'GitHub ফাইল ট্রি তৈরি করা যায়নি।' });
        return;
      }
      const treeData = (await treeRes.json()) as { sha?: string };

      const newCommitRes = await fetch(`${baseApi}/git/commits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: `Sync project from Admin Panel (${new Date().toISOString()})`,
          tree: treeData.sha,
          parents: [parentSha],
        }),
      });
      if (!newCommitRes.ok) {
        res.status(502).json({ error: 'GitHub কমিট তৈরি করা যায়নি।' });
        return;
      }
      const newCommitData = (await newCommitRes.json()) as { sha?: string; html_url?: string };

      const updateRefRes = await fetch(`${baseApi}/git/refs/heads/${encodedBranchPath}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ sha: newCommitData.sha, force: false }),
      });
      if (!updateRefRes.ok) {
        res.status(502).json({ error: 'GitHub ব্রাঞ্চ আপডেট করা যায়নি।' });
        return;
      }

      const store = readStore();
      appendHistory(store, {
        action: 'settings',
        title: `GitHub-এ ${treeEntries.length}টি ফাইল পুশ হয়েছে (${gh.repo})`,
        url: newCommitData.html_url || `https://github.com/${gh.repo}`,
      });
      writeStoreAtomic(store);

      res.json({
        ok: true,
        repo: gh.repo,
        branch: gh.branch,
        fileCount: treeEntries.length,
        commitUrl: newCommitData.html_url || `https://github.com/${gh.repo}`,
        history: store.history,
      });
    } catch {
      res.status(502).json({ error: 'GitHub API-এর সাথে সংযোগ করা যায়নি।' });
    }
  });

  // Catch unknown /api routes cleanly
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deshi Video server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
