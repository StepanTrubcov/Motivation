import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareTelegramWindow } from './telegramWindow.mjs';

function createWebApp(overrides = {}) {
  const calls = [];
  const listeners = new Map();
  const app = {
    initData: 'fixture',
    platform: 'android',
    isFullscreen: false,
    isExpanded: false,
    isVersionAtLeast: version => version === '8.0',
    ready: () => calls.push('ready'),
    expand: () => calls.push('expand'),
    requestFullscreen: () => calls.push('requestFullscreen'),
    onEvent: (event, listener) => listeners.set(event, listener),
    offEvent(event, listener) {
      assert.equal(listeners.get(event), listener);
      listeners.delete(event);
    },
    ...overrides,
  };
  return { app, calls, listeners };
}

test('mobile Telegram requests fullscreen without expanding the sheet first', () => {
  for (const platform of ['android', 'android_x', 'ios']) {
    const { app, calls, listeners } = createWebApp({ platform });
    prepareTelegramWindow(app);

    assert.deepEqual(calls, ['ready', 'requestFullscreen']);
    listeners.get('fullscreenChanged')();
    assert.equal(listeners.size, 0);
  }
});

test('an already fullscreen Mini App keeps its launch mode', () => {
  const { app, calls } = createWebApp({ isFullscreen: true });
  prepareTelegramWindow(app);
  assert.deepEqual(calls, ['ready']);
});

test('desktop and older clients keep the standard expanded window', () => {
  for (const overrides of [{ platform: 'macos' }, { isVersionAtLeast: () => false }]) {
    const { app, calls } = createWebApp(overrides);
    prepareTelegramWindow(app);
    assert.deepEqual(calls, ['ready', 'expand']);
  }
});

test('if the client rejects fullscreen, the app keeps a usable expanded window', () => {
  const { app, calls, listeners } = createWebApp();
  prepareTelegramWindow(app);
  listeners.get('fullscreenFailed')({ error: 'UNSUPPORTED' });

  assert.deepEqual(calls, ['ready', 'requestFullscreen', 'expand']);
  assert.equal(listeners.size, 0);
});

test('a page without Telegram launch data does not request a native window', () => {
  const { app, calls } = createWebApp({ initData: '' });
  prepareTelegramWindow(app);
  assert.deepEqual(calls, []);
});
