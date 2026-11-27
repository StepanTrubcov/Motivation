import { withUserApi } from '@/lib/userApiAccess.mjs';
import { prisma } from '@/lib/prisma/prismaPostgresClient';
import { NextResponse } from 'next/server';
import { CUSTOM_GOAL_TITLE_MAX_LENGTH, normalizeCustomGoalTitle } from '@/lib/customGoalTitle.mjs';

// POST /api/custom-goals - создание новой пользовательской цели
async function post(request) {
  try {
    const { userId, title: requestedTitle, category } = await request.json();

    // Валидация входных данных
    if (!userId || !requestedTitle || !category) {
      return NextResponse.json(
        { error: 'userId, title, and category are required' }, 
        { status: 400 }
      );
    }

    const title = normalizeCustomGoalTitle(requestedTitle);
    if (!title) {
      return NextResponse.json({ error: `Goal title must be 1–${CUSTOM_GOAL_TITLE_MAX_LENGTH} characters` }, { status: 400 });
    }

    // Проверка, что категория допустима
    const validCategories = ['Sport', 'Discipline', 'Self_development', 'Spirituality'];
    if (!validCategories.includes(category)) {
      return NextResponse.json(
        { error: `Invalid category. Must be one of: ${validCategories.join(', ')}` }, 
        { status: 400 }
      );
    }

    // Создание новой цели
    const newGoal = await prisma.goal.create({
      data: {
        title,
        points: 20, // По умолчанию 20 очков для пользовательских целей
        status: 'not_started',
        category,
        progress: 0,
        description: `Пользовательская цель: ${title}`,
        userId,
      },
    });

    return NextResponse.json(newGoal, { status: 201 });
  } catch (error) {
    console.error('Error creating custom goal:', error);
    return NextResponse.json(
      { error: 'Failed to create custom goal' }, 
      { status: 500 }
    );
  }
}

export const POST = withUserApi(post, { body: "userId", databaseId: true });
