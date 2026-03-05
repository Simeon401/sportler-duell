// ═══════════════════════════════════════════════════════════
// PROFIL-SYSTEM – Firebase Auth + Freunde + Online-Status
// ═══════════════════════════════════════════════════════════

// Firebase Auth initialisieren
const auth = firebase.auth();
let authUser  = null;   // Firebase Auth User
let userProfile = null; // DB-Profil { username, usernameChangedAt, ... }
let presenceRef = null;

// ── AUTH STATE ───────────────────────────────────────────────
auth.onAuthStateChanged(async user => {
  authUser = user;
  if (user) {
    await loadProfile(user.uid);
    setupPresence(user.uid);
    renderProfileBar();
    // Name im Spiel-Formular vorausfüllen
    const cn = document.getElementById('create-name');
    const jn = document.getElementById('join-name');
    if (cn && !cn.value) cn.value = userProfile?.username || '';
    if (jn && !jn.value) jn.value = userProfile?.username || '';
  } else {
    userProfile = null;
    if (presenceRef) presenceRef.remove();
    renderProfileBar();
  }
});

// ── PROFILE LADEN ────────────────────────────────────────────
async function loadProfile(uid) {
  const snap = await db.ref(`users/${uid}`).once('value');
  userProfile = snap.val() || {};
  // Live-Listener für Freundesanfragen
  db.ref(`users/${uid}/friendRequests/incoming`).on('value', snap => {
    const incoming = snap.val() || {};
    const count = Object.keys(incoming).length;
    const badge = document.getElementById('friend-req-badge');
    if (badge) {
      badge.textContent = count;
      badge.style.display = count > 0 ? 'flex' : 'none';
    }
  });
}

// ── PRESENCE (Online/Offline) ────────────────────────────────
function setupPresence(uid) {
  const connRef = db.ref('.info/connected');
  presenceRef   = db.ref(`users/${uid}/online`);
  connRef.on('value', snap => {
    if (!snap.val()) return;
    presenceRef.set(true);
    presenceRef.onDisconnect().set(false);
  });
}

// ── PROFIL-BAR rendern ───────────────────────────────────────
function renderProfileBar() {
  const bar = document.getElementById('profile-bar');
  if (!bar) return;
  if (!authUser) {
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex:1">
        <div class="logo" style="font-size:1.1rem;margin:0">⚡ Sportler-Duell</div>
      </div>
      <button class="btn btn-sm btn-primary" style="margin:0;width:auto" onclick="openProfileModal('login')">
        🔐 Anmelden
      </button>`;
  } else {
    const u = userProfile || {};
    bar.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex:1">
        <div class="logo" style="font-size:1.1rem;margin:0">⚡ Sportler-Duell</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <button class="profile-btn" onclick="openFriendsModal()" title="Freunde">
          👥
          <span id="friend-req-badge" class="notif-badge" style="display:none">0</span>
        </button>
        <button class="profile-btn" onclick="openProfileModal('profile')" title="Profil">
          <div class="profile-avatar">${u.avatar || (u.username||authUser.email||'?')[0].toUpperCase()}</div>
          <div class="online-dot"></div>
        </button>
      </div>`;
  }
}

// ═══════════════════════════════════════════════════════════
// MODAL ÖFFNEN/SCHLIESSEN
// ═══════════════════════════════════════════════════════════
function openProfileModal(tab = 'login') {
  const modal = document.getElementById('profile-modal');
  modal.style.display = 'flex';
  if (authUser) showProfileTab('info');
  else showProfileTab(tab === 'profile' ? 'login' : tab);
}

function closeProfileModal() {
  document.getElementById('profile-modal').style.display = 'none';
  clearAuthError();
}

function showProfileTab(tab) {
  document.querySelectorAll('.ptab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.ptab-content').forEach(c => c.style.display = 'none');

  // Toggle which tab-group is visible
  const authGroup    = document.getElementById('ptabs-auth');
  const profileGroup = document.getElementById('ptabs-profile');
  if (authUser) {
    if (authGroup)    authGroup.style.display    = 'none';
    if (profileGroup) profileGroup.style.display = 'flex';
  } else {
    if (authGroup)    authGroup.style.display    = 'flex';
    if (profileGroup) profileGroup.style.display = 'none';
  }
  // Reset password reset form state when switching tabs
  const resetForm = document.getElementById('reset-form');
  const resetSent = document.getElementById('reset-sent');
  if (tab !== 'reset' && resetForm && resetSent) {
    resetForm.style.display = 'block';
    resetSent.style.display = 'none';
  }

  const activeTab     = document.getElementById(`ptab-${tab}`);
  const activeContent = document.getElementById(`pcontent-${tab}`);
  if (activeTab) activeTab.classList.add('active');
  if (activeContent) activeContent.style.display = 'block';
  if (tab === 'info' && authUser) {
    populateProfileInfo();
    const big = document.getElementById('prof-avatar-big');
    if (big) big.textContent = (userProfile?.username || authUser.email || '?')[0].toUpperCase();
  }
}

