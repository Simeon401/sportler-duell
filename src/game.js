// ═══════════════════════════════════════════
// FIREBASE CONFIG
// ═══════════════════════════════════════════
firebase.initializeApp({
  apiKey: "AIzaSyAoQVYGCOixnBjWZ59ax6pkUTZ90-NcyOQ",
  authDomain: "sportler-duell.firebaseapp.com",
  databaseURL: "https://sportler-duell-default-rtdb.firebaseio.com",
  projectId: "sportler-duell",
  storageBucket: "sportler-duell.firebasestorage.app",
  messagingSenderId: "446333907575",
  appId: "1:446333907575:web:991b137a9b4be12e928c72"
});
const db = firebase.database();

// ═══════════════════════════════════════════
// KI – Pollinations.ai (kein Key, kein Login)
// ═══════════════════════════════════════════
async function ai(prompt) {
  const res = await fetch('https://text.pollinations.ai/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: [{ role: 'user', content: prompt }],
      model: 'openai',
      seed: Math.floor(Math.random() * 99999)
    })
  });
  if (!res.ok) throw new Error(`Pollinations ${res.status}`);
  return await res.text();
}

function parseJ(text) {
  // Strip markdown fences
  text = text.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
  // Try direct parse first
  try { return JSON.parse(text); } catch(e) {}
  // Find the LAST complete JSON object (Pollinations sometimes prefixes with text)
  const matches = [...text.matchAll(/\{[\s\S]*?\}/g)];
  // Try from last to first – the last one is usually the complete one
  for (let i = matches.length - 1; i >= 0; i--) {
    try { const r = JSON.parse(matches[i][0]); if (r && typeof r === 'object') return r; } catch(e) {}
  }
  // Fallback: grab everything from first { to last }
  const start = text.indexOf('{');
  const end   = text.lastIndexOf('}');
  if (start !== -1 && end > start) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch(e) {}
  }
  return null;
}

// ═══════════════════════════════════════════
// WIKIPEDIA BILD-API
// ═══════════════════════════════════════════
async function getWikiImage(title, size = 200) {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=pageimages&piprop=thumbnail&pithumbsize=${size}&format=json&origin=*`;
    const data  = await (await fetch(url)).json();
    const pages = data?.query?.pages || {};
    const page  = Object.values(pages)[0];
    return page?.thumbnail?.source || null;
  } catch(e) { return null; }
}

async function getWikiExtract(title) {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=extracts&exintro=true&explaintext=true&exsentences=5&format=json&origin=*`;
    const data  = await (await fetch(url)).json();
    const pages = data?.query?.pages || {};
    return Object.values(pages)[0]?.extract || '';
  } catch(e) { return ''; }
}

// ═══════════════════════════════════════════
// KONSTANTEN
// ═══════════════════════════════════════════
const COLORS = ['#e94560', '#3498db', '#2ecc71', '#f39c12', '#9b59b6'];
const EMOJIS = ['🦁', '🐯', '🦅', '🐺', '🔥', '⚡', '🌟', '💎'];


const SUGGS = [
  { name: 'Lionel Messi',      sport: 'Fußball',        country: '🇦🇷' },
  { name: 'LeBron James',      sport: 'Basketball',     country: '🇺🇸' },
  { name: 'Serena Williams',   sport: 'Tennis',         country: '🇺🇸' },
  { name: 'Michael Phelps',    sport: 'Schwimmen',      country: '🇺🇸' },
  { name: 'Usain Bolt',        sport: 'Leichtathletik', country: '🇯🇲' },
  { name: 'Roger Federer',     sport: 'Tennis',         country: '🇨🇭' },
  { name: 'Simone Biles',      sport: 'Turnen',         country: '🇺🇸' },
  { name: 'Cristiano Ronaldo', sport: 'Fußball',        country: '🇵🇹' },
  { name: 'Eliud Kipchoge',    sport: 'Marathon',       country: '🇰🇪' },
  { name: 'Neymar Jr.',        sport: 'Fußball',        country: '🇧🇷' },
  { name: 'Novak Djokovic',    sport: 'Tennis',         country: '🇷🇸' },
  { name: 'Katie Ledecky',     sport: 'Schwimmen',      country: '🇺🇸' },
  { name: 'Max Verstappen',    sport: 'Formel 1',       country: '🇳🇱' },
  { name: 'Kylian Mbappé',     sport: 'Fußball',        country: '🇫🇷' },
  { name: 'Stephen Curry',     sport: 'Basketball',     country: '🇺🇸' },
  { name: 'Rafael Nadal',      sport: 'Tennis',         country: '🇪🇸' },
];

// ═══════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════
let code = '', pid = '', pname = '', isHost = false;
let gref = null, gdata = null, mlis = null, pwat = null;
let round = 0, selAth = null, myRoster = [];
// Guards – prevent double execution of KI calls
let sportPickRunning = false;
let evalRunning      = false;

// ═══════════════════════════════════════════
// UTILS
// ═══════════════════════════════════════════
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('screen-' + id).classList.add('active');
}
function toast(msg, dur = 3000) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), dur);
}
function genCode() { return Math.random().toString(36).toUpperCase().substr(2, 6); }
function genId()   { return Math.random().toString(36).substr(2, 12); }

function imgEl(src, alt, style='') {
  if (!src) return `<div class="ath-img-placeholder">${alt.slice(0,1).toUpperCase()}</div>`;
  return `<img src="${src}" alt="${alt}" class="ath-img" style="${style}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="ath-img-placeholder" style="display:none">${alt.slice(0,1).toUpperCase()}</div>`;
}

// ═══════════════════════════════════════════
// CREATE GAME
// ═══════════════════════════════════════════
// Warnung wenn Roster-Größe < Runden (Spieler würde Athleten doppelt einsetzen müssen)
function validateRosterRounds() {
  const rounds     = +document.getElementById('create-rounds').value;
  const rosterSize = +document.getElementById('create-roster').value;
  const warn       = document.getElementById('roster-warning');
  if (!warn) return;
  if (rosterSize === 1) {
    // kein Roster: jede Runde freie Wahl, immer ok
    warn.style.display = 'none';
    return;
  }
  if (rounds > rosterSize) {
    const diff = rounds - rosterSize;
    warn.style.display = 'block';
    warn.textContent = `⚠️ Mit ${rosterSize} Sportlern und ${rounds} Runden müsste jeder Spieler ${diff} Athleten mehrfach einsetzen. Entweder Roster vergrößern (mind. ${rounds}) oder Runden reduzieren (max. ${rosterSize}).`;
  } else {
    warn.style.display = 'none';
  }
}

