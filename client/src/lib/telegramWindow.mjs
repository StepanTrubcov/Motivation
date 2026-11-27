const MOBILE_TELEGRAM_PLATFORMS = new Set(['android', 'android_x', 'ios']);

export function prepareTelegramWindow(app) {
  if (!app?.initData) return;

  app.ready();
  if (app.isFullscreen) return;

  const expand = () => {
    if (!app.isExpanded && !app.isFullscreen) app.expand();
  };

  if (!MOBILE_TELEGRAM_PLATFORMS.has(app.platform) ||
      !app.isVersionAtLeast?.('8.0') ||
      typeof app.requestFullscreen !== 'function') {
    expand();
    return;
  }

  const clearListeners = () => {
    app.offEvent('fullscreenChanged', clearListeners);
    app.offEvent('fullscreenFailed', onFullscreenFailed);
  };
  const onFullscreenFailed = ({ error } = {}) => {
    clearListeners();
    if (error !== 'ALREADY_FULLSCREEN') expand();
  };

  app.onEvent('fullscreenChanged', clearListeners);
  app.onEvent('fullscreenFailed', onFullscreenFailed);
  try {
    app.requestFullscreen();
  } catch {
    onFullscreenFailed();
  }
}
