import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto';

/** 用配置密钥派生 32 字节 AES key */
function deriveKey(secret: string): Buffer {
  return createHash('sha256').update(secret || 'modelbridge-dev-secret').digest();
}

/** AES-256-GCM 加密，输出 base64(iv.tag.ciphertext) */
export function encryptSecret(plain: string, secret: string): string {
  if (!plain) return '';
  const key = deriveKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

/** 解密 encryptSecret 产物 */
export function decryptSecret(payload: string, secret: string): string {
  if (!payload) return '';
  const key = deriveKey(secret);
  const buf = Buffer.from(payload, 'base64');
  if (buf.length < 28) return '';
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function maskSecret(value: string, head = 6, tail = 4): string {
  if (!value) return '';
  if (value.length <= head + tail) return '***';
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}