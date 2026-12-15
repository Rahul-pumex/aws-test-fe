const API_BASE = window.API_BASE || 'http://localhost:3001/api';

const statusEl = document.getElementById('status');
const listEl = document.getElementById('notes-list');
const form = document.getElementById('note-form');
const noteIdInput = document.getElementById('note-id');
const titleInput = document.getElementById('title');
const bodyInput = document.getElementById('body');
const submitBtn = document.getElementById('submit-btn');
const cancelEditBtn = document.getElementById('cancel-edit-btn');
const searchInput = document.getElementById('search-input');

const notesBadge = document.getElementById('notes-badge');
const statsBadge = document.getElementById('stats-badge');
const statTotalEl = document.getElementById('stat-total');
const stat24hEl = document.getElementById('stat-24h');
const statAvgEl = document.getElementById('stat-avg');

let allNotes = [];

function showStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.className = 'status' + (isError ? ' error' : '');
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderNotes() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = q
    ? allNotes.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          (n.body && n.body.toLowerCase().includes(q))
      )
    : allNotes;

  listEl.innerHTML = '';
  if (filtered.length === 0) {
    listEl.innerHTML = '<li class="note-item"><span class="note-date">No notes yet.</span></li>';
    return;
  }

  filtered.forEach((note) => {
    const li = document.createElement('li');
    li.className = 'note-item';
    li.innerHTML = `
      <div>
        <div class="note-title">${escHtml(note.title)}</div>
        ${note.body ? `<div class="note-body">${escHtml(note.body)}</div>` : ''}
        <div class="note-date">${new Date(note.created_at).toLocaleString()}</div>
      </div>
      <div class="note-actions">
        <button class="btn btn-ghost btn-sm btn-edit" data-id="${note.id}" type="button">Edit</button>
        <button class="btn btn-danger btn-sm" data-id="${note.id}" type="button">Delete</button>
      </div>
    `;
    listEl.appendChild(li);
  });
}

async function fetchNotes() {
  try {
    const res = await fetch(`${API_BASE}/notes`);
    if (!res.ok) throw new Error();
    const instance = res.headers.get('X-Served-By');
    allNotes = await res.json();
    renderNotes();
    notesBadge.textContent = `notes: ${instance ? instance.slice(0, 8) : 'ok'}`;
    notesBadge.className = 'pill ok';
    showStatus(`${allNotes.length} note(s) loaded`);
  } catch {
    notesBadge.textContent = 'notes: down';
    notesBadge.className = 'pill err';
    showStatus('Could not reach backend — is it running?', true);
  }
}

async function fetchStats() {
  try {
    const res = await fetch(`${API_BASE}/stats`);
    if (!res.ok) throw new Error();
    const data = await res.json();
    const instance = res.headers.get('X-Served-By') || data.instance;
    statTotalEl.textContent = data.totalNotes ?? 0;
    stat24hEl.textContent = data.notesLast24h ?? 0;
    statAvgEl.textContent = `${data.avgBodyLength ?? 0} chars`;
    statsBadge.textContent = `stats: ${instance ? instance.slice(0, 8) : 'ok'}`;
    statsBadge.className = 'pill ok';
  } catch {
    statsBadge.textContent = 'stats: down';
    statsBadge.className = 'pill err';
  }
}

function resetForm() {
  noteIdInput.value = '';
  form.reset();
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

document.getElementById('test-lb-btn').addEventListener('click', () => {
  Promise.all([fetchNotes(), fetchStats()]);
});

Promise.all([fetchNotes(), fetchStats()]);
