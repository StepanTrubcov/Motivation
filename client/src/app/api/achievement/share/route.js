import { withUserApi } from '@/lib/userApiAccess.mjs';
import { NextResponse } from 'next/server';
import { POST as createAchievementImage } from '../image/route';

async function post(request) {
  try {
    const { title, description, username } = await request.json();

    if (!title || !description) {
      return NextResponse.json({ success: false, message: 'Не хватает данных' }, { status: 400 });
    }

    const imageResponse = await createAchievementImage(new Request(new URL('/api/achievement/image', request.url), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-telegram-init-data': request.headers.get('x-telegram-init-data') || '',
      },
      body: JSON.stringify({
        title,
        description,
        username: username || 'user'
      })
    }));

    if (!imageResponse.ok) {
      throw new Error(`Failed to generate image: ${imageResponse.status}`);
    }

    const imageData = await imageResponse.json();

    return NextResponse.json({
      success: true,
      url: imageData.url, // URL с ID, без параметров в строке запроса
    });
  } catch (error) {
    console.error('❌ Ошибка генерации share-картинки:', error);
    // Возвращаем placeholder изображение в случае ошибки
    return NextResponse.json({
      success: true,
      url: 'https://placehold.co/1200x630/0b0b0b/ffffff?text=Ошибка+генерации',
    }, { status: 200 });
  }
}

export const POST = withUserApi(post);
