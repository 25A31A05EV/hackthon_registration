/* ============================================================
   EventX – App logic: views, forms, dashboard, access control
   ============================================================ */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const VIEWS = ['events', 'login', 'register', 'dashboard', 'participants'];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]
  ));
}

function toast(msg, type) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show ' + (type || 'ok');
  setTimeout(() => { t.className = 'toast'; }, 2600);
}

function fmtDate(iso) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

let registerEventId = null;

/* ---------------- Router (with dashboard protection) ---------------- */
function navigate() {
  let hash = (location.hash || '#events').slice(1);
  if (!VIEWS.includes(hash)) hash = 'events';

  /* Protected routes: dashboard and participant records require login */
  if ((hash === 'dashboard' || hash === 'participants') && !Auth.current()) {
    toast('Please login to access your dashboard', 'err');
    location.hash = '#login';
    return;
  }

  $$('.view').forEach(v => v.classList.remove('active'));
  const el = $('#view-' + hash);
  if (el) el.classList.add('active');

  updateNav(hash);
  if (hash === 'events') renderEvents();
  if (hash === 'dashboard') renderDashboard();
  if (hash === 'participants') renderParticipants();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', navigate);

function updateNav(active) {
  const user = Auth.current();
  $$('.auth-only').forEach(e => e.classList.toggle('hidden', !user));
  $$('.guest-only').forEach(e => e.classList.toggle('hidden', !!user));
  $$('[data-nav]').forEach(a => a.classList.toggle('active-link', a.dataset.nav === active));
  $('#navLinks').classList.remove('open');
}

/* ---------------- Events view ---------------- */
function renderEvents() {
  const user = Auth.current();
  const regs = user ? API.getRegistrations(user.id) : [];
  $('#eventList').innerHTML = API.listEvents().map(ev => {
    const reg = regs.find(r => r.eventId === ev.id);
    return '<div class="card event-card">' +
      '<div class="event-date">' + fmtDate(ev.date) + '</div>' +
      '<h3>' + esc(ev.title) + '</h3>' +
      '<p class="muted">' + esc(ev.description) + '</p>' +
      '<div class="event-meta"><span>📍 ' + esc(ev.location) + '</span><span>🏆 ' + esc(ev.prize) + '</span></div>' +
      '<button class="btn btn-primary btn-block" data-register="' + ev.id + '"' + (reg ? ' disabled' : '') + '>' +
      (reg ? 'Registered ✓' : 'Register') + '</button></div>';
  }).join('');
}

/* ---------------- Registration modal ---------------- */
function openRegisterModal(eventId) {
  const user = Auth.current();
  if (!user) {
    toast('Please login to register', 'err');
    location.hash = '#login';
    return;
  }
  const ev = API.getEvent(eventId);
  if (!ev) { toast('Event not found', 'err'); return; }
  registerEventId = eventId;
  $('#modalEventTitle').textContent = ev.title;
  $('#regName').value = user.name;
  $('#regEmail').value = user.email;
  $('#regCollege').value = '';
  $('#regPhone').value = '';
  $('#regModalError').textContent = '';
  $('#regModal').classList.add('show');
}
function closeRegisterModal() {
  $('#regModal').classList.remove('show');
  registerEventId = null;
}

/* ---------------- Dashboard ---------------- */
function renderDashboard() {
  const user = Auth.current();
  if (!user) return;
  $('#welcomeMsg').textContent = 'Welcome, ' + user.name;

  const regs = API.getRegistrations(user.id);
  const teams = API.getMyTeams(user.id);
  $('#statRegs').textContent = regs.length;
  $('#statTeams').textContent = teams.length;

  renderRegistrations(regs);
  renderTeams(user, teams);

  $('#teamEvent').innerHTML = API.listEvents()
    .map(e => '<option value="' + e.id + '">' + esc(e.title) + ' – ' + fmtDate(e.date) + '</option>')
    .join('');
}

function renderRegistrations(regs) {
  if (!regs.length) {
    $('#regList').innerHTML = '<p class="muted">No registrations yet. Browse the <a href="#events">events</a> to register.</p>';
    return;
  }
  $('#regList').innerHTML = '<div class="table-wrap"><table class="table"><thead><tr>' +
    '<th>Event</th><th>Date</th><th>College</th><th>Status</th><th></th></tr></thead><tbody>' +
    regs.map(r => {
      const ev = API.getEvent(r.eventId);
      return '<tr><td>' + esc(ev ? ev.title : 'Unknown event') + '</td>' +
        '<td>' + (ev ? fmtDate(ev.date) : '') + '</td>' +
        '<td>' + esc(r.college) + '</td>' +
        '<td><span class="badge">' + esc(r.status) + '</span></td>' +
        '<td><button class="btn btn-small btn-danger" data-cancel="' + r.id + '">Cancel</button></td></tr>';
    }).join('') + '</tbody></table></div>';
}

function renderTeams(user, teams) {
  if (!teams.length) {
    $('#teamList').innerHTML = '<p class="muted">You are not part of any team yet. Create one below or join with a team code.</p>';
    return;
  }
  $('#teamList').innerHTML = teams.map(t => {
    const ev = API.getEvent(t.eventId);
    const isOwner = t.ownerId === user.id;
    const members = t.members.map(id => ({ id: id, user: Auth.getUser(id) })).filter(m => m.user.name);
    const rows = members.map(m =>
      '<li><span>' + esc(m.user.name) + (m.id === t.ownerId ? '<span class="chip chip-sm">Owner</span>' : '') + '</span>' +
      (isOwner && m.id !== t.ownerId
        ? '<button class="btn btn-small btn-danger" data-remove="' + t.id + ':' + m.id + '">Remove</button>'
        : '') +
      '</li>').join('');

    let actions;
    if (isOwner) {
      actions =
        '<form class="inline-form" data-add-member="' + t.id + '">' +
        '<input type="email" placeholder="Add member by email" required>' +
        '<button class="btn btn-small btn-outline" type="submit">Add</button></form>' +
        '<div class="team-actions"><button class="btn btn-small btn-danger" data-delete-team="' + t.id + '">Delete Team</button></div>';
    } else {
      actions = '<div class="team-actions"><button class="btn btn-small btn-outline" data-leave-team="' + t.id + '">Leave Team</button></div>';
    }

    return '<div class="card team-card">' +
      '<div class="team-head"><div><h3>' + esc(t.name) + '</h3>' +
      '<p class="muted">' + esc(ev ? ev.title : 'Event') + ' • Join code: <strong>' + esc(t.code) + '</strong></p></div>' +
      '<span class="chip">' + members.length + '/' + TEAM_CAPACITY + ' members</span></div>' +
      '<ul class="member-list">' + rows + '</ul>' + actions + '</div>';
  }).join('');
}

/* ---------------- Participant records view ---------------- */
function renderParticipants() {
  const user = Auth.current();
  if (!user) return;
  $('#participantList').innerHTML = API.listEvents().map(ev => {
    const parts = API.getEventParticipants(ev.id);
    return '<div class="card section">' +
      '<div class="team-head"><div><h3>' + esc(ev.title) + '</h3>' +
      '<p class="muted">' + fmtDate(ev.date) + ' • ' + esc(ev.location) + '</p></div>' +
      '<span class="chip">' + parts.length + ' participant' + (parts.length === 1 ? '' : 's') + '</span></div>' +
      (parts.length
        ? '<div class="table-wrap mt-10"><table class="table"><thead><tr>' +
          '<th>Name</th><th>Email</th><th>College</th><th>Phone</th><th>Status</th></tr></thead><tbody>' +
          parts.map(p =>
            '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.email) + '</td><td>' + esc(p.college) + '</td>' +
            '<td>' + esc(p.phone) + '</td><td><span class="badge">' + esc(p.status) + '</span></td></tr>'
          ).join('') + '</tbody></table></div>'
        : '<p class="muted mt-10">No participants registered yet.</p>') +
      '</div>';
  }).join('');
}

/* ---------------- Wire up: clicks (event delegation) ---------------- */
document.addEventListener('click', (e) => {
  const t = e.target;

  const regBtn = t.closest('[data-register]');
  if (regBtn) { openRegisterModal(regBtn.dataset.register); return; }

  const cancelBtn = t.closest('[data-cancel]');
  if (cancelBtn) {
    const user = Auth.current();
    if (!user) return;
    const res = API.cancelRegistration(user.id, cancelBtn.dataset.cancel);
    toast(res.ok ? 'Registration cancelled' : res.error, res.ok ? 'ok' : 'err');
    renderDashboard();
    return;
  }

  const rmBtn = t.closest('[data-remove]');
  if (rmBtn) {
    const parts = rmBtn.dataset.remove.split(':');
    const res = API.removeMember(Auth.current().id, parts[0], parts[1]);
    toast(res.ok ? 'Member removed' : res.error, res.ok ? 'ok' : 'err');
    if (res.ok) renderDashboard();
    return;
  }

  const delBtn = t.closest('[data-delete-team]');
  if (delBtn) {
    if (!confirm('Delete this team? This cannot be undone.')) return;
    const res = API.deleteTeam(Auth.current().id, delBtn.dataset.deleteTeam);
    toast(res.ok ? 'Team deleted' : res.error, res.ok ? 'ok' : 'err');
    if (res.ok) renderDashboard();
    return;
  }

  const leaveBtn = t.closest('[data-leave-team]');
  if (leaveBtn) {
    const res = API.leaveTeam(Auth.current().id, leaveBtn.dataset.leaveTeam);
    toast(res.ok ? 'You left the team' : res.error, res.ok ? 'ok' : 'err');
    if (res.ok) renderDashboard();
    return;
  }

  if (t.id === 'regCancelBtn' || t.id === 'regModal') closeRegisterModal();
});

/* ---------------- Wire up: form submissions ---------------- */
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (f.dataset && f.dataset.addMember) {
    e.preventDefault();
    const email = f.querySelector('input').value.trim();
    const res = API.addMember(Auth.current().id, f.dataset.addMember, email);
    toast(res.ok ? 'Member added' : res.error, res.ok ? 'ok' : 'err');
    if (res.ok) renderDashboard();
  }
});

