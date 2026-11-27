import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/prismaPostgresClient';
import { normalizeReminderSettings } from '@/lib/reminderSettings.mjs';
import { userTimeZone } from '@/lib/userDay.mjs';
import { isReminderDay, REMINDER_KINDS, updateReminderDelivery, verifyBotReminderRequest } from '@/lib/botReminderDelivery.mjs';
import { checkScheduledAchievements, releaseAchievementNotice, reserveAchievementNotice } from '@/lib/botAchievementChecks.mjs';

const PAGE_SIZE = 200;

function response(data, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

function authorized(request) {
  return verifyBotReminderRequest(request.method, request.headers.get('x-bot-service-auth'),
    process.env.BOT_REMINDER_SERVICE_SECRET || process.env.TELEGRAM_BOT_TOKEN);
}

export async function GET(request) {
  if (!authorized(request)) return response({ error: 'BOT_SERVICE_AUTH_REQUIRED' }, 401);
  const after = new URL(request.url).searchParams.get('after') ?? '';
  if (after.length > 100) return response({ error: 'INVALID_CURSOR' }, 400);

  try {
    const rows = await prisma.$queryRaw`
      SELECT u.id, u."telegramId", u.language::text, u."usersTag", u."reminderSettings",
             u."progressMeta"->>'timeZone' AS "timeZone", d.state AS delivery
      FROM "User" u
      LEFT JOIN "BotReminderDelivery" d ON d."userId" = u.id
      WHERE u.id > ${after}
      ORDER BY u.id
      LIMIT ${PAGE_SIZE + 1}
    `;
    const users = rows.slice(0, PAGE_SIZE).map(user => ({
      ...user, timeZone: userTimeZone(user), reminderSettings: normalizeReminderSettings(user.reminderSettings),
    }));
    return response({ users, next: rows.length > PAGE_SIZE ? users.at(-1).id : null });
  } catch (error) {
    console.error('Could not load reminder recipients:', error);
    return response({ error: 'REMINDERS_UNAVAILABLE' }, 500);
  }
}

export async function POST(request) {
  if (!authorized(request)) return response({ error: 'BOT_SERVICE_AUTH_REQUIRED' }, 401);
  const input = await request.json().catch(() => null);
  const achievement = input?.kind === 'achievement';
  const weekly = input?.kind === 'weekly';
  const confirmWeekly = weekly && input.action === 'confirm';
  if (!input || (!confirmWeekly && !['claim', 'release'].includes(input.action)) ||
      (!achievement && !REMINDER_KINDS.has(input.kind)) ||
      (confirmWeekly && (!Number.isSafeInteger(input.messageId) || input.messageId <= 0)) ||
      (achievement && !['morning', 'evening'].includes(input.slot)) ||
      !isReminderDay(input.day) || (input.kind === 'expired' && !isReminderDay(input.expiredOn)) ||
      typeof input.userId !== 'string' || !input.userId || input.userId.length > 100 ||
      typeof input.token !== 'string' || !/^[a-f0-9-]{36}$/.test(input.token)) {
    return response({ error: 'INVALID_REMINDER_DELIVERY' }, 400);
  }

  try {
    const record = async tx => {
      const [user] = await tx.$queryRaw`SELECT id, "reminderSettings" FROM "User" WHERE id = ${input.userId} FOR UPDATE`;
      if (!user) return { claimed: false };
      const settings = normalizeReminderSettings(user.reminderSettings);
      if (!achievement && !weekly && input.action === 'claim' && (settings?.mode === 'off' ||
          JSON.stringify(settings) !== JSON.stringify(normalizeReminderSettings(input.settings)))) {
        return { claimed: false };
      }

      const existing = await tx.botReminderDelivery.findUnique({ where: { userId: user.id } });
      let updated;
      if (achievement) {
        const previous = existing?.state?.achievements;
        if (input.action === 'release') {
          const next = releaseAchievementNotice(previous, input);
          if (next) updated = { state: { ...existing.state, achievements: next } };
        } else if (!previous?.checks?.[input.day]?.[input.slot]) {
          const now = new Date();
          const assignments = await checkScheduledAchievements(tx, user.id, now);
          const next = reserveAchievementNotice(previous, input, assignments, settings?.mode !== 'off', now);
          updated = { state: { ...existing?.state, achievements: next.state }, count: next.count };
        }
      } else {
        updated = updateReminderDelivery(existing?.state, input);
      }
      if (!updated) return { claimed: false };
      await tx.botReminderDelivery.upsert({
        where: { userId: user.id },
        create: { userId: user.id, state: updated.state },
        update: { state: updated.state },
      });
      if (input.action === 'release') return { released: true };
      if (confirmWeekly) return { confirmed: true };
      return achievement ? { claimed: true, count: updated.count } : { claimed: true, photo: updated.photo };
    };
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await prisma.$transaction(record, achievement ? { isolationLevel: 'Serializable' } : undefined);
        return response(result);
      } catch (error) {
        if (!achievement || attempt >= 3 || !['P2034', 'P2002'].includes(error.code)) throw error;
      }
    }
  } catch (error) {
    console.error('Could not record reminder delivery:', error);
    return response({ error: 'REMINDERS_UNAVAILABLE' }, 500);
  }
}
