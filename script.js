/* ============================================================
   НАСТРОЙКИ SUPABASE
   ============================================================ */
const SUPABASE_URL = 'https://thdxqklreiiytfocbrsh.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRoZHhxa2xyZWlpeXRmb2NicnNoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzMDk4NzEsImV4cCI6MjExMzg4NTg3MX0.onKaunMMnZG45BPT3f-WEStHXIRUAwK1PreTjuFJ1HA';

const PARTICIPANTS = ['Саня','Артём','Антон','Андрей','Кирилл','Илья','Пахом','Глебов','Леша','Кирилл Джей','Ден Егор'];
const MAIN_NOMINATIONS = ['Тухлый Дотер года','Кринж года','Грязнулька года','Ниче не эт самое года','Мем года','База года','Тиктокер года','Провокатор года','ОКАК года','Нихуя себе','Водитель года','Шуль'];
const NOM_CODES = { nickname: 'SHUL_POG', instigator: 'SHUL_POD', pidor: 'SHUL_PID' };
const RESULTS_CODES = { ZALUPA1: 1, ZALUPA2: 2, ZALUPA3: 3 };
const RESET_CONFIRM_CODE = 'DA';
const END_EVENT_CODE = 'SHULEND';
const UNLOCK_DURATION_MS = 5 * 60 * 1000;
const SHUL_NOM_INDEX = 11;
const TAB_DEFS = [
  { key: 'predictions', unlockedLabel: '🔮 Предсказания', lockedLabel: '🔮 Предсказания' },
  { key: 'nickname',   unlockedLabel: '🏷️ Погоняло года',     lockedLabel: 'Номинация 1' },
  { key: 'instigator', unlockedLabel: '🔥 Подстрекатель года', lockedLabel: 'Номинация 2' },
  { key: 'pidor',      unlockedLabel: '💀 ПИДОРАС года',       lockedLabel: 'Номинация 3' },
  { key: 'results',    unlockedLabel: '🏆 Итоги',              lockedLabel: 'Итоги' }
];

const nomStates = { nickname: { unlockedUntil: null }, instigator: { unlockedUntil: null }, pidor: { unlockedUntil: null } };
let resultsLevel = 0;
let isAdmin = false;
let currentUser = localStorage.getItem('shul_user') || null;
let eventEnded = false;
let viewOnly = false;
let shulWinner = null;
const userVotes = { nickname: null, instigator: null, pidor: null };
let userPredictions = null;
let predictionsBuilt = false;
const tabStateCache = { nickname: '', instigator: '', pidor: '' };

function normalizeCode(s) { return String(s).trim().toUpperCase().replace(/[\s_]/g, ''); }

let sb = null;
function getSupabase() {
  if (sb !== null) return sb;
  try {
    if (typeof window.supabase === 'undefined') return null;
    if (!SUPABASE_URL || SUPABASE_URL.indexOf('ТВОЙ') !== -1) return null;
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return sb;
  } catch (e) { console.error(e); return null; }
}

const toastEl = document.getElementById('toast');
let toastTimer;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3200); }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

function closeAllCustomSelects() {
  document.querySelectorAll('.custom-select').forEach(w => {
    w.classList.remove('open');
    const l = w.querySelector('.custom-select-list');
    if (l) l.hidden = true;
  });
}
document.addEventListener('click', closeAllCustomSelects);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAllCustomSelects(); });

function buildCustomSelect(mountEl, selectId, options, placeholder, initialValue) {
  const wrap = document.createElement('div');
  wrap.className = 'custom-select';
  wrap.dataset.selectId = selectId;
  wrap.dataset.placeholder = placeholder;
  wrap.innerHTML = `
    <button type="button" class="custom-select-btn">
      <span class="custom-select-label">${escapeHtml(placeholder)}</span>
      <span class="custom-select-arrow">▾</span>
    </button>
    <div class="custom-select-list" hidden>
      <div class="custom-select-option" data-value="">${escapeHtml(placeholder)}</div>
      ${options.map(o => `<div class="custom-select-option" data-value="${escapeHtml(o)}">${escapeHtml(o)}</div>`).join('')}
    </div>
    <input type="hidden" id="${selectId}" value="">
  `;
  mountEl.appendChild(wrap);
  const btn = wrap.querySelector('.custom-select-btn');
  const list = wrap.querySelector('.custom-select-list');
  const label = wrap.querySelector('.custom-select-label');
  const input = wrap.querySelector('input[type=hidden]');
  function applyValue(val) { input.value = val; label.textContent = val || placeholder; wrap.classList.toggle('filled', !!val); }
  if (initialValue) applyValue(initialValue);
  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (wrap.classList.contains('locked')) return;
    const wasOpen = !list.hidden;
    closeAllCustomSelects();
    if (!wasOpen) {
      list.hidden = false;
      wrap.classList.add('open');
      list.querySelectorAll('.custom-select-option').forEach(o => o.classList.toggle('selected', !!input.value && o.dataset.value === input.value));
    }
  });
  list.querySelectorAll('.custom-select-option').forEach(opt => {
    opt.addEventListener('click', e => {
      e.stopPropagation();
      applyValue(opt.dataset.value);
      list.hidden = true;
      wrap.classList.remove('open');
    });
  });
  return wrap;
}