async function createGame() {
  // Use profile username if logged in and field is empty
  const nameEl = document.getElementById('create-name');
  if (!nameEl.value.trim() && typeof userProfile !== 'undefined' && userProfile?.username)
    nameEl.value = userProfile.username;
  const name = nameEl.value.trim();
  if (!name) { toast('❌ Bitte Namen eingeben!'); return; }
  const rounds     = +document.getElementById('create-rounds').value;
  const minP       = +document.getElementById('create-minp').value;
  const rosterSize = +document.getElementById('create-roster').value;

  // Validierung: Roster-Größe muss >= Runden sein (wenn Roster aktiv)
  if (rosterSize > 1 && rounds > rosterSize) {
    toast(`❌ Roster (${rosterSize}) muss mindestens so groß sein wie Runden (${rounds})!`);
    return;
  }
  pid = genId(); pname = name; code = genCode(); isHost = true;
  const me = { id: pid, name, color: COLORS[0], emoji: EMOJIS[0], score: 0, joinedAt: Date.now() };
  gref = db.ref('games/' + code);
  await gref.set({
    code, host: pid,
    settings: { rounds, minP, rosterSize },
    status: 'lobby', currentRound: 0,
    players: { [pid]: me }, rounds: {},
    takenAthletes: [],
    createdAt: Date.now()
  });
  if (typeof setPlayingStatus === 'function') setPlayingStatus(code);
  listen();
  document.getElementById('lobby-code').textContent = code;
  show('lobby');
}

// ═══════════════════════════════════════════
// JOIN GAME
// ═══════════════════════════════════════════
async function joinGame() {
  const joinEl = document.getElementById('join-name');
  if (!joinEl.value.trim() && typeof userProfile !== 'undefined' && userProfile?.username)
    joinEl.value = userProfile.username;
  const name = joinEl.value.trim();
  const c    = document.getElementById('join-code').value.trim().toUpperCase();
  if (!name)          { toast('❌ Bitte Namen eingeben!'); return; }
  if (c.length !== 6) { toast('❌ 6-stelligen Code eingeben!'); return; }
  const snap = await db.ref('games/' + c).once('value');
  if (!snap.exists())        { toast('❌ Spiel nicht gefunden!'); return; }
  const g = snap.val();
  if (g.status !== 'lobby') { toast('❌ Spiel läuft bereits!'); return; }
  const pc = Object.keys(g.players || {}).length;
  if (pc >= 5)               { toast('❌ Spiel ist voll!'); return; }
  pid = genId(); pname = name; code = c; isHost = false;
  const me = { id: pid, name, color: COLORS[pc % COLORS.length], emoji: EMOJIS[pc % EMOJIS.length], score: 0, joinedAt: Date.now() };
  gref = db.ref('games/' + code);
  await gref.child('players/' + pid).set(me);
  if (typeof setPlayingStatus === 'function') setPlayingStatus(code);
  listen();
  document.getElementById('lobby-code').textContent = code;
  show('lobby');
}

// ═══════════════════════════════════════════
// REALTIME LISTENER
// ═══════════════════════════════════════════
function listen() {
  if (mlis) mlis.off();
  mlis = db.ref('games/' + code);
  mlis.on('value', snap => {
    if (!snap.exists()) return;
    gdata = snap.val();
    const s = gdata.status;
    if      (s === 'lobby')                            renderLobby();
    else if (s === 'roster_building')                  renderRosterScreen();
    else if (s === 'sport_pick')                       renderSportPick();
    else if (s === 'selecting')                        renderSelect();
    else if (s === 'evaluating' || s === 'round_done') renderRound();
    else if (s === 'finished')                         renderRound();
  });
}

// ═══════════════════════════════════════════
// LOBBY
// ═══════════════════════════════════════════
function renderLobby() {
  const players = Object.values(gdata.players || {}).sort((a, b) => a.joinedAt - b.joinedAt);
  const s = gdata.settings || {};
  const minP = s.minP || 2;
  document.getElementById('lob-rounds').textContent = s.rounds || 5;
  document.getElementById('lob-minp').textContent   = minP;
  const elR = document.getElementById('lob-roster');
  if (elR) elR.textContent = s.rosterSize || 1;
  document.getElementById('lobby-count').textContent = `(${players.length}/5)`;
  document.getElementById('player-list').innerHTML = players.map(p => `
    <div class="player-item">
      <div class="avatar" style="background:${p.color}22;color:${p.color}">${p.emoji}</div>
      <div style="flex:1"><div style="font-weight:600">${p.name}${p.id === pid ? ' <span style="color:var(--muted);font-size:.72rem">(Du)</span>' : ''}</div></div>
      ${p.id === gdata.host ? '<span class="badge badge-host">Host</span>' : ''}
    </div>`).join('');
  const canStart = players.length >= minP && isHost;
  document.getElementById('start-btn').style.display = canStart ? 'block' : 'none';
  document.getElementById('lob-status').textContent =
    players.length < minP ? `Warte auf ${minP - players.length} weitere Spieler...` :
    isHost ? 'Bereit! Du kannst das Spiel starten.' : 'Warte auf den Host...';
}

async function startGame() {
  if (!isHost) return;
  if (Object.keys(gdata.players || {}).length < (gdata.settings?.minP || 2)) {
    toast('❌ Nicht genug Spieler!'); return;
  }
  const rSize = gdata.settings?.rosterSize || 1;
  if (rSize > 1) {
    await gref.update({ status: 'roster_building', currentRound: 0 });
  } else {
    await gref.update({ status: 'sport_pick', currentRound: 1 });
    await pickSport();
  }
}

async function leaveGame() {
  if (mlis) mlis.off();
  if (pwat) pwat.off();
  // Release any reservation
  if (gref && selAth) await gref.child(`reservedAthletes/${selAth.name}`).remove().catch(() => {});
  if (gref) await gref.child('players/' + pid).remove();
  if (typeof setPlayingStatus === 'function') setPlayingStatus(null);
  show('home');
}