function openFriendsModal() {
  document.getElementById('friends-modal').style.display = 'flex';
  loadFriendsView();
}

function closeFriendsModal() {
  document.getElementById('friends-modal').style.display = 'none';
}

// ═══════════════════════════════════════════════════════════
// REGISTRIERUNG
// ═══════════════════════════════════════════════════════════
async function registerUser() {
  const email    = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const username = document.getElementById('reg-username').value.trim();

  if (!email || !password || !username) { showAuthError('Alle Felder ausfüllen!'); return; }
  if (username.length < 3 || username.length > 20) { showAuthError('Benutzername: 3–20 Zeichen'); return; }
  if (!/^[a-zA-Z0-9_]+$/.test(username)) { showAuthError('Nur Buchstaben, Zahlen und _ erlaubt'); return; }
  if (password.length < 6) { showAuthError('Passwort: mind. 6 Zeichen'); return; }

  const btn = document.getElementById('reg-btn');
  btn.disabled = true; btn.textContent = '…';

  try {
    // Prüfen ob Username vergeben
    // 99 Nutzerlimit prüfen
    const userCountSnap = await db.ref('userCount').once('value');
    const userCount = userCountSnap.val() || 0;
    if (userCount >= 99) {
      showAuthError('❌ Maximale Nutzerzahl (99) erreicht. Das Spiel ist derzeit voll.');
      btn.disabled=false; btn.textContent='Registrieren'; return;
    }

    const usnap = await db.ref(`usernames/${username.toLowerCase()}`).once('value');
    if (usnap.exists()) { showAuthError('Benutzername bereits vergeben!'); btn.disabled=false; btn.textContent='Registrieren'; return; }

    const cred = await auth.createUserWithEmailAndPassword(email, password);
    const uid  = cred.user.uid;

    // Profil + Username-Index speichern
    await db.ref(`users/${uid}`).set({
      username,
      email,
      usernameChangedAt: 0,
      createdAt: Date.now(),
      online: true,
      playingGame: null,
      avatar: null
    });
    await db.ref(`usernames/${username.toLowerCase()}`).set(uid);
    // Increment user counter
    await db.ref('userCount').transaction(n => (n || 0) + 1);

    closeProfileModal();
    toast(`✅ Willkommen, ${username}!`);
  } catch(e) {
    showAuthError(firebaseErrorMsg(e.code));
  } finally {
    btn.disabled = false; btn.textContent = 'Registrieren';
  }
}

// ═══════════════════════════════════════════════════════════
// LOGIN
// ═══════════════════════════════════════════════════════════
async function loginUser() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) { showAuthError('Bitte alle Felder ausfüllen!'); return; }

  const btn = document.getElementById('login-btn');
  btn.disabled = true; btn.textContent = '…';

  try {
    await auth.signInWithEmailAndPassword(email, password);
    closeProfileModal();
    toast('✅ Angemeldet!');
  } catch(e) {
    showAuthError(firebaseErrorMsg(e.code));
  } finally {
    btn.disabled = false; btn.textContent = 'Anmelden';
  }
}

// ═══════════════════════════════════════════════════════════
// PASSWORT ZURÜCKSETZEN
// ═══════════════════════════════════════════════════════════
async function sendPasswordReset() {
  const email = document.getElementById('reset-email').value.trim()
    || document.getElementById('login-email').value.trim();
  if (!email) { showAuthError('Bitte E-Mail eingeben!'); return; }
  const btn = document.getElementById('reset-btn');
  btn.disabled = true; btn.textContent = '…';
  try {
    await auth.sendPasswordResetEmail(email, {
      url: window.location.href,
      handleCodeInApp: false
    });
    document.getElementById('reset-sent').style.display = 'block';
    document.getElementById('reset-form').style.display = 'none';
  } catch(e) {
    showAuthError(firebaseErrorMsg(e.code));
  } finally {
    btn.disabled = false; btn.textContent = 'Email senden';
  }
}