$('#loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const res = Auth.login($('#loginEmail').value, $('#loginPassword').value);
  if (!res.ok) { $('#loginError').textContent = res.error; return; }
  $('#loginError').textContent = '';
  e.target.reset();
  toast('Login successful. Welcome back, ' + res.user.name + '!');
  location.hash = '#dashboard';
  navigate();
});

$('#registerForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if ($('#regUserPass').value !== $('#regUserPass2').value) {
    $('#registerError').textContent = 'Passwords do not match.';
    return;
  }
  const res = Auth.register($('#regUser').value, $('#regUserEmail').value, $('#regUserPass').value);
  if (!res.ok) { $('#registerError').textContent = res.error; return; }
  $('#registerError').textContent = '';
  const email = $('#regUserEmail').value;
  const pass = $('#regUserPass').value;
  Auth.login(email, pass);
  e.target.reset();
  toast('Account created. Welcome to EventX!');
  location.hash = '#dashboard';
  navigate();
});

$('#regForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = Auth.current();
  if (!user || !registerEventId) { closeRegisterModal(); return; }
  const res = API.registerEvent(user.id, registerEventId, {
    college: $('#regCollege').value,
    phone: $('#regPhone').value
  });
  if (!res.ok) { $('#regModalError').textContent = res.error; return; }
  closeRegisterModal();
  toast('Registered for ' + res.event.title + ' 🎉');
  renderEvents();
});