// ═══════════════════════════════════════════
// ROSTER BUILDING PHASE
// ═══════════════════════════════════════════
function renderRosterScreen() {
  if (!gdata) return;
  const rosterSize = gdata.settings?.rosterSize || 1;
  const myStored   = gdata.rosters?.[pid] || [];

  // Bereits abgeschickt → Warteanzeige
  if (myStored.length >= rosterSize) {
    const tp   = Object.keys(gdata.players || {}).length;
    const done = Object.keys(gdata.rosters || {}).length;
    document.getElementById('roster-sub').textContent = `Roster fertig – ${done}/${tp} bereit`;
    document.getElementById('roster-confirm-btn').style.display = 'none';
    renderRosterList(myStored, rosterSize);
    show('roster');
    if (isHost) watchAllRosters();
    return;
  }

  // ── WICHTIG: lokalen myRoster-State NICHT überschreiben wenn der Spieler
  // gerade dabei ist seinen Roster aufzubauen.
  // Nur initialisieren wenn myRoster noch leer ist.
  if (myRoster.length === 0) {
    myRoster = myStored.length ? [...myStored] : [];
  }

  // Fortschritts-Zähler immer aktualisieren (wie viele andere schon fertig)
  const tp2   = Object.keys(gdata.players || {}).length;
  const done2 = Object.keys(gdata.rosters || {}).length;
  document.getElementById('roster-sub').textContent =
    `Wähle ${rosterSize} Sportler (${done2}/${tp2} fertig)`;

  // Wenn wir bereits auf dem Roster-Screen sind und schon am Bauen sind,
  // nur den Counter updaten und nicht alles neu rendern
  const activeScreen = document.querySelector('.screen.active');
  if (activeScreen?.id === 'screen-roster' && myRoster.length > 0) {
    updateRosterUI(rosterSize);
    if (isHost) watchAllRosters();
    return;
  }
  document.getElementById('roster-sub').textContent = `Wähle ${rosterSize} Sportler für dein Team`;
  renderRosterList(myRoster, rosterSize);
  updateRosterUI(rosterSize);
  const shuffled = [...SUGGS].sort(() => Math.random() - .5).slice(0, 6);
  document.getElementById('sugg-grid').innerHTML = shuffled.map(a => `
    <div class="ath-card" onclick='addToRoster(${JSON.stringify(a).replace(/'/g, "&#39;")})'>
      <div class="ath-img-wrap-sm" id="img-sugg-${btoa(a.name).replace(/[^a-z0-9]/gi,'')}">
        <div class="ath-img-placeholder">${a.name[0]}</div>
      </div>
      <div style="font-weight:700;font-size:.8rem;margin-top:5px">${a.name}</div>
      <div style="font-size:.7rem;color:var(--accent)">${a.sport} ${a.country}</div>
    </div>`).join('');
  // Bilder nachladen
  shuffled.forEach(a => {
    const elId = 'img-sugg-' + btoa(a.name).replace(/[^a-z0-9]/gi,'');
    loadAthleteImg(a.name, elId, 60);
  });
  document.getElementById('search-res').innerHTML = '';
  document.getElementById('ath-search').value = '';
  show('roster');
  if (isHost) watchAllRosters();
}

async function loadAthleteImg(name, containerId, size=80) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const src = await getWikiImage(name, size);
  if (src) el.innerHTML = `<img src="${src}" alt="${name}" class="ath-img" onerror="this.parentElement.innerHTML='<div class=ath-img-placeholder>${name[0]}</div>'">`;
}

function renderRosterList(roster, rosterSize) {
  const el = document.getElementById('roster-list');
  if (!roster.length) {
    el.innerHTML = `<div style="color:var(--muted);font-size:.82rem;padding:8px 0">Noch keine Sportler gewählt.</div>`;
    return;
  }
  el.innerHTML = roster.map((a, i) => `
    <div style="display:flex;align-items:center;gap:10px;background:#0a0a14;border-radius:9px;padding:10px 13px;border:1px solid var(--border);margin-bottom:7px">
      <div class="ath-img-wrap-sm" id="rlist-${i}" style="flex-shrink:0">
        <div class="ath-img-placeholder">${a.name[0]}</div>
      </div>
      <div style="flex:1">
        <div style="font-weight:700;font-size:.88rem">${a.name}</div>
        <div style="font-size:.72rem;color:var(--accent)">${a.sport} ${a.country || ''}</div>
      </div>
      <button onclick="removeFromRoster(${i})" style="background:var(--accent);border:none;color:#fff;border-radius:6px;padding:3px 8px;cursor:pointer;font-size:.72rem">✕</button>
    </div>`).join('');
  roster.forEach((a, i) => loadAthleteImg(a.name, `rlist-${i}`, 50));
}

function updateRosterUI(rosterSize) {
  document.getElementById('roster-count').textContent = `(${myRoster.length}/${rosterSize})`;
  document.getElementById('roster-status').textContent = `${myRoster.length}/${rosterSize} Sportler gewählt`;
  const full = myRoster.length >= rosterSize;
  document.getElementById('roster-confirm-btn').style.display = full ? 'block' : 'none';
  document.getElementById('roster-search-card').style.display = full ? 'none' : 'block';
  document.getElementById('roster-sugg-card').style.display   = full ? 'none' : 'block';
}

function addToRoster(a) {
  const rosterSize = gdata.settings?.rosterSize || 1;
  if (myRoster.length >= rosterSize) { toast('Roster ist voll!'); return; }
  if (myRoster.find(r => r.name === a.name)) { toast('Schon im Roster!'); return; }
  myRoster.push(a);
  renderRosterList(myRoster, rosterSize);
  updateRosterUI(rosterSize);
  document.getElementById('search-res').innerHTML = '';
  document.getElementById('ath-search').value = '';
}

function removeFromRoster(idx) {
  const rosterSize = gdata.settings?.rosterSize || 1;
  myRoster.splice(idx, 1);
  renderRosterList(myRoster, rosterSize);
  updateRosterUI(rosterSize);
}

async function confirmRoster() {
  const rosterSize = gdata.settings?.rosterSize || 1;
  if (myRoster.length < rosterSize) { toast(`Noch ${rosterSize - myRoster.length} Sportler wählen!`); return; }
  document.getElementById('roster-confirm-btn').disabled = true;
  // Nur Roster speichern – takenAthletes wird erst beim Runden-Pick gesetzt
  // damit andere Spieler beim Roster-Aufbau nicht blockiert werden
  await gref.child(`rosters/${pid}`).set(myRoster);
  document.getElementById('roster-status').textContent = '✅ Roster gespeichert – warte auf andere...';
  if (isHost) watchAllRosters();
}

function watchAllRosters() {
  if (pwat) pwat.off();
  pwat = db.ref(`games/${code}/rosters`);
  pwat.on('value', async snap => {
    const rosters = snap.val() || {};
    const ids = Object.keys(gdata?.players || {});
    if (ids.length > 0 && ids.every(id => rosters[id])) {
      pwat.off(); pwat = null;
      await gref.update({ status: 'sport_pick', currentRound: 1 });
      await pickSport();
    }
  });
}

