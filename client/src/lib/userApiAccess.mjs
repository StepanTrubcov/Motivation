import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/prismaPostgresClient';
import { telegramMiniAppUserId } from './telegramMiniAppAuth.mjs';
import { verifyBotReminderRequest } from './botReminderDelivery.mjs';

function denied(status = 403) {
  return NextResponse.json(
    { error: status === 401 ? 'TELEGRAM_SESSION_REQUIRED' : 'ACCESS_DENIED' },
    { status, headers: { 'Cache-Control': 'private, no-store' } },
  );
}

export function withUserApi(handler, { param, query, body, databaseId = false } = {}) {
  return async (request, context) => {
    const telegramId = telegramMiniAppUserId(request, { allowBot: true });
    if (!telegramId) return denied(401);

    const field = param || query || body;
    if (field) {
      let id;
      if (param) id = (await context.params)[param];
      else if (query) id = new URL(request.url).searchParams.get(query);
      else id = (await request.clone().json().catch(() => null))?.[body];
      if (id != null && id !== '') {
        if (databaseId) {
          if (typeof id !== 'string') return denied();
          try {
            const owner = await prisma.user.findUnique({ where: { telegramId }, select: { id: true } });
            if (owner?.id !== id) return denied();
          } catch {
            return NextResponse.json({ error: 'PROFILE_UNAVAILABLE' }, { status: 503 });
          }
        } else if (String(id) !== telegramId) {
          return denied();
        }
      }
    }
    return handler(request, context);
  };
}

export function withServiceApi(handler, { administrative = false } = {}) {
  return async (request, context) => {
    const secret = administrative
      ? process.env.PROGRESS_ADMIN_SERVICE_SECRET
      : process.env.BOT_REMINDER_SERVICE_SECRET || process.env.TELEGRAM_BOT_TOKEN;
    if (!verifyBotReminderRequest(request.method, request.headers.get('x-bot-service-auth'),
      secret, Date.now(), new URL(request.url).pathname)) return denied();
    return handler(request, context);
  };
}