// ═══════════════════════════════════════════════════════════
// LOGOUT
// ═══════════════════════════════════════════════════════════
async function logoutUser() {
  if (authUser) await db.ref(`users/${authUser.uid}/online`).set(false);
  await auth.signOut();
  closeProfileModal();
  toast('👋 Abgemeldet');
}

// ═══════════════════════════════════════════════════════════
// PROFIL-INFO & USERNAME ÄNDERN
// ═══════════════════════════════════════════════════════════
function populateProfileInfo() {
  if (!authUser || !userProfile) return;
  document.getElementById('prof-name-display').textContent  = userProfile.username || '–';
  document.getElementById('prof-email-display').textContent = authUser.email || '–';
  document.getElementById('prof-username-input').value      = userProfile.username || '';

  // Avatar anzeigen
  const avatar = userProfile.avatar || (userProfile.username || authUser.email || '?')[0].toUpperCase();
  const bigEl  = document.getElementById('prof-avatar-big');
  if (bigEl) bigEl.textContent = avatar;

  // Avatar-Picker rendern
  renderAvatarPicker();

  // Username-Sperre prüfen (1h)
  const lastChange = userProfile.usernameChangedAt || 0;
  const remaining  = lastChange + 3600000 - Date.now();
  const canChange  = remaining <= 0;
  const changeBtn  = document.getElementById('change-username-btn');
  if (changeBtn) {
    changeBtn.disabled = !canChange;
    changeBtn.title = canChange ? '' : `Noch ${Math.ceil(remaining/60000)} Min. warten`;
  }
}

const AVATAR_LIST = ["⚽","🏀","🎾","🏊","🏃","🚴","🥊","⛷️","🤸","🏌️","🏎️","🎯","🤼","🏋️","🧗","🤺","🏇","🚣","🏄","🤾","🦁","🐯","🦅","🐺","🔥","⚡","🌟","💎","🎮","🏆"];

async function saveAvatar(emoji) {
  if (!authUser) return;
  await db.ref(`users/${authUser.uid}/avatar`).set(emoji);
  userProfile.avatar = emoji;
  // Update all avatar displays
  document.querySelectorAll('.profile-avatar, .profile-avatar-lg').forEach(el => {
    el.textContent = emoji;
  });
  document.querySelectorAll('.avatar-opt').forEach(el => {
    el.classList.toggle('selected', el.dataset.emoji === emoji);
  });
  renderProfileBar();
}

function renderAvatarPicker() {
  const el = document.getElementById('avatar-picker');
  if (!el) return;
  const cur = userProfile?.avatar || '';
  el.innerHTML = AVATAR_LIST.map(e => `
    <button class="avatar-opt ${e === cur ? 'selected' : ''}" data-emoji="${e}"
      onclick="saveAvatar('${e}')" title="${e}">${e}</button>
  `).join('');
}

async function changeUsername() {
  if (!authUser) return;
  const newName = document.getElementById('prof-username-input').value.trim();
  if (!newName) { toast('❌ Benutzername darf nicht leer sein'); return; }
  if (newName.length < 3 || newName.length > 20) { toast('❌ 3–20 Zeichen'); return; }
  if (!/^[a-zA-Z0-9_]+$/.test(newName)) { toast('❌ Nur Buchstaben, Zahlen und _'); return; }

  // Cooldown prüfen
  const lastChange = userProfile?.usernameChangedAt || 0;
  if (Date.now() - lastChange < 60 * 60 * 1000) {
    const mins = Math.ceil((lastChange + 3600000 - Date.now()) / 60000);
    toast(`❌ Noch ${mins} Min. warten`); return;
  }

  const btn = document.getElementById('change-username-btn');
  btn.disabled = true;

  try {
    // Prüfen ob neuer Name frei
    const usnap = await db.ref(`usernames/${newName.toLowerCase()}`).once('value');
    if (usnap.exists() && usnap.val() !== authUser.uid) {
      toast('❌ Benutzername vergeben'); btn.disabled=false; return;
    }
    // Alten Namen freigeben
    const oldName = userProfile.username;
    if (oldName) await db.ref(`usernames/${oldName.toLowerCase()}`).remove();
    // Neuen Namen setzen
    await db.ref(`usernames/${newName.toLowerCase()}`).set(authUser.uid);
    await db.ref(`users/${authUser.uid}`).update({ username: newName, usernameChangedAt: Date.now() });
    userProfile.username = newName;
    userProfile.usernameChangedAt = Date.now();
    populateProfileInfo();
    toast(`✅ Benutzername geändert zu "${newName}"`);
  } catch(e) { toast('❌ Fehler beim Ändern'); }
  finally { btn.disabled = false; }
}

