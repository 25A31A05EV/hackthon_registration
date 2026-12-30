/* ============================================================
   EventX – "Database" layer (Phase 3)
   localStorage tables: users, events, registrations, teams
   Also exposes API functions (Phase 2): event listing,
   event registration, team creation, duplicate prevention.
   ============================================================ */

const DB = {
  PREFIX: 'eventx_',

  read(table) {
    try { return JSON.parse(localStorage.getItem(this.PREFIX + table)) || []; }
    catch { return []; }
  },

  write(table, rows) {
    localStorage.setItem(this.PREFIX + table, JSON.stringify(rows));
  },

  /* Seed demo events once */
  seed() {
    if (localStorage.getItem(this.PREFIX + 'events')) return;
    this.write('events', [
      { id: 'e1', title: 'NxtGenSec Hackfest 2027', date: '2027-01-15', location: 'Chennai, India', prize: '₹1,00,000', description: 'A 36-hour hackathon focused on cybersecurity and AI. Teams of up to 4.' },
      { id: 'e2', title: 'CodeStorm – AI Edition', date: '2027-02-03', location: 'Bengaluru, India', prize: '₹75,000', description: 'Build AI-powered products that solve real-world problems.' },
      { id: 'e3', title: 'GreenTech Challenge', date: '2027-02-21', location: 'Hyderabad, India', prize: '₹50,000', description: 'Hack for sustainability: climate, energy and smart cities.' },
      { id: 'e4', title: 'FinTech Sprint', date: '2027-03-08', location: 'Remote (Online)', prize: '₹60,000', description: 'Reinvent payments, banking and personal finance in 24 hours.' },
      { id: 'e5', title: 'HealthHack 2027', date: '2027-03-27', location: 'Delhi NCR, India', prize: '₹80,000', description: 'Digital health innovation for doctors, patients and hospitals.' },
      { id: 'e6', title: 'OpenDev Beginner Bash', date: '2027-04-10', location: 'Coimbatore, India', prize: '₹25,000', description: 'A beginner-friendly hackathon. Perfect for first-time hackers.' }
    ]);
  }
};

DB.seed();

const TEAM_CAPACITY = 4;

function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function makeTeamCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

/* ============================================================
   API layer – all functions return { ok: true, ... } or { ok: false, error }
   ============================================================ */

