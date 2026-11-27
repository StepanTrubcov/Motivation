import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma/prismaPostgresClient';
import { normalizeReminderSettings } from '@/lib/reminderSettings.mjs';
import { telegramMiniAppUserId } from '@/lib/telegramMiniAppAuth.mjs';

function response(data, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request) {
  const telegramId = telegramMiniAppUserId(request);
  if (!telegramId) return response({ error: 'TELEGRAM_SESSION_REQUIRED' }, 401);

  try {
    const user = await prisma.user.findUnique({
      where: { telegramId },
      select: { reminderSettings: true },
    });
    return user
      ? response({ settings: normalizeReminderSettings(user.reminderSettings) })
      : response({ error: 'PROFILE_NOT_FOUND' }, 404);
  } catch (error) {
    console.error('Could not load reminder settings:', error);
    return response({ error: 'REMINDERS_UNAVAILABLE' }, 500);
  }
}

export async function PUT(request) {
  const telegramId = telegramMiniAppUserId(request);
  if (!telegramId) return response({ error: 'TELEGRAM_SESSION_REQUIRED' }, 401);
  const settings = normalizeReminderSettings(await request.json().catch(() => null));
  if (!settings) return response({ error: 'INVALID_REMINDER_SETTINGS' }, 400);

  try {
    const saved = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE "telegramId" = ${telegramId} FOR UPDATE`;
      const user = await tx.user.findUnique({
        where: { telegramId },
        select: { id: true, progressMeta: true },
      });
      if (!user) return null;

      const onboardingStage = user.progressMeta?.onboardingStage || 'done';
      const finishesOnboarding = onboardingStage === 'reminders';
      const updated = await tx.user.update({
        where: { id: user.id },
        data: {
          reminderSettings: settings,
          ...((settings.timeZone || finishesOnboarding) && {
            progressMeta: {
              ...user.progressMeta,
              ...(settings.timeZone && { timeZone: settings.timeZone }),
              ...(finishesOnboarding && { onboardingStage: 'done' }),
            },
          }),
        },
        select: { reminderSettings: true },
      });
      return { settings: updated.reminderSettings, onboardingStage: finishesOnboarding ? 'done' : onboardingStage,
        timeZone: settings.timeZone || user.progressMeta?.timeZone || 'UTC' };
    });

    return saved ? response(saved) : response({ error: 'PROFILE_NOT_FOUND' }, 404);
  } catch (error) {
    console.error('Could not save reminder settings:', error);
    return response({ error: 'REMINDERS_UNAVAILABLE' }, 500);
  }
}
