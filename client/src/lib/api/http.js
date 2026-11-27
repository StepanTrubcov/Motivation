import axios from 'axios';

const http = axios.create({ timeout: 15000 });

http.interceptors.request.use(async config => {
  if (typeof window === 'undefined') return config;
  const url = new URL(config.url, window.location.origin);
  if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) return config;

  const { default: webApp } = await import('@twa-dev/sdk');
  if (webApp.initData) config.headers.set('x-telegram-init-data', webApp.initData);
  return config;
});

export default http;