function resetCustomSelectById(selectId) {
  const input = document.getElementById(selectId);
  if (!input) return;
  const wrap = input.closest('.custom-select');
  if (!wrap) return;
  input.value = '';
  wrap.classList.remove('filled', 'open');
  const label = wrap.querySelector('.custom-select-label');
  if (label) label.textContent = wrap.dataset.placeholder || '— выбери —';
  const list = wrap.querySelector('.custom-select-list');
  if (list) list.hidden = true;
}

function setCustomSelectById(selectId, val) {
  const input = document.getElementById(selectId);
  if (!input) return;
  const wrap = input.closest('.custom-select');
  if (!wrap) return;
  input.value = val || '';
  const label = wrap.querySelector('.custom-select-label');
  const placeholder = wrap.dataset.placeholder || '— выбери —';
  if (label) label.textContent = val || placeholder;
  wrap.classList.toggle('filled', !!val);
  const list = wrap.querySelector('.custom-select-list');
  if (list) list.hidden = true;
  wrap.classList.remove('open');
}

buildCustomSelect(document.getElementById('wrap-nicknameWinner'), 'nicknameWinner', PARTICIPANTS, '— выбери участника —');
buildCustomSelect(document.getElementById('wrap-instigatorWinner'), 'instigatorWinner', PARTICIPANTS, '— выбери участника —');
buildCustomSelect(document.getElementById('wrap-pidorWinner'), 'pidorWinner', PARTICIPANTS, '— выбери участника —');

/* ============================================================
   ЭКРАНЫ
   ============================================================ */
function showScreen(name) {
  ['welcomeScreen', 'authScreen', 'finalScreen', 'app'].forEach(id => {
    document.getElementById(id).hidden = (id !== name);
  });
}

function showCurrentScreen() {
  if (!eventEnded) viewOnly = false;

  if (eventEnded && !isAdmin) {
    if (viewOnly) {
      showScreen('app');
      const cb = document.getElementById('cornerBtn');
      cb.textContent = '← Назад';
      cb.hidden = false;
      updateUserUI();
      renderApp();
    } else {
      showScreen('finalScreen');
      document.getElementById('finalScreenWinner').textContent = shulWinner || '—';
      const cb = document.getElementById('cornerBtn');
      cb.textContent = '👁 Посмотреть вкладки';
      cb.hidden = false;
    }
    return;
  }

  if (!currentUser && !isAdmin) {
    showScreen('authScreen');
    document.getElementById('cornerBtn').hidden = true;
    return;
  }

  showScreen('app');
  document.getElementById('cornerBtn').hidden = true;
  updateUserUI();
  renderApp();
}

/* ============================================================
   АВТОРИЗАЦИЯ ПО ИМЕНИ
   ============================================================ */
function updateUserUI() {
  const label = document.getElementById('userLabel');
  if (label) label.textContent = currentUser ? 'Вы: ' + currentUser : '';
  const changeBtn = document.getElementById('changeUserBtn');
  if (changeBtn) changeBtn.hidden = !currentUser;
}

document.getElementById('continueBtn').addEventListener('click', () => {
  if (!currentUser && !isAdmin && !eventEnded) {
    showScreen('authScreen');
  } else {
    showCurrentScreen();
  }
});

document.getElementById('authSubmitBtn').addEventListener('click', async () => {
  const name = document.getElementById('authNameInput').value.trim();
  const err = document.getElementById('authError');
  if (!name) { err.textContent = 'Введи имя'; return; }
  currentUser = name;
  localStorage.setItem('shul_user', name);
  err.textContent = '';
  await loadState();
  showCurrentScreen();
});

document.getElementById('changeUserBtn').addEventListener('click', async () => {
  const name = prompt('Введи новое имя:', currentUser || '');
  if (name === null) return;
  const trimmed = name.trim();
  if (!trimmed) { toast('Имя не может быть пустым'); return; }
  currentUser = trimmed;
  localStorage.setItem('shul_user', trimmed);
  updateUserUI();
  toast('Имя изменено на ' + trimmed);
  await loadState();
  if (document.getElementById('app').hidden === false) renderApp();
});

/* ============================================================
   ВКЛАДКИ
   ============================================================ */
const tabs = document.querySelectorAll('.tab');
const panels = {
  predictions: document.getElementById('panel-predictions'),
  nickname: document.getElementById('panel-nickname'),
  instigator: document.getElementById('panel-instigator'),
  pidor: document.getElementById('panel-pidor'),
  results: document.getElementById('panel-results')
};

function switchTab(name) {
  tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  Object.keys(panels).forEach(k => panels[k].hidden = k !== name);
  if (name === 'results') renderResultsPanel();
  if (name === 'predictions') renderPredictionsTab();
  if (name === 'nickname' || name === 'instigator' || name === 'pidor') renderNominationTabIfChanged(name);
}
tabs.forEach(tab => tab.addEventListener('click', () => switchTab(tab.dataset.tab)));

/* ============================================================
   ЗАГРУЗКА СОСТОЯНИЯ
   ============================================================ */
