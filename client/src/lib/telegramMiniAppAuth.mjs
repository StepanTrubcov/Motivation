import { createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto';

const MAIN_BOT_ID = '8440692953';
const TELEGRAM_PUBLIC_KEY = createPublicKey({
  key: Buffer.from('302a300506032b6570032100e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d', 'hex'),
  format: 'der',
  type: 'spki',
});
const ONE_DAY_SECONDS = 24 * 60 * 60;

export function telegramMiniAppUserId(request, { allowBot = false } = {}) {
  const initData = request.headers.get('x-telegram-init-data');
  if (!initData) {
    // The development app already uses this single test account outside Telegram.
    return process.env.NODE_ENV === 'development' ? '123' : null;
  }
  if (initData.length > 8192) return null;

  const params = new URLSearchParams(initData);
  if (new Set(params.keys()).size !== params.size) return null;
  const signature = params.get('signature');
  const authDate = Number(params.get('auth_date'));
  const age = Math.floor(Date.now() / 1000) - authDate;
  if (!Number.isSafeInteger(authDate) || age < -60 || age > ONE_DAY_SECONDS) return null;

  const hash = params.get('hash');
  params.delete('hash');
  params.delete('signature');
  params.sort();
  const fields = [...params].map(([key, value]) => `${key}=${value}`);

  try {
    if (signature) {
      if (!/^[a-zA-Z0-9_-]+={0,2}$/.test(signature)) return null;
      const signed = Buffer.from(signature, 'base64url');
      const botId = process.env.TELEGRAM_MINI_APP_BOT_ID || MAIN_BOT_ID;
      const message = [`${botId}:WebAppData`, ...fields].join('\n');
      if (signed.length !== 64 || !verify(null, Buffer.from(message), TELEGRAM_PUBLIC_KEY, signed)) return null;
    } else {
      const secret = process.env.BOT_REMINDER_SERVICE_SECRET;
      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!/^[a-f0-9]{64}$/.test(hash ?? '')) return null;
      // A short-lived server credential is separate from the public Telegram certificate.
      const keys = [botToken, ...(allowBot && Math.abs(age) <= 60 ? [secret] : [])].filter(Boolean);
      if (!keys.some(key => {
        const derived = createHmac('sha256', 'WebAppData').update(key).digest();
        const expected = createHmac('sha256', derived).update(fields.join('\n')).digest();
        return timingSafeEqual(expected, Buffer.from(hash, 'hex'));
      })) return null;
    }
    const { id } = JSON.parse(params.get('user'));
    return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
  } catch {
    return null;
  }
}