// ═══════════════════════════════════════════
// SPORT PICK – KI wählt maximale Vielfalt
// ═══════════════════════════════════════════
async function pickSport() {
  if (!isHost) return;
  // Guard: prevent double execution if Firebase triggers this twice
  if (sportPickRunning) return;
  sportPickRunning = true;

  // Also check if sport already chosen for this round
  const currentRound = gdata.currentRound || 1;
  const existing = gdata?.rounds?.[currentRound]?.sportName;
  if (existing) { sportPickRunning = false; return; }

  const usedSports = Object.values(gdata?.rounds || {}).map(r => r.sportName).filter(Boolean);
  const usedStr    = usedSports.length ? `Do NOT pick any of these (already used): ${usedSports.join(', ')}.` : '';

  // Seed for variety: pick a random dimension to nudge the KI toward diversity
  const dimensions = [
    'water or underwater', 'in the air or with flying', 'with animals',
    'with a ball', 'without a ball', 'with rackets or sticks',
    'using only legs and feet', 'using mainly arms and hands',
    'requiring extreme balance', 'on ice or snow', 'a team sport',
    'an individual solo sport', 'involving throwing or aiming',
    'involving climbing or gymnastics', 'a combat or grappling sport',
    'a traditional folk sport from any country', 'on wheels or blades',
    'an endurance sport', 'involving water and land combined',
    'played with unusual equipment'
  ];
  const dim = dimensions[Math.floor(Math.random() * dimensions.length)];

  const prompt = `Pick one real existing sport for a competition game. Lean toward something in this category: "${dim}" – but feel completely free to pick anything real.

Rules:
- Must be a REAL sport (not invented)
- Niche and unusual is better than mainstream
- No bias toward any country or culture
${usedStr}

Respond with ONLY a raw JSON object, nothing else:
{"name": "Sport name in German or internationally known name", "emoji": "one fitting emoji", "description": "One factual sentence in German describing what athletes do in this sport", "wiki_search": "English Wikipedia article title for this sport"}`;

  let sport = null;
  try {
    const res = await ai(prompt);
    sport = parseJ(res);
  } catch(e) { console.error('pickSport:', e); }

  if (!sport?.name) {
    const fallbacks = ['Sepak Takraw','Kabaddi','Fierljeppen','Buzkashi','Bossaball','Hornussen','Tchoukball','Underwater Hockey','Yukigassen','Jai Alai'];
    const unused = fallbacks.filter(s => !usedSports.includes(s));
    sport = { name: unused[0] || 'Kabaddi', emoji: '🏟️', description: 'Eine besondere Nischensportart.', wiki_search: unused[0] || 'Kabaddi' };
  }

  // Sportart-Bild von Wikipedia laden
  let sportImg = null;
  try {
    const searchTerm = sport.wiki_search || sport.name;
    sportImg = await getWikiImage(searchTerm, 400);
  } catch(e) {}

  await gref.child(`rounds/${currentRound}`).update({
    sportName: sport.name,
    sportEmoji: sport.emoji,
    sportDescription: sport.description || '',
    sportImg: sportImg || ''
  });
  sportPickRunning = false;
  await gref.update({ status: 'selecting' });
}

function renderSportPick() {
  show('round');
  document.getElementById('r-semo').textContent    = '⏳';
  document.getElementById('r-sname').textContent   = 'KI wählt Sportart…';
  document.getElementById('r-sbar').style.display  = 'flex';
  document.getElementById('r-stxt').textContent    = 'Einen Moment';
  document.getElementById('battle-grid').innerHTML = '';
  document.getElementById('result-box').style.display = 'none';
  document.getElementById('next-btn').style.display   = 'none';
  document.getElementById('final-btn').style.display  = 'none';
  const imgEl2 = document.getElementById('r-sport-img');
  if (imgEl2) imgEl2.style.display = 'none';
}