async function loadState() {
  const client = getSupabase();
  if (!client) { renderApp(); return; }
  try {
    const { data: ns, error: nsErr } = await client.from('nomination_state').select('*');
    if (nsErr) throw nsErr;
    Object.keys(nomStates).forEach(k => nomStates[k].unlockedUntil = null);
    resultsLevel = 0;
    eventEnded = false;
    (ns || []).forEach(row => {
      if (row.key in nomStates) {
        nomStates[row.key].unlockedUntil = row.unlocked_until ? new Date(row.unlocked_until).getTime() : null;
      }
      if (row.key === 'results') resultsLevel = row.level || 0;
      if (row.key === 'event_ended') eventEnded = !!row.unlocked;
    });

    userVotes.nickname = null; userVotes.instigator = null; userVotes.pidor = null;
    if (currentUser) {
      const { data: votes } = await client.from('special_votes').select('*').eq('voter_name', currentUser);
      (votes || []).forEach(v => {
        if (v.nomination_type in userVotes) userVotes[v.nomination_type] = v;
      });
    }

    userPredictions = null;
    if (currentUser) {
      const { data: preds } = await client.from('predictions').select('*').eq('user_name', currentUser);
      if (preds && preds.length) {
        userPredictions = {};
        preds.forEach(p => userPredictions[p.nomination_index] = p.predicted_name);
      }
    }

    try {
      const { data: sw } = await client.from('main_winners').select('winner_name').eq('nomination_index', SHUL_NOM_INDEX).maybeSingle();
      shulWinner = sw ? sw.winner_name : null;
    } catch (e) { shulWinner = null; }

  } catch (e) { console.error('Ошибка загрузки состояния:', e); }
}

/* ============================================================
   ДЕЙСТВИЯ С НОМИНАЦИЯМИ
   ============================================================ */
async function unlockNomination(key) {
  const client = getSupabase();
  if (!client) { toast('Supabase не настроен'); return; }
  try {
    const until = new Date(Date.now() + UNLOCK_DURATION_MS).toISOString();
    const { error } = await client.from('nomination_state')
      .update({ unlocked: true, unlocked_until: until, unlocked_at: new Date().toISOString() })
      .eq('key', key);
    if (error) throw error;
    toast('Открыто на 5 минут 🎉');
    await loadState();
    renderNominationTab(key);
  } catch (e) { console.error(e); toast('Ошибка: ' + e.message); }
}

async function setResultsLevel(level) {
  const client = getSupabase();
  if (!client) { toast('Supabase не настроен'); return; }
  try {
    const { error } = await client.from('nomination_state')
      .update({ level: level, unlocked_at: new Date().toISOString() })
      .eq('key', 'results');
    if (error) throw error;
    toast('Итоги: ' + (level === 1 ? 'только админ' : level === 2 ? 'спец. номинации' : 'все для всех'));
    await loadState();
    renderResultsPanel();
  } catch (e) { console.error(e); toast('Ошибка: ' + e.message); }
}

async function endEvent() {
  if (!isAdmin) { toast('Только для админа'); return; }
  const code = prompt('Конец мероприятия?\nПосле этого пользователи увидят только финальный экран.\nВведи код подтверждения:');
  if (code === null) return;
  if (normalizeCode(code) !== normalizeCode(END_EVENT_CODE)) { toast('Неверный код'); return; }
  const client = getSupabase();
  if (!client) { toast('Supabase не настроен'); return; }
  try {
    const { error } = await client.from('nomination_state')
      .update({ unlocked: true, unlocked_at: new Date().toISOString() })
      .eq('key', 'event_ended');
    if (error) throw error;
    toast('Мероприятие завершено 🏁');
    await loadState();
    showCurrentScreen();
  } catch (e) { console.error(e); toast('Ошибка: ' + e.message); }
}

function tryUnlock(key) {
  if (!isAdmin) { toast('Только админ может открыть'); return; }
  const input = document.getElementById('code-' + key);
  const errEl = document.getElementById('error-' + key);
  if (!input || !errEl) return;
  const code = normalizeCode(input.value);

  if (key === 'results') {
    if (RESULTS_CODES[code]) { errEl.textContent = ''; setResultsLevel(RESULTS_CODES[code]); return; }
    errEl.textContent = 'Неверный код';
    return;
  }

  if (code !== normalizeCode(NOM_CODES[key])) { errEl.textContent = 'Неверный код'; return; }
  errEl.textContent = '';
  unlockNomination(key);
}

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-unlock]');
  if (btn) { e.preventDefault(); tryUnlock(btn.dataset.unlock); return; }
  if (e.target.id === 'changeLevelBtn') {
    e.preventDefault();
    if (!isAdmin) return;
    const code = prompt('Новый код:\nZALUPA1 — только админ\nZALUPA2 — спец. номинации\nZALUPA3 — все итоги');
    if (!code) return;
    const c = normalizeCode(code);
    if (RESULTS_CODES[c]) setResultsLevel(RESULTS_CODES[c]);
    else toast('Неверный код');
  }
});

/* ============================================================
   РЕНДЕР ВКЛАДОК
   ============================================================ */
function isResultsVisibleToViewer() {
  if (eventEnded) return true;
  return isAdmin ? resultsLevel >= 1 : resultsLevel >= 2;
}

function renderTabs() {
  tabs.forEach((tab, i) => {
    const def = TAB_DEFS[i];
    if (!def) return;
    if (def.key === 'predictions') { tab.textContent = def.unlockedLabel; return; }
    if (def.key === 'results') {
      tab.textContent = isResultsVisibleToViewer() ? def.unlockedLabel : def.lockedLabel;
    } else {
      const active = nomStates[def.key].unlockedUntil && Date.now() < nomStates[def.key].unlockedUntil;
      tab.textContent = active ? def.unlockedLabel : def.lockedLabel;
    }
  });
}

