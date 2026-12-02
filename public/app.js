import { api } from './api.js';

/* =======================================================================
   Фронтенд. Ванильный JS: обращается к /api/* и рисует интерфейс.
   Логики здесь нет — все правила живут на сервере, в сервисах.
   ======================================================================= */

const STATUS_LABELS = {
  todo: 'К выполнению',
  in_progress: 'В работе',
  done: 'Выполнено',
};

const state = {
  filters: { search: '', status: '', userId: '', sort: 'createdAt', order: 'desc' },
  users: [],
  tasks: [],
};

const $ = (selector, root = document) => root.querySelector(selector);

/* --------------------------- Утилиты ---------------------------------- */

const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );

const formatDate = (iso) => {
  if (!iso) return '';
  const date = new Date(iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
};

const debounce = (fn, ms = 300) => {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
};

let toastTimer;
function toast(message, kind = 'error') {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast toast-${kind}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 4000);
}

/* --------------------------- Загрузка --------------------------------- */

async function loadHealth() {
  try {
    const { status } = await api.get('/api/health');
    $('#health').textContent = `API: ${status}`;
    $('#health').classList.add('badge-ok');
  } catch {
    $('#health').textContent = 'API недоступен';
    $('#health').classList.add('badge-bad');
  }
}

async function loadUsers() {
  const { items } = await api.get('/api/users?limit=100');
  state.users = items;
  renderUsers();
  renderUserOptions();
}

async function loadTasks() {
  const { search, status, userId, sort, order } = state.filters;
  const params = new URLSearchParams({ limit: '50', sort, order });
  if (search) params.set('search', search);
  if (status) params.set('status', status);
  if (userId) params.set('userId', userId);

  const { items } = await api.get(`/api/tasks?${params}`);
  state.tasks = items;
  renderTasks();
}

async function refresh() {
  try {
    await Promise.all([loadUsers(), loadTasks()]);
    renderStats();
  } catch (err) {
    toast(err.message);
  }
}

/* ---------------------------- Отрисовка ------------------------------- */

function renderStats() {
  // Карточки считаются из уже загруженного списка — отдельного эндпоинта нет.
  const count = (status) => state.tasks.filter((t) => t.status === status).length;
  const cards = [
    ['Задач в списке', state.tasks.length],
    ['К выполнению', count('todo')],
    ['В работе', count('in_progress')],
    ['Выполнено', count('done')],
    ['Высокий приоритет', state.tasks.filter((t) => t.priority >= 4 && t.status !== 'done').length],
    ['Пользователей', state.users.length],
  ];

  $('#stats').innerHTML = cards
    .map(
      ([label, value]) => `
        <div class="card">
          <span class="card-value">${escapeHtml(value)}</span>
          <span class="card-label">${escapeHtml(label)}</span>
        </div>`
    )
    .join('');
}

function renderTasks() {
  const container = $('#tasks');

  if (!state.tasks.length) {
    container.innerHTML = '<p class="empty">Задач не найдено. Измените фильтры или создайте новую.</p>';
    return;
  }

  container.innerHTML = state.tasks
    .map((task) => {
      const options = Object.entries(STATUS_LABELS)
        .map(
          ([value, label]) =>
            `<option value="${value}"${value === task.status ? ' selected' : ''}>${label}</option>`
        )
        .join('');

      return `
        <article class="row" data-id="${task.id}">
          <div class="row-main">
            <div class="row-title">
              <span class="priority p${task.priority}">P${task.priority}</span>
              <span class="task-title ${task.status === 'done' ? 'is-done' : ''}">${escapeHtml(task.title)}</span>
            </div>
            <div class="row-sub">
              #${task.id} · ${escapeHtml(task.userName)} · создано ${escapeHtml(formatDate(task.createdAt))}
            </div>
            ${task.description ? `<p class="row-desc">${escapeHtml(task.description)}</p>` : ''}
          </div>
          <div class="row-actions">
            <select class="status-select" data-action="status" aria-label="Статус">${options}</select>
            <button class="btn btn-ghost" data-action="edit" title="Изменить">✎</button>
            <button class="btn btn-ghost btn-danger" data-action="delete" title="Удалить">✕</button>
          </div>
        </article>`;
    })
    .join('');
}

function renderUsers() {
  const container = $('#users');

  if (!state.users.length) {
    container.innerHTML = '<p class="empty">Пользователей пока нет.</p>';
    return;
  }

  container.innerHTML = state.users
    .map(
      (user) => `
        <article class="row" data-id="${user.id}">
          <div class="row-main">
            <div class="row-title">${escapeHtml(user.name)}</div>
            <div class="row-sub">${escapeHtml(user.email)}</div>
          </div>
          <div class="row-side">${user.tasksTotal} задач · ${user.tasksDone} выполнено</div>
          <div class="row-actions">
            <button class="btn btn-ghost" data-action="edit" title="Изменить">✎</button>
            <button class="btn btn-ghost btn-danger" data-action="delete" title="Удалить">✕</button>
          </div>
        </article>`
    )
    .join('');
}

function renderUserOptions() {
  const current = state.filters.userId;
  $('#task-user').innerHTML =
    '<option value="">Все исполнители</option>' +
    state.users
      .map(
        (u) =>
          `<option value="${u.id}"${String(u.id) === String(current) ? ' selected' : ''}>${escapeHtml(u.name)}</option>`
      )
      .join('');

  $('#task-form [name="userId"]').innerHTML = state.users
    .map((u) => `<option value="${u.id}">${escapeHtml(u.name)}</option>`)
    .join('');
}