// ═══════════════════════════════════════════
// ROUND PICK SCREEN
// ═══════════════════════════════════════════
function renderSelect() {
  round = gdata.currentRound || 1;
  const total    = gdata.settings?.rounds || 5;
  const rd       = gdata.rounds?.[round] || {};
  const myPick   = rd.picks?.[pid];
  const picks    = rd.picks || {};
  const tp       = Object.keys(gdata.players || {}).length;
  const pc       = Object.keys(picks).length;
  const sport    = rd.sportName    || '?';
  const sportEmo = rd.sportEmoji   || '🏅';
  const sportDesc= rd.sportDescription || '';
  const sportImg = rd.sportImg     || '';

  document.getElementById('sel-sub').textContent = `Runde ${round}/${total}`;
  document.getElementById('sel-status').textContent =
    myPick ? `✅ Eingesetzt – ${pc}/${tp} bereit...` : `${pc}/${tp} Spieler bereit`;

  // Sport-Banner
  const banner = document.getElementById('sel-sport-banner');
  if (banner) {
    banner.style.display = 'block';
    document.getElementById('sel-sport-emo').style.display  = sportImg ? 'none' : 'block';
    document.getElementById('sel-sport-emo').textContent    = sportEmo;
    document.getElementById('sel-sport-name').textContent   = sport;
    document.getElementById('sel-sport-desc').textContent   = sportDesc;
    const selImg = document.getElementById('sel-sport-img');
    if (selImg) {
      selImg.style.display = sportImg ? 'block' : 'none';
      if (sportImg) selImg.src = sportImg;
    }
  }

  if (myPick) {
    document.getElementById('confirm-btn').style.display = 'none';
    show('select');
    if (isHost) watchPicks();
    return;
  }

  // Guard: if player already selected someone locally, don't wipe their selection
  // This fires when OTHER players submit, causing unwanted resets
  const activeScreen = document.querySelector('.screen.active');
  if (activeScreen?.id === 'screen-select' && selAth) {
    // Just update the status counter, keep everything else intact
    document.getElementById('sel-status').textContent = `${pc}/${tp} Spieler bereit`;
    if (isHost) watchPicks();
    return;
  }

  selAth = null;
  document.getElementById('prev-card').style.display   = 'none';
  document.getElementById('confirm-btn').style.display = 'none';
  document.getElementById('confirm-btn').disabled      = false;

  const myR      = gdata.rosters?.[pid] || myRoster;
  const taken    = gdata.takenAthletes    || [];
  const reserved = gdata.reservedAthletes || {};
  const inMyRoster = (name) => myR.some(r => r.name === name);
  // Used in previous rounds by me
  const usedByMe = Object.entries(gdata.rounds || {})
    .filter(([n]) => +n < round)
    .map(([, r]) => r.picks?.[pid]?.name)
    .filter(Boolean);

  if (!myR.length) {
    // No roster: show suggestions, filtered by taken
    const shuffled = [...SUGGS].filter(a => !taken.includes(a.name)).sort(() => Math.random() - .5).slice(0, 6);
    document.getElementById('roster-pick-grid').innerHTML = shuffled.map(a => {
      const safeA = JSON.stringify(a).replace(/'/g, "&#39;");
      return `
        <div class="ath-card roster-pick-card" onclick='pickAth(${safeA})'>
          <div class="ath-img-wrap-sm" id="pick-${btoa(a.name).replace(/[^a-z0-9]/gi,'')}">
            <div class="ath-img-placeholder">${a.name[0]}</div>
          </div>
          <div style="font-weight:700;font-size:.8rem;margin-top:5px">${a.name}</div>
          <div style="font-size:.7rem;color:var(--accent)">${a.sport} ${a.country}</div>
        </div>`;
    }).join('');
    shuffled.forEach(a => loadAthleteImg(a.name, `pick-${btoa(a.name).replace(/[^a-z0-9]/gi,'')}`, 60));
  } else {
    document.getElementById('roster-pick-grid').innerHTML = myR.map(a => {
      const used       = usedByMe.includes(a.name);
      const isTaken    = taken.includes(a.name);
      const isReserved = reserved[a.name] && reserved[a.name] !== pid;
      const blocked    = (isTaken || isReserved) && !inMyRoster;
      const safeA      = JSON.stringify(a).replace(/'/g, "&#39;");
      const imgId      = `pick-${btoa(a.name).replace(/[^a-z0-9]/gi,'')}`;
      return `
        <div class="ath-card roster-pick-card ${used ? 'used-card' : ''} ${blocked ? 'taken-card' : ''}"
          onclick='${(used || blocked) ? '' : `pickAth(${safeA})`}'>
          ${used    ? '<div style="font-size:.65rem;color:var(--muted);margin-bottom:3px">✓ Genutzt</div>' : ''}
          ${isTaken && !used ? '<div style="font-size:.65rem;color:var(--accent);margin-bottom:3px">🚫 Vergeben</div>' : ''}
          ${isReserved && !isTaken ? '<div style="font-size:.65rem;color:#f39c12;margin-bottom:3px">⏳ Reserviert</div>' : ''}
          <div class="ath-img-wrap-sm" id="${imgId}">
            <div class="ath-img-placeholder">${a.name[0]}</div>
          </div>
          <div style="font-weight:700;font-size:.8rem;margin-top:5px">${a.name}</div>
          <div style="font-size:.7rem;color:var(--accent)">${a.sport} ${a.country || ''}</div>
        </div>`;
    }).join('');
    myR.forEach(a => loadAthleteImg(a.name, `pick-${btoa(a.name).replace(/[^a-z0-9]/gi,'')}`, 60));
  }

  show('select');
  if (isHost) watchPicks();
}

// ═══════════════════════════════════════════
// SPORT-ERKENNUNG (Regex aus Wiki-Text)
// ═══════════════════════════════════════════
const SPORT_MAP = [
  [/footballer|football player|association football/i, 'Fußball',         '⚽'],
  [/\bfootball\b(?!er)|soccer/i,                       'Fußball',         '⚽'],
  [/basketball/i,                                      'Basketball',      '🏀'],
  [/\btennis\b/i,                                      'Tennis',          '🎾'],
  [/swimmer|swimming/i,                                'Schwimmen',       '🏊'],
  [/sprinter|track and field|middle.distance|long.distance runner/i, 'Leichtathletik','🏃'],
  [/marathon runner/i,                                 'Marathon',        '🏃'],
  [/cyclist|road cycling|track cycling/i,              'Radsport',        '🚴'],
  [/box(?:er|ing)/i,                                   'Boxen',           '🥊'],
  [/weightlift/i,                                      'Gewichtheben',    '🏋️'],
  [/alpine ski|downhill ski/i,                         'Ski Alpin',       '⛷️'],
  [/ski jump/i,                                        'Skispringen',     '⛷️'],
  [/cross.country ski/i,                               'Skilanglauf',     '🎿'],
  [/biathlon/i,                                        'Biathlon',        '🎿'],
  [/gymnast/i,                                         'Turnen',          '🤸'],
  [/golfer|professional golfer/i,                      'Golf',            '🏌️'],
  [/surfer|surfing/i,                                  'Surfen',          '🏄'],
  [/rock climb|sport climb/i,                          'Klettern',        '🧗'],
  [/judoka|judo/i,                                     'Judo',            '🥋'],
  [/wrestler|wrestling/i,                              'Ringen',          '🤼'],
  [/ice hockey/i,                                      'Eishockey',       '🏒'],
  [/archer|archery/i,                                  'Bogenschießen',   '🎯'],
  [/rower|rowing/i,                                    'Rudern',          '🚣'],
  [/equestrian|show jumping|dressage/i,                'Reitsport',       '🏇'],
  [/formula one|formula 1|racing driver|motorsport/i,  'Formel 1',        '🏎️'],
  [/volleyball/i,                                      'Volleyball',      '🏐'],
  [/rugby/i,                                           'Rugby',           '🏉'],
  [/baseball/i,                                        'Baseball',        '⚾'],
  [/american football|\bnfl\b/i,                       'American Football','🏈'],
  [/handball/i,                                        'Handball',        '🤾'],
  [/badminton/i,                                       'Badminton',       '🏸'],
  [/table tennis|ping.pong/i,                          'Tischtennis',     '🏓'],
  [/triathlon/i,                                       'Triathlon',       '🏊'],
  [/decathlon|heptathlon|pentathlon/i,                 'Mehrkampf',       '🏅'],
  [/speed skat/i,                                      'Eisschnelllauf',  '⛸️'],
  [/figure skat/i,                                     'Eiskunstlauf',    '⛸️'],
  [/canoe|kayak/i,                                     'Kanu',            '🚣'],
  [/water polo/i,                                      'Wasserball',      '🤽'],
  [/diving/i,                                          'Wasserspringen',  '🏊'],
  [/mixed martial|mma/i,                               'MMA',             '🥊'],
  [/snowboard/i,                                       'Snowboard',       '🏂'],
  [/cricket/i,                                         'Cricket',         '🏏'],
  [/taekwondo/i,                                       'Taekwondo',       '🥋'],
  [/karate/i,                                          'Karate',          '🥋'],
  [/\bathlete\b/i,                                     'Leichtathletik',  '🏃'],
];
const COUNTRY_MAP = [
  ['German','🇩🇪'],['Argentine','🇦🇷'],['Brazilian','🇧🇷'],['French','🇫🇷'],
  ['Spanish','🇪🇸'],['Portuguese','🇵🇹'],['American','🇺🇸'],['British','🇬🇧'],
  ['Swiss','🇨🇭'],['Australian','🇦🇺'],['Dutch','🇳🇱'],['Italian','🇮🇹'],
  ['Serbian','🇷🇸'],['Jamaican','🇯🇲'],['Kenyan','🇰🇪'],['Japanese','🇯🇵'],
  ['Chinese','🇨🇳'],['Canadian','🇨🇦'],['Croatian','🇭🇷'],['Polish','🇵🇱'],
  ['Swedish','🇸🇪'],['Norwegian','🇳🇴'],['Danish','🇩🇰'],['Austrian','🇦🇹'],
  ['Belgian','🇧🇪'],['Mexican','🇲🇽'],['Colombian','🇨🇴'],['Ugandan','🇺🇬'],
  ['Ethiopian','🇪🇹'],['South Korean','🇰🇷'],['Romanian','🇷🇴'],['Czech','🇨🇿'],
  ['Hungarian','🇭🇺'],['Ukrainian','🇺🇦'],['Turkish','🇹🇷'],['Finnish','🇫🇮'],
];
function detectSport(text) {
  for (const [re, sport, emoji] of SPORT_MAP) {
    if (re.test(text)) return { sport, emoji };
  }
  return null;
}
function detectCountry(text) {
  for (const [word, flag] of COUNTRY_MAP) if (text.includes(word)) return flag;
  return '';
}

// ─── LIVE SEARCH ─────────────────────────────────────────────
let searchDebounce = null;

function onSearchInput() {
  clearTimeout(searchDebounce);
  const q = document.getElementById('ath-search').value.trim();
  if (!q || q.length < 2) { document.getElementById('search-res').innerHTML = ''; return; }
  searchDebounce = setTimeout(() => liveWikiSuggest(q), 380);
}

async function liveWikiSuggest(q) {
  const el = document.getElementById('search-res');
  try {
    const qNorm = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const url = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(qNorm)}&limit=10&namespace=0&format=json&origin=*`;
    const data = await (await fetch(url)).json();
    const titles = data[1] || [];
    const descs  = data[2] || [];
    const taken  = gdata?.takenAthletes || [];

    const filtered = titles
      .map((t, i) => ({ title: t, desc: descs[i] || '' }))
      .filter(x => !/municipality|commune|town|village|district|film|album|song|band|company|organization|river|mountain|TV series|television/i.test(x.desc))
      .slice(0, 6);

    if (!filtered.length) {
      el.innerHTML = `<div style="color:var(--muted);font-size:.8rem;margin-top:8px">Keine Ergebnisse – andere Schreibweise versuchen</div>`;
      return;
    }

    const firstExact = filtered[0].title.toLowerCase().startsWith(q.toLowerCase());
    const header = firstExact
      ? `<div style="font-size:.74rem;color:var(--muted);margin:8px 0 4px">Ergebnisse für <strong style="color:var(--text)">"${q}"</strong>:</div>`
      : `<div style="font-size:.74rem;color:var(--accent);font-weight:700;margin:8px 0 4px">🔍 Meintest du:</div>`;

    const chips = filtered.map(({ title, desc }) => {
      const sport   = detectSport(desc);
      const safeT   = encodeURIComponent(title);
      const isTaken = taken.includes(title);
      return `
        <div class="suggest-chip ${isTaken ? 'taken-chip' : ''}" onclick="${isTaken ? '' : `selectSuggestion(decodeURIComponent('${safeT}'))`}">
          <span style="font-size:1rem;flex-shrink:0">${isTaken ? '🚫' : (sport ? sport.emoji : '🔎')}</span>
          <div style="min-width:0;overflow:hidden">
            <div style="font-weight:700;font-size:.86rem">${title}${isTaken ? ' <span style="color:var(--accent);font-size:.7rem">– vergeben</span>' : ''}</div>
            ${desc ? `<div style="font-size:.71rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${desc.slice(0,72)}${desc.length>72?'…':''}</div>` : ''}
          </div>
        </div>`;
    }).join('');

    el.innerHTML = header + chips;
  } catch(e) {
    el.innerHTML = `<div style="color:var(--muted);font-size:.8rem;margin-top:8px">Suche fehlgeschlagen</div>`;
  }
}

async function selectSuggestion(title) {
  const el = document.getElementById('search-res');
  // Nochmal prüfen ob vergeben
  const taken = gdata?.takenAthletes || [];
  if (taken.includes(title)) { toast(`❌ ${title} wurde bereits gewählt!`); return; }

  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;padding:12px;background:#0a0a14;border-radius:9px;border:1px solid var(--border);margin-top:8px">
      <span class="spinner"></span>
      <span style="font-size:.82rem;color:var(--muted)">Wikipedia wird gelesen…</span>
    </div>`;
  try {
    const extract = await getWikiExtract(title);
    if (!extract) { pickAth({ name: title, sport: 'Athlet', emoji: '🏅', country: '' }); el.innerHTML = ''; return; }
    const sport   = detectSport(extract);
    const country = detectCountry(extract);
    el.innerHTML = '';
    if (!sport) {
      const safeT = encodeURIComponent(title);
      el.innerHTML = `
        <div style="background:#1a1000;border:1px solid #554400;border-radius:9px;padding:12px;margin-top:8px">
          <div style="font-size:.8rem;color:#bbb;margin-bottom:4px">⚠️ Sportart von <strong style="color:var(--text)">${title}</strong> nicht erkannt.</div>
          <div style="font-size:.72rem;color:#666;margin-bottom:8px;line-height:1.4">${extract.slice(0,120)}…</div>
          <div style="display:flex;gap:8px">
            <button class="btn btn-primary btn-sm" onclick="forceAdd('${safeT}','${country}')">✅ Trotzdem hinzufügen</button>
            <button class="btn btn-outline btn-sm" onclick='document.getElementById("search-res").innerHTML=""'>✕</button>
          </div>
        </div>`;
      return;
    }
    pickAth({ name: title, sport: sport.sport, emoji: sport.emoji, country });
  } catch(e) {
    el.innerHTML = `<div style="color:var(--muted);font-size:.8rem;margin-top:8px">❌ Fehler – nochmal versuchen.</div>`;
  }
}

function forceAdd(encTitle, country) {
  document.getElementById('search-res').innerHTML = '';
  pickAth({ name: decodeURIComponent(encTitle), sport: 'Athlet', emoji: '🏅', country: country || '' });
}

async function searchAth() {
  const q = document.getElementById('ath-search').value.trim();
  if (!q) return;
  document.getElementById('s-spin').style.display = 'inline-block';
  document.getElementById('s-txt').style.display  = 'none';
  await liveWikiSuggest(q);
  document.getElementById('s-spin').style.display = 'none';
  document.getElementById('s-txt').style.display  = 'inline';
}

async function pickAth(a) {
  const screen = document.querySelector('.screen.active');
  if (screen && screen.id === 'screen-roster') { addToRoster(a); return; }

  const taken    = gdata?.takenAthletes    || [];
  const reserved = gdata?.reservedAthletes || {};
  const inMyRoster = (gdata?.rosters?.[pid] || myRoster).some(r => r.name === a.name);

  // Block if already confirmed by someone else
  if (taken.includes(a.name) && !inMyRoster) {
    toast(`❌ ${a.name} wurde bereits eingesetzt!`); return;
  }
  // Block if reserved by someone else (not me)
  const reservedByOther = reserved[a.name] && reserved[a.name] !== pid;
  if (reservedByOther && !inMyRoster) {
    toast(`❌ ${a.name} wird gerade von jemand anderem ausgewählt!`); return;
  }

  // Release previous reservation if switching athlete
  if (selAth && selAth.name !== a.name) {
    await gref.child(`reservedAthletes/${selAth.name}`).remove().catch(() => {});
  }

  // Reserve this athlete for me
  await gref.child(`reservedAthletes/${a.name}`).set(pid);

  selAth = a;
  const prevImgWrap = document.getElementById('prev-img-wrap');
  if (prevImgWrap) {
    prevImgWrap.innerHTML = `<div class="ath-img-placeholder">${a.name[0]}</div>`;
    getWikiImage(a.name, 120).then(src => {
      if (src) prevImgWrap.innerHTML = `<img src="${src}" alt="${a.name}" class="ath-img-lg" onerror="this.parentElement.innerHTML='<div class=ath-img-placeholder>${a.name[0]}</div>'">`;
    });
  }
  document.getElementById('prev-name').textContent  = a.name;
  document.getElementById('prev-sport').textContent = a.sport + (a.country ? ' ' + a.country : '');
  document.getElementById('prev-card').style.display   = 'block';
  document.getElementById('confirm-btn').style.display = 'block';
  document.getElementById('confirm-btn').disabled      = false;
  document.querySelectorAll('.roster-pick-card').forEach(c => c.classList.remove('sel'));
  event?.target?.closest('.roster-pick-card')?.classList.add('sel');
}

async function confirmAth() {
  if (!selAth) { toast('❌ Bitte Sportler wählen!'); return; }
  document.getElementById('confirm-btn').disabled = true;

  // Final check: taken by confirmed pick?
  const snap     = await gref.child('takenAthletes').once('value');
  const taken    = snap.val() || [];
  const inMyRoster = (gdata?.rosters?.[pid] || myRoster).some(r => r.name === selAth.name);
  if (taken.includes(selAth.name) && !inMyRoster) {
    toast(`❌ ${selAth.name} wurde gerade von jemandem anders bestätigt!`);
    // Release our reservation
    await gref.child(`reservedAthletes/${selAth.name}`).remove().catch(() => {});
    selAth = null;
    document.getElementById('prev-card').style.display   = 'none';
    document.getElementById('confirm-btn').style.display = 'none';
    document.getElementById('confirm-btn').disabled = false;
    return;
  }

  // Move from reserved → taken, release reservation
  const updates = {};
  updates[`takenAthletes`] = [...new Set([...taken, selAth.name])];
  updates[`reservedAthletes/${selAth.name}`] = null;
  await gref.update(updates);

  await gref.child(`rounds/${round}/picks/${pid}`).set({ ...selAth, playerId: pid, playerName: pname, ts: Date.now() });
  document.getElementById('sel-status').textContent = '✅ Bestätigt – warte auf andere...';
  if (isHost) watchPicks();
}

function watchPicks() {
  if (pwat) pwat.off();
  pwat = db.ref(`games/${code}/rounds/${round}/picks`);
  pwat.on('value', async snap => {
    const picks = snap.val() || {};
    const ids   = Object.keys(gdata?.players || {});
    if (ids.length > 0 && ids.every(id => picks[id])) {
      pwat.off(); pwat = null;
      await gref.update({ status: 'evaluating' });
      await evalRound(picks);
    }
  });
}

// ═══════════════════════════════════════════
// EVALUATE ROUND
// ═══════════════════════════════════════════
async function evalRound(picks) {
  if (!isHost) return;
  // Guard: prevent double execution
  if (evalRunning) return;
  evalRunning = true;
  // Also skip if result already written for this round
  const existingResult = (await gref.child(`rounds/${round}/result`).once('value')).val();
  if (existingResult) { evalRunning = false; return; }
  const rd = gdata?.rounds?.[round] || {};
  const sn = rd.sportName || 'Kabaddi';

  const list  = Object.values(picks);
  const currentYear = new Date().getFullYear();

  // KI bewertet NUR Punkte – der Gewinner wird danach aus dem höchsten Score bestimmt
  const lines = list.map((p, i) =>
    `Athlete ${i + 1}: "${p.name}" (main sport: ${p.sport})`
  ).join('\n');

  const prompt = `You are a brutally honest, unbiased sports scientist scoring athletes for "${sn}" in ${currentYear}.

Athletes to score:
${lines}

MANDATORY scoring rules — violating these makes your answer WRONG:
1. AGE & CONDITION (most important): Use the athlete's real age in ${currentYear}. A 65+ year old scores MAX 40 in any physically demanding sport. A retired athlete scores 15-25 points LOWER than in their prime. Be accurate.
2. SKILL TRANSFER: Score precisely how well their actual athletic skills (specific muscle groups, coordination type, endurance type, reaction speed, body mechanics) transfer to "${sn}". A swimmer in a throwing sport scores low. A gymnast in a balance sport scores high.
3. PHYSIOLOGY: Body type, height, weight, muscle fiber type. These matter enormously for different sports.
4. ZERO BIAS: Do not give bonus points for fame, popularity or how many medals they won. Score current realistic athletic ability only.
5. SPREAD SCORES: The scores MUST be meaningfully different. Best athlete: 72-94. Worst: 18-52. Never give two athletes the same score.

Your scores determine the winner — there is no separate winner field. The highest score wins automatically.

Respond with ONLY a raw JSON object, nothing else before or after:
{
  "scores": [{"name": "exact full athlete name as given", "score": 82, "comment": "one precise German sentence: specific physical reason for this score"}],
  "reasoning": "3-4 German sentences: technical summary of why scores differ, referencing specific physical attributes and how they apply to '${sn}'."
}`;

  let result = null;
  try {
    const res = await ai(prompt);
    const parsed = parseJ(res);
    if (parsed?.scores?.length) {
      // Gewinner = höchster Score – nicht KI-Meinung
      const sorted = [...parsed.scores].sort((a, b) => b.score - a.score);
      const topScore = sorted[0];
      // Match zurück zum pick
      const winnerPick = list.find(p =>
        p.name.toLowerCase() === topScore.name?.toLowerCase().trim()
      );
      result = {
        winner_name: winnerPick?.name || topScore.name,
        winner_playerName: winnerPick?.playerName || '',
        reasoning: parsed.reasoning || '',
        scores: parsed.scores
      };
    }
  } catch(e) { console.error('evalRound:', e); }

  // Fallback: zufällig aber mit gleichmässigen Scores
  if (!result?.scores?.length) {
    const shuffled = [...list].sort(() => Math.random() - 0.5);
    const scores = shuffled.map((p, i) => ({
      name: p.name,
      score: 70 - i * 10,
      comment: 'Keine KI-Bewertung verfügbar.'
    }));
    result = {
      winner_name: shuffled[0].name,
      winner_playerName: shuffled[0].playerName,
      reasoning: 'Keine KI-Bewertung verfügbar.',
      scores
    };
  }

  // Gewinner aus Scores ableiten (höchster Score gewinnt – immer)
  const topScore   = [...result.scores].sort((a, b) => b.score - a.score)[0];
  const wp = list.find(p => p.name.toLowerCase() === topScore?.name?.toLowerCase().trim());

  console.log('Winner by score:', topScore?.name, topScore?.score, '→ playerId:', wp?.playerId);

  if (wp) {
    const scoreSnap = await gref.child(`players/${wp.playerId}/score`).once('value');
    const cur = scoreSnap.val() || 0;
    await gref.child(`players/${wp.playerId}/score`).set(cur + 1);
    // Sync winner_name to the actual score winner
    result.winner_name       = wp.name;
    result.winner_playerName = wp.playerName;
  }

  const totalR     = gdata?.settings?.rounds || 5;
  const nextStatus = round >= totalR ? 'finished' : 'round_done';
  await gref.child(`rounds/${round}`).update({ result, winnerPId: wp?.playerId || null });
  await gref.update({ status: nextStatus });
  evalRunning = false;
}

// ═══════════════════════════════════════════
// ROUND SCREEN
// ═══════════════════════════════════════════
function renderRound() {
  if (!gdata) return;
  round = gdata.currentRound || 1;
  const rd      = gdata.rounds?.[round] || {};
  const picks   = rd.picks   || {};
  const result  = rd.result;
  const players = gdata.players || {};
  const total   = gdata.settings?.rounds || 5;
  const isDone  = gdata.status === 'finished';

  document.getElementById('round-lbl').textContent = `Runde ${round}/${total}`;
  document.getElementById('r-semo').textContent    = rd.sportImg ? '' : (rd.sportEmoji || '🏅');
  document.getElementById('r-sname').textContent   = rd.sportName || 'Lädt...';
  const descEl = document.getElementById('r-sport-desc');
  if (descEl) descEl.textContent = rd.sportDescription || '';

  // Sport-Bild
  const sportImgEl = document.getElementById('r-sport-img');
  if (sportImgEl) {
    if (rd.sportImg) {
      sportImgEl.src           = rd.sportImg;
      sportImgEl.style.display = 'block';
      document.getElementById('r-semo').style.display = 'none';
    } else {
      sportImgEl.style.display = 'none';
      document.getElementById('r-semo').style.display = 'block';
    }
  }

  document.getElementById('score-row').innerHTML =
    Object.values(players).sort((a, b) => b.score - a.score).map(p =>
      `<div class="score-item"><div class="score-dot" style="background:${p.color}"></div>${p.name}: ${p.score}</div>`
    ).join('');

  const plist = Object.values(picks);
  const wn    = result?.winner_name?.toLowerCase();

  // Athleten-Karten mit Bildern
  const grid = document.getElementById('battle-grid');
  grid.innerHTML = plist.map(pick => {
    const pl  = players[pick.playerId] || {};
    const isW = pick.name.toLowerCase() === wn;
    const sc  = result?.scores?.find(s => s.name.toLowerCase() === pick.name.toLowerCase());
    const imgId = `bcard-${pick.playerId}`;
    return `
      <div class="battle-card ${result ? (isW ? 'winner' : 'loser') : ''}">
        ${isW && result ? '<div style="font-size:1.1rem;margin-bottom:4px">👑 Gewinner</div>' : ''}
        <div class="ath-img-wrap" id="${imgId}">
          <div class="ath-img-placeholder">${pick.name[0]}</div>
        </div>
        <div style="font-weight:700;font-size:.88rem;margin-top:7px">${pick.name}</div>
        <div style="font-size:.7rem;color:${pl.color || 'var(--muted)'};margin-top:2px">${pick.playerName}</div>
        ${sc ? `<div style="font-size:.68rem;color:var(--muted);margin-top:5px;line-height:1.4">${sc.comment}</div>` : ''}
        ${sc ? `<div style="font-size:.8rem;font-weight:700;color:var(--gold);margin-top:4px">${sc.score}/100</div>` : ''}
      </div>`;
  }).join('');

  // Bilder nachladen
  plist.forEach(pick => loadAthleteImg(pick.name, `bcard-${pick.playerId}`, 100));

  const sb = document.getElementById('r-sbar');
  const rb = document.getElementById('result-box');
  if (!result) {
    sb.style.display = 'flex';
    document.getElementById('r-stxt').textContent  = 'KI bewertet';
    rb.style.display = 'none';
    document.getElementById('next-btn').style.display  = 'none';
    document.getElementById('final-btn').style.display = 'none';
  } else {
    sb.style.display = 'none';
    rb.style.display = 'block';
    document.getElementById('result-txt').textContent  = result.reasoning;
    document.getElementById('next-btn').style.display  = (!isDone && isHost) ? 'block' : 'none';
    document.getElementById('final-btn').style.display = (isDone && isHost)  ? 'block' : 'none';
    if (!isHost && isDone) setTimeout(renderFinal, 1000);
  }
  show('round');
}

async function nextRound() {
  if (!isHost) return;
  sportPickRunning = false;
  evalRunning      = false;
  await gref.update({ currentRound: round + 1, status: 'sport_pick' });
  await pickSport();
}

// ═══════════════════════════════════════════
// FINAL
// ═══════════════════════════════════════════
function renderFinal() {
  if (!gdata) return;
  const players = Object.values(gdata.players || {}).sort((a, b) => b.score - a.score);
  document.getElementById('winner-line').textContent = `🎉 ${players[0].name} gewinnt mit ${players[0].score} Siegen!`;
  const medals = ['🥇','🥈','🥉'];
  document.getElementById('podium').innerHTML = players.slice(0,3).map((p, i) => `
    <div class="pod ${i===0?'first':''}">
      <div style="font-size:1.7rem">${medals[i]||'🏅'}</div>
      <div style="font-size:1.3rem;margin-top:3px">${p.emoji}</div>
      <div style="font-weight:700;font-size:.84rem;margin-top:5px;text-align:center">${p.name}</div>
      <div style="font-size:.72rem;color:var(--muted)">${p.score} Siege</div>
    </div>`).join('');
  document.getElementById('round-hist').innerHTML =
    Object.entries(gdata.rounds || {}).map(([n, r]) => `
      <div style="margin-bottom:9px;padding-bottom:9px;border-bottom:1px solid var(--border)">
        <div><strong style="color:var(--accent)">Runde ${n}:</strong> ${r.sportEmoji||''} ${r.sportName||'?'}</div>
        <div style="margin-top:2px">🏆 ${r.result?.winner_name||'?'} <span style="color:var(--muted);font-size:.76rem">(von ${r.result?.winner_playerName||'?'})</span></div>
      </div>`).join('');
  show('final');
}

function goHome() {
  sportPickRunning = false;
  evalRunning      = false;
  if (typeof setPlayingStatus === 'function') setPlayingStatus(null);
  if (mlis) mlis.off(); if (pwat) pwat.off();
  code=''; pid=''; pname=''; isHost=false;
  gref=null; gdata=null; round=0; selAth=null; myRoster=[];
  show('home');
}
