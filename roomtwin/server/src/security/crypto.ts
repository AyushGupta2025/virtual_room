import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let cachedKey: Buffer | null = null;

export function initCryptoKey(dataDir: string, envSecret?: string): void {
  if (envSecret && envSecret.trim().length >= 8) {
    cachedKey = crypto.createHash('sha256').update(envSecret.trim()).digest();
    return;
  }

  fs.mkdirSync(dataDir, { recursive: true });
  const keyPath = path.join(dataDir, '.roomtwin.key');
  if (fs.existsSync(keyPath)) {
    const raw = fs.readFileSync(keyPath, 'utf8').trim();
    cachedKey = Buffer.from(raw, 'hex');
    if (cachedKey.length === 32) return;
  }

  const key = crypto.randomBytes(32);
  fs.writeFileSync(keyPath, key.toString('hex'), { mode: 0o600 });
  cachedKey = key;
}

function getKey(): Buffer {
  if (!cachedKey) {
    throw new Error('Crypto key not initialized.');
  }
  return cachedKey;
}

export function encryptSensitiveText(plain: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitiveText(payload: string): string {
  if (!payload.startsWith('enc1:')) {
    return payload;
  }
  const parts = payload.split(':');
  if (parts.length !== 4) return payload;
  const iv = Buffer.from(parts[1], 'hex');
  const tag = Buffer.from(parts[2], 'hex');
  const encrypted = Buffer.from(parts[3], 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}
