import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase, seedDatabase, ensureAdmin, purgeExpiredSessions } from './src/db.js';
import { createApp } from './src/app.js';

const __filename = fileURLToPath(import.meta.url);
const rootDir = path.dirname(__filename);

// Load .env from the project root when present (Node 20.12+).
const envPath = path.join(rootDir, '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch (err) {
    console.warn('Could not load .env file:', err.message);
  }
}

// Persistent storage: set DATA_DIR to keep the SQLite database and uploaded
// photos together inside one folder (handy for hosting volumes, e.g. /var/data).
const dataDir = process.env.DATA_DIR ? path.resolve(rootDir, process.env.DATA_DIR) : '';
const dbFile = dataDir
  ? path.join(dataDir, 'ssetti.db')
  : process.env.DB_FILE
    ? path.resolve(rootDir, process.env.DB_FILE)
    : path.join(rootDir, 'data', 'ssetti.db');
const uploadDir = dataDir ? path.join(dataDir, 'uploads') : path.join(rootDir, 'public', 'uploads');
if (dataDir) fs.mkdirSync(uploadDir, { recursive: true });

const db = openDatabase(dbFile);
seedDatabase(db);
ensureAdmin(db, {
  name: process.env.ADMIN_NAME || 'Ssetti Admin',
  email: process.env.ADMIN_EMAIL || 'admin@ssettimotors.co.ug',
  password: process.env.ADMIN_PASSWORD || 'SsettiAdmin2026!',
});
purgeExpiredSessions(db);

const site = {};
if (process.env.SITE_WHATSAPP) site.whatsapp = process.env.SITE_WHATSAPP;
if (process.env.SITE_PHONE) site.phoneDisplay = process.env.SITE_PHONE;
if (process.env.SITE_EMAIL) site.email = process.env.SITE_EMAIL;

const app = createApp({
  db,
  uploadDir,
  publicDir: path.join(rootDir, 'public'),
  site,
  cookieSecure: process.env.NODE_ENV === 'production',
});

const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, () => {
  console.log('');
  console.log('  Ssetti Motors is running');
  console.log(`  Website:  http://localhost:${port}`);
  console.log(`  Admin:    http://localhost:${port}/#/admin`);
  console.log(`  Database: ${dbFile}`);
  console.log(`  Uploads:  ${uploadDir}`);
  console.log(`  Admin login: ${process.env.ADMIN_EMAIL || 'admin@ssettimotors.co.ug'} (password from .env)`);
  console.log('');
});

function shutdown() {
  server.close(() => {
    try {
      db.close();
    } catch {
      /* ignore */
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