function getNomState(key) {
  if (userVotes[key]) return 'voted';
  if (eventEnded) return 'ended';
  const s = nomStates[key] || {};
  const active = s.unlockedUntil && Date.now() < s.unlockedUntil;
  const expired = s.unlockedUntil && Date.now() >= s.unlockedUntil;
  if (isAdmin) {
    if (active) return 'active';
    return expired ? 'gate-expired' : 'gate-never';
  }
  if (active) return 'active';
  if (expired) return 'expired';
  return 'never';
}

function renderNominationTab(key) {
  const gate = document.getElementById('gate-' + key);
  const vote = document.getElementById('vote-' + key);
  const status = document.getElementById('status-' + key);
  const confirm = document.getElementById('confirm-' + key);
  gate.hidden = true; vote.hidden = true; status.hidden = true; confirm.hidden = true;

  const st = getNomState(key);
  tabStateCache[key] = st;

  if (st === 'voted') {
    const v = userVotes[key];
    let dataHtml = '';
    if (key === 'nickname') {
      dataHtml = `<div class="label">Победитель</div><div class="value">${escapeHtml(v.target_name)}</div><div class="label">Погоняло</div><div class="value">${escapeHtml(v.nickname || '—')}</div>`;
    } else {
      dataHtml = `<div class="label">Победитель</div><div class="value">${escapeHtml(v.target_name)}</div>`;
    }
    confirm.innerHTML = `<div class="confirm-box"><div class="icon">✅</div><h2>Голос засчитан</h2><p class="sub">Изменить выбор невозможно</p><div class="confirm-data">${dataHtml}</div></div>`;
    confirm.hidden = false;
    return;
  }

  if (st === 'ended') {
    status.innerHTML = `<div class="lock-icon">🏁</div><h3 class="placeholder">Мероприятие завершено</h3>`;
    status.hidden = false;
    return;
  }

  if (st === 'active') {
    vote.hidden = false;
    return;
  }

  if (st === 'expired') {
    status.innerHTML = `<div class="lock-icon">🔒</div><h3 class="placeholder">Голосование по данной номинации завершено</h3>`;
    status.hidden = false;
    return;
  }

  if (st === 'never') {
    status.innerHTML = `<div class="lock-icon">🔒</div><h3 class="placeholder">⏳ Дождитесь объявления номинации</h3>`;
    status.hidden = false;
    return;
  }

  if (st === 'gate-never' || st === 'gate-expired') {
    const expired = st === 'gate-expired';
    gate.innerHTML = `
      <div class="lock-icon">🔒</div>
      <h3>Номинация ${expired ? 'завершена' : 'закрыта'}</h3>
      <p>Введи код, чтобы ${expired ? 'переоткрыть' : 'открыть'} номинацию на 5 минут:<br><b>${escapeHtml(NOM_CODES[key])}</b></p>
      <div class="field"><input id="code-${key}" type="text" placeholder="Код..."></div>
      <button class="btn-primary" style="max-width:280px;margin:0 auto;" data-unlock="${key}" type="button">${expired ? 'Переоткрыть на 5 минут' : 'Открыть на 5 минут'}</button>
      <div class="error" id="error-${key}"></div>
    `;
    gate.hidden = false;
    return;
  }
}

function renderNominationTabIfChanged(key) {
  const st = getNomState(key);
  if (tabStateCache[key] !== st) {
    renderNominationTab(key);
  }
}

/* ============================================================
   ПРЕДСКАЗАНИЯ
   ============================================================ */
function buildPredictionsList() {
  if (predictionsBuilt) return;
  const container = document.getElementById('predictionsList');
  container.innerHTML = '';
  MAIN_NOMINATIONS.forEach((nom, idx) => {
    const row = document.createElement('div');
    row.className = 'field';
    row.innerHTML = `<label>${escapeHtml(nom)}</label><div id="wrap-pred-${idx}"></div>`;
    container.appendChild(row);
    buildCustomSelect(document.getElementById('wrap-pred-' + idx), 'pred-' + idx, PARTICIPANTS, '— выбери участника —');
  });
  predictionsBuilt = true;
}

function renderPredictionsTab() {
  buildPredictionsList();
  const note = document.getElementById('predictionsNote');
  const saveBtn = document.getElementById('savePredictionsBtn');
  const locked = !!(userPredictions && Object.keys(userPredictions).length > 0);
  const endedForUser = eventEnded && !isAdmin;

  MAIN_NOMINATIONS.forEach((_, idx) => {
    const val = locked ? (userPredictions[idx] || '') : '';
    setCustomSelectById('pred-' + idx, val);
    const wrap = document.querySelector(`[data-select-id="pred-${idx}"]`);
    if (wrap) wrap.classList.toggle('locked', locked || endedForUser);
  });

  if (locked) {
    note.textContent = '✅ Предсказания уже сохранены. Изменить нельзя.';
    note.hidden = false;
    saveBtn.hidden = true;
  } else if (endedForUser) {
    note.textContent = '🏁 Мероприятие завершено. Предсказания не заполнены.';
    note.hidden = false;
    saveBtn.hidden = true;
  } else {
    note.hidden = true;
    saveBtn.hidden = false;
  }
}