const API = {
  /* ---- Events (listing API) ---- */
  listEvents() {
    return DB.read('events').slice().sort((a, b) => a.date.localeCompare(b.date));
  },
  getEvent(id) {
    return DB.read('events').find(e => e.id === id) || null;
  },

  /* ---- Registrations (registration API) ---- */
  registerEvent(userId, eventId, details) {
    const regs = DB.read('registrations');
    /* Duplicate-registration prevention */
    if (regs.some(r => r.userId === userId && r.eventId === eventId)) {
      return { ok: false, error: 'You are already registered for this event.' };
    }
    const ev = this.getEvent(eventId);
    if (!ev) return { ok: false, error: 'Event not found.' };
    if (!details.college || !details.college.trim()) return { ok: false, error: 'College is required.' };
    if (!details.phone || !details.phone.trim()) return { ok: false, error: 'Phone is required.' };

    const reg = {
      id: uid('r'), userId, eventId,
      college: details.college.trim(),
      phone: details.phone.trim(),
      status: 'Confirmed',
      createdAt: new Date().toISOString()
    };
    regs.push(reg);
    DB.write('registrations', regs);
    return { ok: true, registration: reg, event: ev };
  },

  getRegistrations(userId) {
    return DB.read('registrations').filter(r => r.userId === userId);
  },

  /* Retrieve participant records for an event (Phase 3) */
  getEventParticipants(eventId) {
    const users = DB.read('users');
    return DB.read('registrations')
      .filter(r => r.eventId === eventId)
      .map(r => {
        const u = users.find(u => u.id === r.userId) || {};
        return {
          regId: r.id,
          name: u.name || 'Unknown user',
          email: u.email || '-',
          college: r.college,
          phone: r.phone,
          status: r.status,
          registeredAt: r.createdAt
        };
      });
  },

  cancelRegistration(userId, regId) {
    const regs = DB.read('registrations');
    const reg = regs.find(r => r.id === regId);
    if (!reg || reg.userId !== userId) return { ok: false, error: 'Registration not found or not allowed.' };
    DB.write('registrations', regs.filter(r => r.id !== regId));
    return { ok: true };
  },

  /* ---- Teams (team creation API) ---- */
  createTeam(userId, name, eventId) {
    name = (name || '').trim();
    if (!name) return { ok: false, error: 'Team name is required.' };
    if (!this.getEvent(eventId)) return { ok: false, error: 'Select a valid event.' };
    const teams = DB.read('teams');
    if (teams.some(t => t.ownerId === userId && t.eventId === eventId)) {
      return { ok: false, error: 'You already have a team for this event.' };
    }
    const team = {
      id: uid('t'), code: makeTeamCode(), name, eventId,
      ownerId: userId, members: [userId],
      createdAt: new Date().toISOString()
    };
    teams.push(team);
    DB.write('teams', teams);
    return { ok: true, team };
  },

  joinTeam(userId, code) {
    const teams = DB.read('teams');
    const team = teams.find(t => t.code.toLowerCase() === (code || '').trim().toLowerCase());
    if (!team) return { ok: false, error: 'No team found with that code.' };
    if (team.members.includes(userId)) return { ok: false, error: 'You are already in this team.' };
    if (team.members.length >= TEAM_CAPACITY) return { ok: false, error: 'This team is full (' + TEAM_CAPACITY + '/' + TEAM_CAPACITY + ').' };
    team.members.push(userId);
    DB.write('teams', teams);
    return { ok: true, team };
  },

  getMyTeams(userId) {
    return DB.read('teams').filter(t => t.members.includes(userId));
  },

  /* Team modifications restricted to the team owner (authorization) */
  addMember(userId, teamId, email) {
    const teams = DB.read('teams');
    const team = teams.find(t => t.id === teamId);
    if (!team) return { ok: false, error: 'Team not found.' };
    if (team.ownerId !== userId) return { ok: false, error: 'Only the team owner can add members.' };
    if (team.members.length >= TEAM_CAPACITY) return { ok: false, error: 'Team is full (' + TEAM_CAPACITY + '/' + TEAM_CAPACITY + ').' };
    const u = Auth.findByEmail(email);
    if (!u) return { ok: false, error: 'No EventX user found with that email. Ask them to sign up first.' };
    if (team.members.includes(u.id)) return { ok: false, error: 'That user is already in the team.' };
    team.members.push(u.id);
    DB.write('teams', teams);
    return { ok: true };
  },

  removeMember(userId, teamId, memberId) {
    const teams = DB.read('teams');
    const team = teams.find(t => t.id === teamId);
    if (!team) return { ok: false, error: 'Team not found.' };
    if (team.ownerId !== userId) return { ok: false, error: 'Only the team owner can remove members.' };
    if (memberId === team.ownerId) return { ok: false, error: 'The owner cannot be removed.' };
    if (!team.members.includes(memberId)) return { ok: false, error: 'That user is not in the team.' };
    team.members = team.members.filter(m => m !== memberId);
    DB.write('teams', teams);
    return { ok: true };
  },

  deleteTeam(userId, teamId) {
    const teams = DB.read('teams');
    const team = teams.find(t => t.id === teamId);
    if (!team) return { ok: false, error: 'Team not found.' };
    if (team.ownerId !== userId) return { ok: false, error: 'Only the team owner can delete the team.' };
    DB.write('teams', teams.filter(t => t.id !== teamId));
    return { ok: true };
  },

  leaveTeam(userId, teamId) {
    const teams = DB.read('teams');
    const team = teams.find(t => t.id === teamId);
    if (!team) return { ok: false, error: 'Team not found.' };
    if (team.ownerId === userId) return { ok: false, error: 'Owners cannot leave their own team. Delete it instead.' };
    if (!team.members.includes(userId)) return { ok: false, error: 'You are not in this team.' };
    team.members = team.members.filter(m => m !== userId);
    DB.write('teams', teams);
    return { ok: true };
  }
};