// ═══════════════════════════════════════════════════════════
// FREUNDE
// ═══════════════════════════════════════════════════════════
async function loadFriendsView() {
  if (!authUser) { document.getElementById('friends-body').innerHTML = '<div style="color:var(--muted);text-align:center;padding:20px">Bitte zuerst anmelden.</div>'; return; }
  const snap = await db.ref(`users/${authUser.uid}`).once('value');
  const data  = snap.val() || {};
  const friends   = data.friends || {};
  const incoming  = data.friendRequests?.incoming || {};
  const outgoing  = data.friendRequests?.outgoing || {};

  let html = '';

  // Eingehende Anfragen
  const inKeys = Object.keys(incoming);
  if (inKeys.length) {
    html += `<div class="friends-section-title">📬 Anfragen (${inKeys.length})</div>`;
    for (const uid of inKeys) {
      const usnap = await db.ref(`users/${uid}`).once('value');
      const u = usnap.val() || {};
      html += `
        <div class="friend-row">
          <div class="friend-avatar">${(u.username||'?')[0].toUpperCase()}</div>
          <div style="flex:1">
            <div style="font-weight:700">${u.username || uid}</div>
            <div style="font-size:.72rem;color:var(--muted)">möchte dein Freund sein</div>
          </div>
          <button class="btn btn-sm btn-green" style="margin:0;width:auto" onclick="acceptFriend('${uid}')">✓</button>
          <button class="btn btn-sm btn-outline" style="margin:0;width:auto" onclick="declineFriend('${uid}')">✕</button>
        </div>`;
    }
  }

  // Freunde
  const friendKeys = Object.keys(friends);
  if (friendKeys.length) {
    html += `<div class="friends-section-title" style="margin-top:14px">👥 Freunde (${friendKeys.length})</div>`;
    for (const uid of friendKeys) {
      const usnap = await db.ref(`users/${uid}`).once('value');
      const u = usnap.val() || {};
      const online  = u.online  === true;
      const playing = u.playingGame;

      // Check if game is still joinable (lobby, roster_building, or selecting phase)
      let canJoin = false;
      if (playing) {
        const gsnap = await db.ref(`games/${playing}/status`).once('value');
        const gstatus = gsnap.val();
        canJoin = ['lobby', 'roster_building', 'sport_pick', 'selecting'].includes(gstatus);
      }

      html += `
        <div class="friend-row">
          <div class="friend-avatar" style="${online ? 'border-color:var(--green)' : ''}">
            ${(u.username||'?')[0].toUpperCase()}
            <div class="friend-online-dot ${online ? 'is-online' : ''}"></div>
          </div>
          <div style="flex:1">
            <div style="font-weight:700">${u.username || uid}</div>
            <div style="font-size:.72rem;color:${canJoin ? 'var(--gold)' : playing ? '#888' : (online ? 'var(--green)' : 'var(--muted)')}">
              ${canJoin ? '🎮 Spielt – Beitreten möglich' : playing ? '🔒 Spiel läuft (nicht mehr beitreten)' : (online ? '🟢 Online' : '⚫ Offline')}
            </div>
          </div>
          <div style="display:flex;gap:5px;flex-shrink:0">
            ${canJoin ? `<button class="btn btn-sm btn-green" style="margin:0;width:auto" onclick="joinFriendGame('${playing}')">🎮 Joinen</button>` : ''}
            <button class="btn btn-sm btn-outline" style="margin:0;width:auto;font-size:.7rem" onclick="removeFriend('${uid}')">✕</button>
          </div>
        </div>`;
    }
  }

  // Ausgehende Anfragen
  const outKeys = Object.keys(outgoing);
  if (outKeys.length) {
    html += `<div class="friends-section-title" style="margin-top:14px">📤 Gesendete Anfragen</div>`;
    for (const uid of outKeys) {
      const usnap = await db.ref(`users/${uid}`).once('value');
      const u = usnap.val() || {};
      html += `
        <div class="friend-row">
          <div class="friend-avatar">${(u.username||'?')[0].toUpperCase()}</div>
          <div style="flex:1">
            <div style="font-weight:700">${u.username || uid}</div>
            <div style="font-size:.72rem;color:var(--muted)">Anfrage ausstehend</div>
          </div>
          <button class="btn btn-sm btn-outline" style="margin:0;width:auto;font-size:.7rem" onclick="cancelFriendReq('${uid}')">✕</button>
        </div>`;
    }
  }

  if (!html) html = `<div style="color:var(--muted);text-align:center;padding:20px;font-size:.88rem">Noch keine Freunde.<br>Suche Spieler über ihr Benutzername!</div>`;
  document.getElementById('friends-body').innerHTML = html;
}