document.getElementById('savePredictionsBtn').addEventListener('click', async () => {
  if (!currentUser) { toast('Войди по имени'); return; }
  if (userPredictions && Object.keys(userPredictions).length > 0) { toast('Ты уже отправлял предсказания'); return; }
  if (eventEnded && !isAdmin) { toast('Мероприятие завершено'); return; }
  const client = getSupabase();
  if (!client) { toast('Supabase не настроен'); return; }

  const rows = [];
  MAIN_NOMINATIONS.forEach((_, idx) => {
    const input = document.getElementById('pred-' + idx);
    const val = input ? input.value : '';
    if (val) rows.push({ user_name: currentUser, nomination_index: idx, predicted_name: val });
  });
  if (!rows.length) { toast('Выбери хотя бы одно предсказание'); return; }

  try {
    const { error } = await client.from('predictions').insert(rows);
    if (error) throw error;
    userPredictions = {};
    rows.forEach(r => userPredictions[r.nomination_index] = r.predicted_name);
    toast('Предсказания сохранены 🔮');
    renderPredictionsTab();
  } catch (e) { toast('Ошибка: ' + e.message); }
});

/* ============================================================
   ОТПРАВКА ГОЛОСОВ
   ============================================================ */
async function submitVote(type, voter, winner, nickname) {
  if (!voter) { toast('Войди по имени'); return; }
  if (eventEnded) { toast('Мероприятие завершено'); return; }
  if (!winner) { toast('Выбери победителя ✍️'); return; }
  if (userVotes[type]) { toast('Ты уже голосовал в этой номинации'); return; }

  const client = getSupabase();
  if (!client) { toast('Supabase не настроен'); return; }

  const payload = { nomination_type: type, voter_name: voter, target_name: winner, nickname: nickname || null };
  try {
    const res = await client.from('special_votes').insert([payload]);
    if (res.error) throw res.error;
    userVotes[type] = payload;
    toast('🎉 Голос засчитан!');
    renderNominationTab(type);
    renderTabs();
  } catch (e) { toast('Ошибка: ' + e.message); }
}

document.getElementById('submitNickname').addEventListener('click', () => {
  const winner = document.getElementById('nicknameWinner').value;
  const nick = document.getElementById('nicknameText').value.trim();
  if (!nick) { toast('Напиши погоняло! 🏷️'); return; }
  submitVote('nickname', currentUser, winner, nick);
  resetCustomSelectById('nicknameWinner');
  document.getElementById('nicknameText').value = '';
});
document.getElementById('submitInstigator').addEventListener('click', () => {
  const winner = document.getElementById('instigatorWinner').value;
  submitVote('instigator', currentUser, winner, null);
  resetCustomSelectById('instigatorWinner');
});
document.getElementById('submitPidor').addEventListener('click', () => {
  const winner = document.getElementById('pidorWinner').value;
  submitVote('pidor', currentUser, winner, null);
  resetCustomSelectById('pidorWinner');
});

/* ============================================================
   АДМИН
   ============================================================ */
async function checkAdmin() {
  const client = getSupabase();
  if (!client) { renderApp(); return; }
  try {
    const { data: { session } } = await client.auth.getSession();
    isAdmin = !!(session && session.user);
  } catch (e) { isAdmin = false; }
  updateAdminUI();
}

function updateAdminUI() {
  const badge = document.getElementById('adminBadge');
  if (badge) badge.hidden = !isAdmin;
  const loginBtn = document.getElementById('loginBtn');
  if (loginBtn) loginBtn.textContent = isAdmin ? '✅ Админ' : '🔐 Войти как админ';
  const resetBtn = document.getElementById('resetAccessBtn');
  if (resetBtn) resetBtn.hidden = !isAdmin;
  const resetProgressBtn = document.getElementById('resetProgressBtn');
  if (resetProgressBtn) resetProgressBtn.hidden = !isAdmin;
  const endEventBtn = document.getElementById('endEventBtn');
  if (endEventBtn) endEventBtn.hidden = !isAdmin;
}

document.getElementById('loginBtn').addEventListener('click', async () => {
  const client = getSupabase();
  if (!client) { toast('Supabase не настроен'); return; }
  if (isAdmin) {
    await client.auth.signOut();
    isAdmin = false; updateAdminUI(); await loadState(); showCurrentScreen();
    toast('Вы вышли');
    return;
  }
  const email = prompt('Email администратора:');
  if (!email) return;
  const password = prompt('Пароль:');
  if (!password) return;
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) { toast('Ошибка входа: ' + error.message); return; }
  isAdmin = true; updateAdminUI(); await loadState();
  showCurrentScreen();
  toast('Вы вошли как админ 🔓');
});

document.getElementById('resetAccessBtn').addEventListener('click', async () => {
  if (!isAdmin) { toast('Только для админа'); return; }
  const code = prompt('Выйти из админа?\nВведи код подтверждения:');
  if (code === null) return;
  if (normalizeCode(code) !== RESET_CONFIRM_CODE) { toast('Неверный код'); return; }
  const client = getSupabase();
  if (client && isAdmin) { try { await client.auth.signOut(); } catch (e) {} }
  isAdmin = false; updateAdminUI(); showCurrentScreen();
  toast('Вы вышли из админа');
});

