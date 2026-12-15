// Point this at your backend. In production, set window.API_BASE via an env var
// injected at build time (Amplify environment variables -> window.API_BASE).
const API_BASE = window.API_BASE || 'http://localhost:3001/api';

const statusEl = document.getElementById('status');
const listEl = document.getElementById('notes-list');
const form = document.getElementById('note-form');
const formTitle = document.getElementById('form-title');
const noteIdInput = document.getElementById('note-id');
const titleInput = document.getElementById('title');
const bodyInput = document.getElementById('body');
const submitBtn = document.getElementById('submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');
const searchInput = document.getElementById('search-input');

const statTotalEl = document.getElementById('stat-total');
const stat24hEl = document.getElementById('stat-24h');
const statAvgEl = document.getElementById('stat-avg');
const statLatestEl = document.getElementById('stat-latest');
const notesHealthEl = document.getElementById('notes-health');
const notesInstanceEl = document.getElementById('notes-instance');
const statsHealthEl = document.getElementById('stats-health');
const statsInstanceEl = document.getElementById('stats-instance');
const lbLogEl = document.getElementById('lb-log');

let allNotes = [];

function showStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.className = 'status' + (isError ? ' error' : '');
}

function appendLbLog(service, instance, endpoint) {
  const li = document.createElement('li');
  const time = new Date().toLocaleTimeString();
  li.textContent = `[${time}] ${service} (${endpoint}) -> ${instance || 'unknown'}`;
  lbLogEl.prepend(li);
  while (lbLogEl.children.length > 20) {
    lbLogEl.removeChild(lbLogEl.lastChild);
  }
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderNotes() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = query
    ? allNotes.filter(
        (n) =>
          n.title.toLowerCase().includes(query) ||
          (n.body && n.body.toLowerCase().includes(query))
      )
    : allNotes;

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    listEl.innerHTML = '<li class="note-item"><div class="note-date">No notes found.</div></li>';
    return;
  }

  filtered.forEach((note) => {
    const li = document.createElement('li');
    li.className = 'note-item';
    li.innerHTML = `
      <div class="note-content">
        <div class="note-title">${escHtml(note.title)}</div>
        ${note.body ? `<div class="note-body">${escHtml(note.body)}</div>` : ''}
        <div class="note-date">${new Date(note.created_at).toLocaleString()}</div>
      </div>
      <div class="note-actions">
        <button class="btn btn-edit" data-id="${note.id}" type="button">Edit</button>
        <button class="btn btn-danger" data-id="${note.id}" type="button">Delete</button>
      </div>
    `;
    listEl.appendChild(li);
  });
}

async function fetchNotes() {
  try {
    const res = await fetch(`${API_BASE}/notes`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const instance = res.headers.get('X-Served-By');
    allNotes = await res.json();
    renderNotes();
    if (instance) {
      notesInstanceEl.textContent = `Instance: ${instance}`;
      appendLbLog('notes-service', instance, 'GET /api/notes');
    }
    showStatus(`${allNotes.length} note(s) loaded from notes-service`);
  } catch (e) {
    showStatus('Could not reach notes-service — check ALB/backend status', true);
  }
}

async function fetchStats() {
  try {
    const res = await fetch(`${API_BASE}/stats`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const instance = res.headers.get('X-Served-By') || data.instance;

    statTotalEl.textContent = data.totalNotes ?? 0;
    stat24hEl.textContent = `Last 24h: ${data.notesLast24h ?? 0}`;
    statAvgEl.textContent = `${data.avgBodyLength ?? 0} chars`;
    statLatestEl.textContent = data.latestNoteAt
      ? `Latest: ${new Date(data.latestNoteAt).toLocaleString()}`
      : 'Latest: —';

    statsHealthEl.textContent = 'Healthy';
    statsHealthEl.className = 'health-pill ok';
    statsInstanceEl.textContent = `Instance: ${instance || 'unknown'}`;
    appendLbLog('stats-service', instance, 'GET /api/stats');
  } catch (e) {
    statsHealthEl.textContent = 'Unreachable';
    statsHealthEl.className = 'health-pill err';
  }
}

async function fetchNotesHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const instance = res.headers.get('X-Served-By') || data.instance;
    notesHealthEl.textContent = `Healthy (${data.db})`;
    notesHealthEl.className = 'health-pill ok';
    notesInstanceEl.textContent = `Instance: ${instance || 'unknown'}`;
  } catch (e) {
    notesHealthEl.textContent = 'Unreachable';
    notesHealthEl.className = 'health-pill err';
  }
}

function resetForm() {
  noteIdInput.value = '';
  form.reset();
  formTitle.textContent = 'Create a Note';
  submitBtn.textContent = 'Add Note';
  cancelEditBtn.classList.add('hidden');
}

listEl.addEventListener('click', async (e) => {
  const id = e.target.dataset.id;
  if (!id) return;

  if (e.target.matches('.btn-danger')) {
    await fetch(`${API_BASE}/notes/${id}`, { method: 'DELETE' });
    await Promise.all([fetchNotes(), fetchStats()]);
  } else if (e.target.matches('.btn-edit')) {
    const note = allNotes.find((n) => String(n.id) === String(id));
    if (!note) return;
    noteIdInput.value = note.id;
    titleInput.value = note.title;
    bodyInput.value = note.body || '';
    formTitle.textContent = `Edit Note #${note.id}`;
    submitBtn.textContent = 'Update Note';
    cancelEditBtn.classList.remove('hidden');
    titleInput.focus();
  }
});

cancelEditBtn.addEventListener('click', resetForm);
searchInput.addEventListener('input', renderNotes);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = noteIdInput.value;
  const title = titleInput.value.trim();
  const body = bodyInput.value.trim();
  if (!title) return;

  try {
    const url = id ? `${API_BASE}/notes/${id}` : `${API_BASE}/notes`;
    const method = id ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, body }),
    });
    if (!res.ok) throw new Error();
    resetForm();
    await Promise.all([fetchNotes(), fetchStats()]);
  } catch {
    showStatus('Failed to save note', true);
  }
});

document.getElementById('refresh-all-btn').addEventListener('click', () => {
  Promise.all([fetchNotesHealth(), fetchNotes(), fetchStats()]);
});

document.getElementById('test-lb-btn').addEventListener('click', () => {
  Promise.all([fetchNotes(), fetchStats()]);
});

document.getElementById('clear-log-btn').addEventListener('click', () => {
  lbLogEl.innerHTML = '';
});

Promise.all([fetchNotesHealth(), fetchNotes(), fetchStats()]);