$('#createTeamForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = Auth.current();
  if (!user) return;
  const res = API.createTeam(user.id, $('#teamName').value, $('#teamEvent').value);
  if (!res.ok) { toast(res.error, 'err'); return; }
  e.target.reset();
  toast('Team "' + res.team.name + '" created. Share code: ' + res.team.code);
  renderDashboard();
});

$('#joinTeamForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const user = Auth.current();
  if (!user) return;
  const res = API.joinTeam(user.id, $('#joinCode').value);
  if (!res.ok) { toast(res.error, 'err'); return; }
  e.target.reset();
  toast('You joined "' + res.team.name + '"');
  renderDashboard();
});

$('#logoutBtn').addEventListener('click', () => {
  Auth.logout();
  toast('Logged out securely');
  location.hash = '#events';
  navigate();
});

$('#navToggle').addEventListener('click', () => {
  $('#navLinks').classList.toggle('open');
});

/* Guard the Dashboard link even when the hash does not change
   (e.g. clicking it while already on #dashboard after a logout) */
$$('[data-nav]').forEach(a => a.addEventListener('click', (e) => {
  const protectedViews = ['dashboard', 'participants'];
  if (protectedViews.includes(a.dataset.nav) && !Auth.current()) {
    e.preventDefault();
    toast('Please login to access your dashboard', 'err');
    if (location.hash === '#' + a.dataset.nav) navigate();
    else location.hash = '#login';
  }
}));

/* Close modal with Escape key */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeRegisterModal();
});

/* Start the app */
navigate();