document.getElementById('resetProgressBtn').addEventListener('click', async () => {
  if (!isAdmin) { toast('Только для админа'); return; }
  const code = prompt('Сброс удалит ВСЕ голоса, предсказания, выборы, таймеры и закроет все вкладки.\nВведи код подтверждения:');
  if (code === null) return;
  if (normalizeCode(code) !== RESET_CONFIRM_CODE) { toast('Неверный код'); return; }
  const client = getSupabase();
  if (!client) { toast('Supabase не настроен'); return; }
  try {
    await client.from('special_votes').delete().gte('id', 0);
    await client.from('main_winners').delete().gte('nomination_index', 0);
    await client.from('predictions').delete().gte('id', 0);
    await client.from('nomination_state')
      .update({ unlocked: false, level: 0, unlocked_at: null, unlocked_until: null })
      .neq('key', '');
    toast('Всё сброшено 🧹');
    viewOnly = false;
    await loadState();
    showCurrentScreen();
  } catch (e) { console.error(e); toast('Ошибка: ' + e.message); }
});

document.getElementById('endEventBtn').addEventListener('click', endEvent);

/* ============================================================
   ИТОГИ
   ============================================================ */
function renderResultsPanel() {
  const gate = document.getElementById('gate-results');
  const content = document.getElementById('resultsContent');
  const adminBar = document.getElementById('adminResultsBar');
  const specialTitle = document.getElementById('specialSectionTitle');
  const specialList = document.getElementById('specialResultsList');
  const mainTitle = document.getElementById('mainSectionTitle');
  const mainList = document.getElementById('mainResultsList');
  const predSummary = document.getElementById('predictionSummary');
  const leaderTitle = document.getElementById('leaderboardTitle');
  const leaderList = document.getElementById('predictionsLeaderboard');

  let showMain = false, showSpecial = false, showGate = false;

  if (eventEnded) {
    showMain = true; showSpecial = true;
  } else if (isAdmin) {
    if (resultsLevel >= 1) { showMain = true; showSpecial = true; }
    else { showGate = true; }
  } else {
    if (resultsLevel >= 3) { showMain = true; showSpecial = true; }
    else if (resultsLevel >= 2) { showSpecial = true; }
    else { showGate = true; }
  }

  if (showGate) {
    if (isAdmin) {
      gate.innerHTML = `
        <div class="lock-icon">🔒</div>
        <h3>Итоги закрыты</h3>
        <p>Введи код, чтобы открыть итоги:<br>
        <b>ZALUPA1</b> — только админ,<br>
        <b>ZALUPA2</b> — спец. номинации,<br>
        <b>ZALUPA3</b> — все итоги для всех</p>
        <div class="field"><input id="code-results" type="text" placeholder="Код..."></div>
        <button class="btn-primary" style="max-width:260px;margin:0 auto;" data-unlock="results" type="button">Открыть</button>
        <div class="error" id="error-results"></div>
      `;
    } else {
      gate.innerHTML = `<div class="lock-icon">🔒</div><h3 class="placeholder">⏳ Дождитесь конца мероприятия</h3>`;
    }
    gate.hidden = false;
    content.hidden = true;
    return;
  }

  gate.hidden = true;
  content.hidden = false;

  adminBar.hidden = !isAdmin;
  if (isAdmin) {
    document.getElementById('resultsLevelText').textContent =
      resultsLevel === 1 ? 'только админ' :
      resultsLevel === 2 ? 'спец. номинации для всех' :
      resultsLevel === 3 ? 'все итоги для всех' :
      'закрыто (кроме админа)';
  }

  const adminBadge = document.getElementById('adminBadge');
  if (adminBadge) adminBadge.hidden = !isAdmin;

  specialTitle.hidden = !showSpecial;
  specialList.hidden = !showSpecial;
  mainTitle.hidden = !showMain;
  mainList.hidden = !showMain;
  predSummary.hidden = true;
  leaderTitle.hidden = !showMain;
  leaderList.hidden = !showMain;

  if (showSpecial) loadSpecialResults();
  if (showMain) { renderMainResults(); renderPredictionsLeaderboard(); }
}