/* --------------------------- Модальные окна --------------------------- */

function openTaskDialog(task = null) {
  const dialog = $('#task-dialog');
  const form = $('#task-form');

  form.reset();
  $('#task-dialog-title').textContent = task ? `Задача #${task.id}` : 'Новая задача';

  if (task) {
    form.elements.id.value = task.id;
    form.elements.title.value = task.title;
    form.elements.description.value = task.description;
    form.elements.status.value = task.status;
    form.elements.priority.value = String(task.priority);
    form.elements.userId.value = String(task.userId);
  }

  dialog.showModal();
  form.elements.title.focus();
}

function openUserDialog(user = null) {
  const dialog = $('#user-dialog');
  const form = $('#user-form');

  form.reset();
  $('#user-dialog-title').textContent = user ? `Пользователь #${user.id}` : 'Новый пользователь';

  if (user) {
    form.elements.id.value = user.id;
    form.elements.name.value = user.name;
    form.elements.email.value = user.email;
  }

  dialog.showModal();
  form.elements.name.focus();
}

/* --------------------------- Действия --------------------------------- */

async function submitTaskForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;

  const payload = {
    title: form.elements.title.value.trim(),
    description: form.elements.description.value.trim(),
    status: form.elements.status.value,
    priority: Number(form.elements.priority.value),
    userId: Number(form.elements.userId.value),
  };

  try {
    if (id) {
      await api.patch(`/api/tasks/${id}`, payload);
      toast('Задача обновлена', 'ok');
    } else {
      await api.post('/api/tasks', payload);
      toast('Задача создана', 'ok');
    }
    $('#task-dialog').close();
    await refresh();
  } catch (err) {
    toast(err.message);
  }
}

async function submitUserForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;

  const payload = {
    name: form.elements.name.value.trim(),
    email: form.elements.email.value.trim(),
  };

  try {
    if (id) {
      await api.patch(`/api/users/${id}`, payload);
      toast('Пользователь обновлён', 'ok');
    } else {
      await api.post('/api/users', payload);
      toast('Пользователь создан', 'ok');
    }
    $('#user-dialog').close();
    await refresh();
  } catch (err) {
    toast(err.message);
  }
}

async function onTasksClick(event) {
  const row = event.target.closest('.row');
  if (!row) return;
  const id = row.dataset.id;

  if (event.target.dataset.action === 'edit') {
    openTaskDialog(state.tasks.find((t) => String(t.id) === id));
  }

  if (event.target.dataset.action === 'delete') {
    if (!confirm('Удалить задачу?')) return;
    try {
      await api.del(`/api/tasks/${id}`);
      toast('Задача удалена', 'ok');
      await refresh();
    } catch (err) {
      toast(err.message);
    }
  }
}

async function onTasksChange(event) {
  if (event.target.dataset.action !== 'status') return;
  const id = event.target.closest('.row').dataset.id;

  try {
    await api.patch(`/api/tasks/${id}`, { status: event.target.value });
    toast('Статус обновлён', 'ok');
    await refresh();
  } catch (err) {
    toast(err.message);
    await refresh();
  }
}

async function onUsersClick(event) {
  const row = event.target.closest('.row');
  if (!row) return;
  const id = row.dataset.id;

  if (event.target.dataset.action === 'edit') {
    openUserDialog(state.users.find((u) => String(u.id) === id));
  }

  if (event.target.dataset.action === 'delete') {
    if (!confirm('Удалить пользователя вместе с его задачами?')) return;
    try {
      await api.del(`/api/users/${id}`);
      toast('Пользователь удалён', 'ok');
      await refresh();
    } catch (err) {
      toast(err.message);
    }
  }
}

/* --------------------------- Инициализация ---------------------------- */

function bindEvents() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-active', t === tab));
      $('#view-tasks').hidden = tab.dataset.tab !== 'tasks';
      $('#view-users').hidden = tab.dataset.tab !== 'users';
    });
  });

  const reloadTasks = (err) => toast(err.message);
  $('#task-search').addEventListener(
    'input',
    debounce((e) => {
      state.filters.search = e.target.value.trim();
      loadTasks().catch(reloadTasks);
    })
  );
  $('#task-status').addEventListener('change', (e) => {
    state.filters.status = e.target.value;
    loadTasks().catch(reloadTasks);
  });
  $('#task-user').addEventListener('change', (e) => {
    state.filters.userId = e.target.value;
    loadTasks().catch(reloadTasks);
  });
  $('#task-sort').addEventListener('change', (e) => {
    state.filters.sort = e.target.value;
    loadTasks().catch(reloadTasks);
  });

  $('#task-new').addEventListener('click', () => openTaskDialog());
  $('#user-new').addEventListener('click', () => openUserDialog());

  $('#user-search').addEventListener(
    'input',
    debounce(async (e) => {
      const { items } = await api.get(`/api/users?limit=100&search=${encodeURIComponent(e.target.value.trim())}`);
      state.users = items;
      renderUsers();
      renderStats();
    })
  );

  $('#task-form').addEventListener('submit', submitTaskForm);
  $('#user-form').addEventListener('submit', submitUserForm);
  $('#tasks').addEventListener('click', onTasksClick);
  $('#tasks').addEventListener('change', onTasksChange);
  $('#users').addEventListener('click', onUsersClick);

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => btn.closest('dialog').close());
  });
}

loadHealth();
bindEvents();
refresh();