async function searchFriend() {
  if (!authUser) { toast('Bitte zuerst anmelden'); return; }
  const q = document.getElementById('friend-search-input').value.trim();
  if (!q) return;
  const el = document.getElementById('friend-search-result');
  el.innerHTML = '<div style="color:var(--muted);font-size:.8rem">Suche...</div>';

  try {
    const snap = await db.ref(`usernames/${q.toLowerCase()}`).once('value');
    if (!snap.exists()) { el.innerHTML = '<div style="color:var(--muted);font-size:.8rem">Kein Spieler mit diesem Benutzernamen gefunden.</div>'; return; }
    const uid = snap.val();
    if (uid === authUser.uid) { el.innerHTML = '<div style="color:var(--muted);font-size:.8rem">Das bist du selbst 😄</div>'; return; }

    const usnap = await db.ref(`users/${uid}`).once('value');
    const u = usnap.val() || {};
    const myData   = (await db.ref(`users/${authUser.uid}`).once('value')).val() || {};
    const isFriend = myData.friends?.[uid];
    const sentReq  = myData.friendRequests?.outgoing?.[uid];
    const online   = u.online === true;
    const playing  = u.playingGame;

    el.innerHTML = `
      <div class="friend-row" style="margin-top:8px">
        <div class="friend-avatar" style="${online ? 'border-color:var(--green)' : ''}">
          ${(u.username||'?')[0].toUpperCase()}
          <div class="friend-online-dot ${online ? 'is-online' : ''}"></div>
        </div>
        <div style="flex:1">
          <div style="font-weight:700">${u.username}</div>
          <div style="font-size:.72rem;color:${playing?'var(--gold)':'var(--muted)'}">
            ${playing ? '🎮 Spielt gerade' : (online ? '🟢 Online' : '⚫ Offline')}
          </div>
        </div>
        ${isFriend
          ? '<span style="font-size:.78rem;color:var(--green)">✅ Freund</span>'
          : sentReq
            ? '<span style="font-size:.78rem;color:var(--muted)">📤 Angefragt</span>'
            : `<button class="btn btn-sm btn-primary" style="margin:0;width:auto" onclick="sendFriendReq('${uid}')">+ Anfragen</button>`
        }
      </div>`;
  } catch(e) { el.innerHTML = '<div style="color:var(--accent);font-size:.8rem">Fehler bei der Suche.</div>'; }
}

async function sendFriendReq(targetUid) {
  if (!authUser) return;
  // Write to both nodes – rules allow writing to other users' friendRequests/incoming
  const updates = {};
  updates[`users/${authUser.uid}/friendRequests/outgoing/${targetUid}`] = true;
  updates[`users/${targetUid}/friendRequests/incoming/${authUser.uid}`] = true;
  try {
    await db.ref().update(updates);
    toast('✅ Freundschaftsanfrage gesendet!');
  } catch(e) {
    console.error('sendFriendReq:', e);
    toast('❌ Fehler – Firebase-Regeln prüfen (siehe Konsole)');
  }
  loadFriendsView();
  document.getElementById('friend-search-result').innerHTML = '';
  document.getElementById('friend-search-input').value = '';
}

async function acceptFriend(fromUid) {
  if (!authUser) return;
  const uid = authUser.uid;
  // Atomic multi-path update – all or nothing
  const updates = {};
  updates[`users/${uid}/friends/${fromUid}`]                          = true;
  updates[`users/${fromUid}/friends/${uid}`]                         = true;
  updates[`users/${uid}/friendRequests/incoming/${fromUid}`]         = null; // delete
  updates[`users/${fromUid}/friendRequests/outgoing/${uid}`]         = null; // delete
  try {
    await db.ref().update(updates);
    toast('✅ Freund hinzugefügt!');
  } catch(e) {
    console.error('acceptFriend:', e);
    toast('❌ Fehler – Firebase-Regeln prüfen');
  }
  loadFriendsView();
}