async function renderMainResults() {
  const container = document.getElementById('mainResultsList');
  const summaryEl = document.getElementById('predictionSummary');
  container.innerHTML = '<p style="color:#8b8b9e;">Загрузка...</p>';
  summaryEl.hidden = true;
  const client = getSupabase();
  if (!client) { container.innerHTML = '<p style="color:#f87171;">Supabase не настроен</p>'; return; }

  let winners = {};
  let preds = {};
  try {
    const winnersRes = await client.from('main_winners').select('*');
    if (winnersRes.error) throw winnersRes.error;
    (winnersRes.data || []).forEach(r => winners[r.nomination_index] = r.winner_name);
    if (currentUser) {
      const predsRes = await client.from('predictions').select('*').eq('user_name', currentUser);
      if (!predsRes.error) (predsRes.data || []).forEach(r => preds[r.nomination_index] = r.predicted_name);
    }
  } catch (e) { console.error(e); }

  container.innerHTML = '';
  MAIN_NOMINATIONS.forEach((nom, idx) => {
    const saved = winners[idx] || '';
    const pred = preds[idx] || '';

    let predCls = 'pred-badge pred-empty';
    let predText = '—';
    let predTitle = 'Нет предсказания';
    if (pred) {
      if (!saved) { predCls = 'pred-badge pred-pending'; }
      else if (pred === saved) { predCls = 'pred-badge pred-correct'; }
      else { predCls = 'pred-badge pred-wrong'; }
      predText = '🔮 ' + pred;
      predTitle = 'Твоё предсказание: ' + pred;
    }
    const predBadge = `<span class="${predCls}" title="${escapeHtml(predTitle)}">${escapeHtml(predText)}</span>`;
    const rightGroup = '<div class="right-group">' + predBadge + '<span class="count">' + (saved ? escapeHtml(saved) : '—') + '</span></div>';

    const row = document.createElement('div');
    row.className = 'result-row';
    row.innerHTML = '<div class="res-person"><div class="name">' + escapeHtml(nom) + '</div></div>' + rightGroup;
    container.appendChild(row);

    if (isAdmin) {
      const edit = document.createElement('div');
      edit.className = 'admin-edit';
      buildCustomSelect(edit, 'main-edit-' + idx, PARTICIPANTS, '— выбрать —', saved);
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.textContent = 'Сохранить';
      saveBtn.dataset.saveMain = idx;
      edit.appendChild(saveBtn);
      container.appendChild(edit);
    }
  });

  if (currentUser) {
    let total = 0, correct = 0;
    MAIN_NOMINATIONS.forEach((_, idx) => {
      const pred = preds[idx];
      const actual = winners[idx];
      if (pred && actual) { total++; if (pred === actual) correct++; }
    });
    if (total > 0) {
      const pct = Math.round(correct / total * 100);
      summaryEl.hidden = false;
      summaryEl.innerHTML = `🔮 ${escapeHtml(currentUser)}, ты угадал <b>${correct}</b> из <b>${total}</b> — <b>${pct}%</b>`;
    }
  }

  if (isAdmin) {
    container.querySelectorAll('[data-save-main]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = btn.dataset.saveMain;
        const winner = document.getElementById('main-edit-' + idx).value;
        if (!winner) { toast('Выбери победителя'); return; }
        const { error } = await getSupabase().from('main_winners').upsert({ nomination_index: Number(idx), winner_name: winner }, { onConflict: 'nomination_index' });
        if (error) { toast('Ошибка: ' + error.message); return; }
        toast('Сохранено ✅');
        if (Number(idx) === SHUL_NOM_INDEX) {
          shulWinner = winner;
          if (!document.getElementById('finalScreen').hidden) {
            document.getElementById('finalScreenWinner').textContent = winner;
          }
        }
        renderMainResults();
      });
    });
  }
}

async function loadSpecialResults() {
  const container = document.getElementById('specialResultsList');
  container.innerHTML = '<p style="color:#8b8b9e;">Загрузка...</p>';
  const client = getSupabase();
  if (!client) { container.innerHTML = '<p style="color:#f87171;">Supabase не настроен</p>'; return; }

  const types = [
    { key: 'nickname', label: '🏷️ Погоняло года' },
    { key: 'instigator', label: '🔥 Подстрекатель года' },
    { key: 'pidor', label: '💀 ПИДОРАС года' }
  ];
  let allRows = [];
  try {
    const { data, error } = await client.from('special_votes').select('*');
    if (error) throw error;
    allRows = data || [];
  } catch (e) {
    console.error(e);
    container.innerHTML = '<p style="color:#f87171;">Ошибка загрузки</p>';
    return;
  }

  container.innerHTML = '';
  for (const t of types) {
    const data = allRows.filter(r => r.nomination_type === t.key);
    const block = document.createElement('div');
    block.style.marginBottom = '24px';
    block.innerHTML = '<h3 style="font-size:16px;margin-bottom:10px;color:#c9c9dd;">' + t.label + '</h3>';

    if (!data.length) {
      block.innerHTML += '<p style="color:#55556a;font-size:14px;">Пока нет голосов</p>';
      container.appendChild(block);
      continue;
    }

    const people = {};
    data.forEach(r => {
      if (!people[r.target_name]) people[r.target_name] = { count: 0, nicknames: [] };
      people[r.target_name].count++;
      if (t.key === 'nickname' && r.nickname) people[r.target_name].nicknames.push(r.nickname);
    });

    const sorted = Object.entries(people).sort((a, b) => b[1].count - a[1].count);
    const max = sorted[0][1].count;

    const list = document.createElement('div');
    list.className = 'results-list';
    sorted.forEach(([name, info], i) => {
      const row = document.createElement('div');
      row.className = 'result-row' + (info.count === max ? ' leader' : '');
      let nickHtml = '';
      if (t.key === 'nickname' && info.nicknames.length) {
        nickHtml = '<div class="nicknames">' + info.nicknames.map(n => '<span class="nick-chip">' + escapeHtml(n) + '</span>').join('') + '</div>';
      }
      row.innerHTML = '<span class="place">' + (i + 1) + '</span>' +
        '<div class="res-person"><div class="name">' + escapeHtml(name) + '</div>' + nickHtml + '</div>' +
        '<span class="count">' + info.count + '</span>';
      list.appendChild(row);
    });
    block.appendChild(list);
    container.appendChild(block);
  }
}

