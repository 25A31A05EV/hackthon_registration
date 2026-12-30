/* ============================================================
   EventX – Secure Authentication (Phase 4)
   Register, login, session handling and logout.
   Passwords are never stored in plain text (hashed + salted).
   ============================================================ */

const Auth = {
  SESSION_KEY: 'eventx_session',

  /* Simple deterministic hash with a fixed salt (demo-grade, keeps
     plain passwords out of storage). */
  hash(password) {
    const salted = 'eventx$' + password;
    let h = 5381;
    for (let i = 0; i < salted.length; i++) {
      h = ((h << 5) + h) + salted.charCodeAt(i);
      h |= 0;
    }
    return 'h' + Math.abs(h).toString(36) + '.' + salted.length;
  },

  current() {
    const id = localStorage.getItem(this.SESSION_KEY);
    if (!id) return null;
    return DB.read('users').find(u => u.id === id) || null;
  },

  /* Safe public shape of a user (no password) */
  getUser(id) {
    const u = DB.read('users').find(u => u.id === id);
    return u ? { id: u.id, name: u.name, email: u.email } : {};
  },

  findByEmail(email) {
    return DB.read('users').find(u => u.email.toLowerCase() === (email || '').trim().toLowerCase()) || null;
  },

  register(name, email, password) {
    name = (name || '').trim();
    email = (email || '').trim().toLowerCase();
    if (name.length < 2) return { ok: false, error: 'Please enter your full name.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
    if (!password || password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
    if (this.findByEmail(email)) return { ok: false, error: 'An account with this email already exists. Please login.' };

    const users = DB.read('users');
    const user = {
      id: uid('u'), name, email,
      password: this.hash(password),
      createdAt: new Date().toISOString()
    };
    users.push(user);
    DB.write('users', users);
    return { ok: true };
  },

  login(email, password) {
    const user = this.findByEmail(email);
    if (!user || user.password !== this.hash(password)) {
      return { ok: false, error: 'Invalid email or password.' };
    }
    localStorage.setItem(this.SESSION_KEY, user.id);
    return { ok: true, user };
  },

  /* Secure logout – clears the session completely */
  logout() {
    localStorage.removeItem(this.SESSION_KEY);
  }
};