async function declineFriend(fromUid) {
  if (!authUser) return;
  const uid = authUser.uid;
  const updates = {};
  updates[`users/${uid}/friendRequests/incoming/${fromUid}`]    = null;
  updates[`users/${fromUid}/friendRequests/outgoing/${uid}`]    = null;
  await db.ref().update(updates).catch(e => console.error('declineFriend:', e));
  loadFriendsView();
}

async function cancelFriendReq(targetUid) {
  if (!authUser) return;
  const uid = authUser.uid;
  const updates = {};
  updates[`users/${uid}/friendRequests/outgoing/${targetUid}`]    = null;
  updates[`users/${targetUid}/friendRequests/incoming/${uid}`]    = null;
  await db.ref().update(updates).catch(e => console.error('cancelFriendReq:', e));
  loadFriendsView();
}

async function removeFriend(friendUid) {
  if (!authUser) return;
  const uid = authUser.uid;
  const updates = {};
  updates[`users/${uid}/friends/${friendUid}`]    = null;
  updates[`users/${friendUid}/friends/${uid}`]    = null;
  await db.ref().update(updates).catch(e => console.error('removeFriend:', e));
  toast('Freund entfernt');
  loadFriendsView();
}

// ═══════════════════════════════════════════════════════════
// SPIEL-STATUS (Online "Spielt gerade")
// ═══════════════════════════════════════════════════════════
async function setPlayingStatus(gameCode) {
  if (!authUser) return;
  await db.ref(`users/${authUser.uid}/playingGame`).set(gameCode || null);
}

// ═══════════════════════════════════════════════════════════
// HILFSFUNKTIONEN
// ═══════════════════════════════════════════════════════════
function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}
function clearAuthError() {
  const el = document.getElementById('auth-error');
  if (el) { el.textContent = ''; el.style.display = 'none'; }
}

function firebaseErrorMsg(code) {
  const msgs = {
    'auth/email-already-in-use':  'E-Mail bereits registriert.',
    'auth/invalid-email':         'Ungültige E-Mail-Adresse.',
    'auth/weak-password':         'Passwort zu schwach (min. 6 Zeichen).',
    'auth/user-not-found':        'Kein Konto mit dieser E-Mail.',
    'auth/wrong-password':        'Falsches Passwort.',
    'auth/too-many-requests':     'Zu viele Versuche. Kurz warten.',
    'auth/invalid-credential':    'E-Mail oder Passwort falsch.',
  };
  return msgs[code] || `Fehler: ${code}`;
}

// ── Join a friend's game directly ────────────────────────────
async function joinFriendGame(gameCode) {
  if (!gameCode) return;

  // Double-check game is still in a joinable phase
  const snap = await db.ref(`games/${gameCode}`).once('value');
  if (!snap.exists()) { toast('❌ Spiel nicht mehr vorhanden'); return; }
  const g = snap.val();
  const joinable = ['lobby', 'roster_building', 'sport_pick', 'selecting'];
  if (!joinable.includes(g.status)) {
    toast('❌ Spiel läuft bereits – Beitreten nicht mehr möglich'); return;
  }
  const pc = Object.keys(g.players || {}).length;
  if (pc >= 5) { toast('❌ Spiel ist voll!'); return; }

  // Pre-fill join form and switch to home screen
  closeFriendsModal();
  closeProfileModal();

  // Set join code + name in join form
  const joinCodeEl = document.getElementById('join-code');
  const joinNameEl = document.getElementById('join-name');
  if (joinCodeEl) joinCodeEl.value = gameCode;
  if (joinNameEl && !joinNameEl.value && typeof userProfile !== 'undefined' && userProfile?.username) {
    joinNameEl.value = userProfile.username;
  }

  // Show home screen and trigger join
  if (typeof show === 'function') {
    show('home');
    // Small delay so the screen renders first
    setTimeout(() => {
      if (typeof joinGame === 'function') joinGame();
    }, 100);
  }
}

// Close modals on backdrop click
document.addEventListener('click', e => {
  if (e.target.id === 'profile-modal')  closeProfileModal();
  if (e.target.id === 'friends-modal')  closeFriendsModal();
});