async function renderPredictionsLeaderboard() {
  const container = document.getElementById('predictionsLeaderboard');
  container.innerHTML = '<p style="color:#8b8b9e;">Загрузка...</p>';
  const client = getSupabase();
  if (!client) { container.innerHTML = '<p style="color:#f87171;">Supabase не настроен</p>'; return; }

  let allPreds = [];
  let winners = {};
  try {
    const predRes = await client.from('predictions').select('*');
    if (predRes.error) throw predRes.error;
    allPreds = predRes.data || [];
    const winRes = await client.from('main_winners').select('*');
    if (winRes.error) throw winRes.error;
    (winRes.data || []).forEach(r => winners[r.nomination_index] = r.winner_name);
  } catch (e) {
    container.innerHTML = '<p style="color:#f87171;">Ошибка загрузки</p>';
    return;
  }

  const byUser = {};
  allPreds.forEach(p => {
    if (!byUser[p.user_name]) byUser[p.user_name] = { predictions: {}, correct: 0, total: 0 };
    byUser[p.user_name].predictions[p.nomination_index] = p.predicted_name;
  });

  Object.entries(byUser).forEach(([userName, data]) => {
    Object.entries(data.predictions).forEach(([idx, pred]) => {
      const actual = winners[idx];
      if (actual) {
        data.total++;
        if (pred === actual) data.correct++;
      }
    });
  });

  const sorted = Object.entries(byUser).sort((a, b) => {
    const diff = b[1].correct - a[1].correct;
    if (diff !== 0) return diff;
    const pctA = a[1].total ? a[1].correct / a[1].total : 0;
    const pctB = b[1].total ? b[1].correct / b[1].total : 0;
    return pctB - pctA;
  });

  if (!sorted.length) {
    container.innerHTML = '<p style="color:#55556a;font-size:14px;">Пока никто не сделал предсказаний</p>';
    return;
  }

  container.innerHTML = '';
  sorted.forEach(([userName, data], i) => {
    const pct = data.total ? Math.round(data.correct / data.total * 100) : 0;
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';
    const isMe = userName === currentUser;
    const row = document.createElement('div');
    row.className = 'result-row' + (i === 0 ? ' leader' : '') + (isMe ? ' me' : '');
    row.innerHTML = `
      <span class="place">${medal || (i + 1)}</span>
      <div class="res-person"><div class="name">${escapeHtml(userName)}${isMe ? ' (ты)' : ''}</div></div>
      <span class="count">${data.correct} / ${data.total} <span style="font-size:11px;color:#8b8b9e;">(${pct}%)</span></span>
    `;
    container.appendChild(row);
  });
}

/* ============================================================
   ГЛАВНЫЙ РЕНДЕР
   ============================================================ */
function renderApp() {
  renderTabs();
  ['nickname', 'instigator', 'pidor'].forEach(renderNominationTab);
  renderPredictionsTab();
  renderResultsPanel();
}

/* ============================================================
   КНОПКА В УГЛУ
   ============================================================ */
document.getElementById('cornerBtn').addEventListener('click', () => {
  if (eventEnded && !isAdmin && !viewOnly) {
    viewOnly = true;
    if (currentUser) {
      showScreen('app');
      document.getElementById('cornerBtn').textContent = '← Назад';
      document.getElementById('cornerBtn').hidden = false;
      updateUserUI();
      renderApp();
    } else {
      showScreen('authScreen');
    }
  } else if (viewOnly) {
    viewOnly = false;
    showScreen('finalScreen');
    document.getElementById('finalScreenWinner').textContent = shulWinner || '—';
    document.getElementById('cornerBtn').textContent = '👁 Посмотреть вкладки';
  }
});

/* ============================================================
   REALTIME
   ============================================================ */
function initRealtime() {
  const client = getSupabase(); if (!client) return;
  try {
    client.channel('special-votes-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'special_votes' }, () => {
        if (!panels.results.hidden) loadSpecialResults();
      }).subscribe();
    client.channel('main-winners-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'main_winners' }, async () => {
        try {
          const { data: sw } = await client.from('main_winners').select('winner_name').eq('nomination_index', SHUL_NOM_INDEX).maybeSingle();
          shulWinner = sw ? sw.winner_name : null;
        } catch (e) {}
        if (!document.getElementById('finalScreen').hidden) {
          document.getElementById('finalScreenWinner').textContent = shulWinner || '—';
        }
        if (!panels.results.hidden) { renderMainResults(); renderPredictionsLeaderboard(); }
      }).subscribe();
    client.channel('predictions-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'predictions' }, () => {
        if (!panels.results.hidden) { renderMainResults(); renderPredictionsLeaderboard(); }
      }).subscribe();
    client.channel('state-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'nomination_state' }, async () => {
        await loadState();
        const current = ['welcomeScreen', 'authScreen', 'finalScreen', 'app']
          .find(id => !document.getElementById(id).hidden);
        if (current !== 'welcomeScreen' && current !== 'authScreen') {
          showCurrentScreen();
        } else {
          renderApp();
        }
      }).subscribe();
  } catch (e) { console.warn(e); }
}

function updateStatusBadge() {
  const badge = document.getElementById('statusBadge');
  if (getSupabase()) { badge.className = 'status-badge online'; badge.textContent = '🟢 Онлайн — голоса общие'; }
  else { badge.className = 'status-badge offline'; badge.textContent = '🟡 Оффлайн — голоса только у тебя'; }
}

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
   ============================================================ */
async function init() {
  console.log('%cSHUL 2026 v5.0 loaded', 'color:#a78bfa;font-weight:bold;');
  updateStatusBadge();
  updateUserUI();
  await loadState();
  await checkAdmin();

  if (eventEnded) {
    if (isAdmin) {
      showScreen('app');
      updateUserUI();
      renderApp();
    } else {
      showCurrentScreen();
    }
  }

  initRealtime();

  setInterval(() => {
    ['nickname', 'instigator', 'pidor'].forEach(renderNominationTabIfChanged);
  }, 5000);
}

init();