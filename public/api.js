/* ============================================================================
   Работа с API. Отдельный модуль — его импортирует app.js:

     import { api } from './api.js';
     const { items } = await api.get('/api/tasks');

   Файл подключается браузером как ES-модуль (см. <script type="module">).
   ========================================================================== */

async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  // Сервер отвечает одинаково: { error: '...' } при любой неудаче
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);

  return data;
}

const api = {
  get: (url) => request('GET', url),
  post: (url, body) => request('POST', url, body),
  patch: (url, body) => request('PATCH', url, body),
  del: (url) => request('DELETE', url),
};

export { api, request };
