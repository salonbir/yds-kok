const STATUS = { draft: 'Bekliyor', inReview: 'Sorunlu', published: 'Onaylı' };
const ICON = { draft: '○', inReview: '!', published: '✓' };
const POS = { noun: 'isim', verb: 'fiil', adjective: 'sıfat', adverb: 'zarf' };
const ACTION = { edited: 'düzenledi', approved: 'onayladı', flagged: 'sorunlu işaretledi', reopened: 'onayı kaldırdı' };
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const FILTERS = {
  all: ['Tüm kelimeler', () => true],
  draft: ['Bekleyenler', (w) => w.status === 'draft'],
  inReview: ['Sorunlular', (w) => w.status === 'inReview'],
  estimate: ['Seviyesi tahmin olanlar', (w) => w.levelSource === 'estimate' && w.status !== 'published'],
};

const app = document.getElementById('app');
const state = { name: '', roots: [], root: null, items: [], key: null, filter: 'all', dirty: false, busy: false };
let form = null; // The open word's fields: { read(), validate() }

// Text always goes in as text, never as HTML.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (name in el && typeof value !== 'string') el[name] = value;
    else if (name === 'value') el.value = value;
    else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

class ApiError extends Error {
  constructor(status, messages) { super(messages.join('\n')); this.status = status; }
}

async function api(method, path, body) {
  let response;
  try {
    response = await fetch(`api/${path}`, {
      method, headers: body && { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, ['Sunucuya ulaşılamadı. İnternetinizi kontrol edip yeniden deneyin.']);
  }
  if (response.ok) return response.status === 204 || !response.headers.get('content-type') ? null : response.json();
  const data = await response.json().catch(() => null);
  throw new ApiError(response.status, data?.messages ?? ['Beklenmeyen bir hata oldu. Değişikliğiniz kaydedilmedi.']);
}

let toastTimer;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3500);
}

/** Resolves to the pressed button's value, or null if closed. */
function ask(title, text, buttons, noteLabel) {
  return new Promise((resolve) => {
    const note = noteLabel && h('textarea', { required: true, maxLength: 1000, rows: 3 });
    const dialog = h('dialog', { 'aria-labelledby': 'dialog-title', onclose: () => {
      dialog.remove();
      resolve(dialog.returnValue ? { choice: dialog.returnValue, note: note?.value } : null);
    } }, h('form', { method: 'dialog' },
      h('h2', { id: 'dialog-title' }, title), text && h('p', {}, text),
      note && h('label', { class: 'field' }, noteLabel, note),
      h('div', { class: 'buttons' },
        h('button', { class: 'btn quiet', type: 'button', onclick: () => dialog.close() }, 'Vazgeç'),
        buttons.map(([value, label, kind]) => h('button', { class: `btn ${kind}`, value }, label)))));
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Runs one server action at a time and shows what went wrong. Returns false if it failed. */
async function run(action) {
  if (state.busy) return false;
  state.busy = true;
  updateActions();
  try {
    await action();
    return true;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 401) {
      showLogin('Oturumunuz kapandı. Yeniden giriş yapın.');
    } else if (error.status === 409) {
      const answer = await ask('Kelime değişmiş', `${error.message} Yeni hâlini açarsanız buradaki değişiklikleriniz silinir.`, [['reload', 'Yeni hâlini aç', 'primary']]);
      if (answer) {
        state.dirty = false;
        state.items = await api('GET', `roots/${state.root}/words`);
        render();
      }
    } else {
      toast(error.message);
    }
    return false;
  } finally {
    state.busy = false;
    updateActions();
  }
}

// ---------- Login ----------

function showLogin(message) {
  state.dirty = false;
  const input = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
  const error = h('p', { role: 'alert' }, message ?? '');
  const submit = h('button', { class: 'btn primary' }, 'Giriş yap');
  app.replaceChildren(h('div', { class: 'login' }, h('form', { class: 'card', onsubmit: async (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    submit.textContent = 'Giriş yapılıyor…';
    try {
      await api('POST', 'login', { key: input.value });
      await start();
    } catch (e) {
      error.textContent = e.status === 401 ? 'Bu anahtar geçerli değil. Baştan sona kopyaladığınızdan emin olun.'
        : e.status === 429 ? 'Çok fazla deneme yapıldı. Beş dakika sonra yeniden deneyin.' : e.message;
      input.select();
      submit.disabled = false;
      submit.textContent = 'Giriş yap';
    }
  } },
  h('mark', {}, 'kök'), h('h1', {}, 'İçerik paneli'),
  h('p', { class: 'soft' }, 'Kelimeleri kontrol etmek için size verilen erişim anahtarıyla girin.'),
  h('label', { class: 'field' }, 'Erişim anahtarı', input), error,
  submit)));
  input.focus();
}

// ---------- Navigation ----------

const current = () => state.items.find((item) => item.word.key === state.key);
const shown = () => state.items.filter((item) => FILTERS[state.filter][1](item.word) || item.word.key === state.key);

async function canLeave() {
  if (!state.dirty) return true;
  const answer = await ask('Kaydedilmemiş değişiklik var', `“${current().word.lemma}” kelimesindeki değişiklikler kaydedilsin mi?`,
    [['drop', 'Kaydetme', 'danger'], ['save', 'Kaydet', 'primary']]);
  if (!answer) return false;
  if (answer.choice === 'save') return save();
  state.dirty = false;
  return true;
}

async function openRoot(key, wordKey) {
  if (!await canLeave()) return;
  await run(async () => {
    state.items = await api('GET', `roots/${key}/words`);
    state.root = key;
    const first = state.items.find((i) => i.word.key === wordKey) ?? state.items.find((i) => i.word.status !== 'published') ?? state.items[0];
    state.key = first?.word.key ?? null;
    render();
  });
}

async function openWord(key) {
  if (key === state.key) return closeMenu();
  if (!await canLeave()) return;
  state.key = key;
  render();
}

const closeMenu = () => document.querySelector('nav')?.classList.remove('open');

async function refreshRoots() { state.roots = await api('GET', 'roots'); }

/** After approving, goes to the next word of this root that still needs a decision. */
async function goToNext() {
  const at = state.items.findIndex((i) => i.word.key === state.key);
  const waiting = (i) => i.word.status === 'draft';
  const next = state.items.slice(at + 1).find(waiting) ?? state.items.find(waiting);
  if (next) {
    state.key = next.word.key;
    return render();
  }
  render();
  toast('Bu kökte bekleyen kelime kalmadı.');
}

// ---------- Actions ----------

function replaceItem(item) {
  state.items = state.items.map((i) => (i.word.key === item.word.key ? item : i));
}

async function save() {
  if (!form.validate()) return false;
  return run(async () => {
    replaceItem(await api('PUT', `words/${state.key}`, { version: current().version, ...form.read() }));
    state.dirty = false;
    toast('Kaydedildi.');
    render();
  });
}

async function setStatus(status, note) {
  return run(async () => {
    replaceItem(await api('PUT', `words/${state.key}/status`, { version: current().version, status, note }));
    await refreshRoots();
  });
}

async function approve() {
  if (state.busy || !form.validate() || (state.dirty && !await save())) return;
  const { lemma } = current().word;
  if (await setStatus('published')) {
    toast(`“${lemma}” onaylandı.`);
    await goToNext();
  }
}

async function flag() {
  if (state.dirty && !await canLeave()) return;
  const answer = await ask('Sorunu yaz', 'Kelime sorunlu olarak işaretlenir ve kullanıcılara gösterilmez.', [['flag', 'Sorunlu işaretle', 'danger']], 'Sorun ne?');
  if (answer && await setStatus('inReview', answer.note)) {
    toast('Sorunlu olarak işaretlendi.');
    await goToNext();
  }
}

async function reopen() {
  if (await setStatus('draft')) {
    toast('Onay kaldırıldı.');
    render();
  }
}

async function publishRoot(root, published) {
  const answer = await ask(published ? `“${root.form}” yayınlansın mı?` : `“${root.form}” yayından kalksın mı?`,
    published ? `${root.total} kelimenin tamamı kullanıcılara açılır.` : 'Kullanıcılar bu kökü artık göremez. İlerlemeleri silinmez.',
    [['yes', published ? 'Yayınla' : 'Yayından kaldır', published ? 'primary' : 'danger']]);
  if (answer && await run(async () => {
    await api('PUT', `roots/${root.key}/published`, { published });
    await refreshRoots();
  })) {
    toast(published ? 'Kök yayında.' : 'Kök yayından kaldırıldı.');
    render();
  }
}

// ---------- Drawing ----------

function render() {
  const openNow = document.querySelector('nav')?.scrollTop ?? 0;
  const approved = state.roots.reduce((sum, r) => sum + r.approved, 0);
  const total = state.roots.reduce((sum, r) => sum + r.total, 0);
  app.replaceChildren(
    h('header', { class: 'top' },
      h('button', { class: 'btn quiet menu', onclick: () => document.querySelector('nav').classList.toggle('open') }, 'Kelimeler'),
      h('mark', {}, 'kök'), h('span', { class: 'grow' }),
      h('progress', { max: total, value: approved, 'aria-label': 'Onaylanan kelimeler' }),
      h('span', { class: 'soft' }, `${approved} / ${total} onaylı`),
      h('span', { class: 'who' }, state.name),
      h('button', { class: 'btn quiet', onclick: async () => { if (await canLeave() && await run(() => api('POST', 'logout'))) showLogin(); } }, 'Çıkış')),
    h('div', { class: 'layout' }, sidebar(), h('main', {}, current() ? editor(current()) : h('p', {}, 'Bu kökte kelime yok.'))));
  document.querySelector('nav').scrollTop = openNow;
  document.querySelector('.word[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
  window.scrollTo(0, 0);
  updateActions();
}

function sidebar() {
  return h('nav', { 'aria-label': 'Kökler ve kelimeler' },
    h('label', {}, 'Göster', h('select', { onchange: (e) => { state.filter = e.target.value; document.querySelector('nav').replaceWith(sidebar()); } },
      Object.entries(FILTERS).map(([key, [label]]) => h('option', { value: key, selected: state.filter === key }, label)))),
    h('ul', {}, state.roots.map((root) => {
      const open = root.key === state.root;
      const words = open ? shown() : [];
      return h('li', { class: 'root' },
        h('button', { 'aria-expanded': String(open), onclick: () => open || openRoot(root.key) },
          h('strong', {}, root.form), h('span', { class: 'soft' }, `${root.approved} / ${root.total}`),
          h('span', { class: 'soft' }, root.status === 'published' ? 'Yayında' : root.meaningTr),
          root.flagged > 0 && h('span', { class: 'tag inReview' }, `${root.flagged} sorunlu`),
          h('progress', { max: root.total, value: root.approved, 'aria-hidden': 'true' })),
        open && h('ul', {}, words.map(({ word }) => h('li', {},
          h('button', { class: 'word', 'aria-current': String(word.key === state.key), onclick: () => openWord(word.key) },
            h('span', { class: `dot ${word.status}`, title: STATUS[word.status], role: 'img', 'aria-label': STATUS[word.status] }, ICON[word.status]),
            h('span', { class: 'en', lang: 'en' }, word.lemma), h('small', {}, word.level + (word.levelSource === 'estimate' ? '?' : '')))))));
    })));
}

function lemma(word) {
  const at = word.lemma.toLowerCase().indexOf(word.highlight.toLowerCase());
  const end = at + word.highlight.length;
  return h('h1', { lang: 'en' }, word.lemma.slice(0, at), h('mark', {}, word.lemma.slice(at, end)), word.lemma.slice(end));
}

function editor({ word }) {
  const root = state.roots.find((r) => r.key === state.root);
  const changed = (event) => {
    event?.target.removeAttribute('aria-invalid');
    state.dirty = true;
    updateActions();
  };
  const text = (value, props = {}) => h('textarea', { rows: 1, oninput: changed, ...props, value: value ?? '' });
  const field = (label, control) => h('label', { class: 'field' }, label, control);

  const level = h('select', { onchange: changed }, LEVELS.map((l) => h('option', { value: l, selected: l === word.level }, l)));
  const formation = text(word.formationTr);
  const literal = text(word.literalTr);

  const meanings = h('fieldset', {}, h('legend', {}, 'Anlamlar (en yaygın olan ilk sırada)'));
  const addMeaning = (value = '') => {
    const row = h('div', { class: 'list-row' },
      h('input', { value, 'aria-label': 'Anlam', oninput: changed }),
      h('button', { class: 'btn quiet', type: 'button', 'aria-label': 'Bu anlamı sil', onclick: () => { row.remove(); changed(); } }, 'Sil'));
    meanings.insertBefore(row, more);
    return row;
  };
  const more = h('button', { class: 'btn quiet', type: 'button', onclick: () => addMeaning().querySelector('input').focus() }, '+ Anlam ekle');
  meanings.append(more);
  word.meaningsTr.forEach((m) => addMeaning(m));

  const examples = word.examples.map((x) => ({ en: text(x.en, { class: 'en', lang: 'en' }), tr: text(x.tr) }));
  const questions = word.questions.map((q) => ({
    key: q.key, prompt: text(q.prompt, { class: 'en', lang: 'en' }), explanation: text(q.explanationTr),
    options: q.options.map((o) => ({
      radio: h('input', { type: 'radio', name: q.key, checked: o === q.answer, 'aria-label': 'Doğru cevap bu', onchange: () => changed() }),
      input: h('input', { class: 'en', lang: 'en', value: o, 'aria-label': 'Şık', oninput: changed }),
    })),
  }));

  form = {
    read: () => ({
      level: level.value, formationTr: formation.value, literalTr: literal.value || null,
      meaningsTr: [...meanings.querySelectorAll('input')].map((i) => i.value),
      examples: examples.map((x) => ({ en: x.en.value, tr: x.tr.value })),
      questions: questions.map((q) => ({
        key: q.key, prompt: q.prompt.value, options: q.options.map((o) => o.input.value),
        answer: q.options.find((o) => o.radio.checked).input.value, explanationTr: q.explanation.value,
      })),
    }),
    /** The common mistakes, explained in place. The server checks everything again. */
    validate() {
      const problems = [];
      const check = (control, bad, message) => { if (bad) problems.push([control, message]); };
      const empty = (control) => check(control, !control.value.trim(), 'Boş alan var.');
      const meaningInputs = [...meanings.querySelectorAll('input')];
      check(more, meaningInputs.length === 0, 'En az bir anlam gerekli.');
      [...meaningInputs, formation, ...examples.flatMap((x) => [x.en, x.tr])].forEach(empty);
      for (const q of questions) {
        [q.explanation, ...q.options.map((o) => o.input)].forEach(empty);
        check(q.prompt, q.prompt.value.split('____').length !== 2, 'Soruda tam bir tane boşluk (____) olmalı.');
        q.options.forEach((o, i) => check(o.input, o.input.value.trim() && q.options.slice(0, i).some((p) => p.input.value.trim().toLowerCase() === o.input.value.trim().toLowerCase()), 'Aynı şık iki kez yazılmış.'));
      }
      document.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      problems.forEach(([control]) => control.setAttribute('aria-invalid', 'true'));
      if (problems.length) {
        problems[0][0].focus();
        toast(problems[0][1]);
      }
      return problems.length === 0;
    },
  };

  const parent = word.parentKey && state.items.find((i) => i.word.key === word.parentKey)?.word;
  const notice = h('div', { hidden: true });
  const history = h('details', { class: 'card' }, h('summary', {}, 'Geçmiş'), h('p', { class: 'soft' }, 'Yükleniyor…'));
  loadHistory(word, history, notice);

  return [
    h('div', { class: 'head' }, lemma(word), h('span', { class: `tag ${word.status}` }, STATUS[word.status]), h('span', { class: 'tag plain' }, POS[word.pos]),
      parent && h('button', { class: 'btn quiet', onclick: () => openWord(parent.key) }, `↑ ${parent.lemma} kelimesinden`)),
    root.approved === root.total && h('div', { class: 'card' },
      h('h2', {}, root.status === 'published' ? 'Bu kök yayında' : 'Bütün kelimeler onaylandı'),
      h('div', {}, h('button', { class: `btn ${root.status === 'published' ? 'danger' : 'primary'}`, onclick: () => publishRoot(root, root.status !== 'published') },
        root.status === 'published' ? 'Yayından kaldır' : 'Kökü yayınla'))),
    notice,
    h('section', { class: 'card' }, h('h2', {}, 'Anlam'), meanings,
      h('div', { class: 'row' }, field('Nasıl oluşmuş', formation), field('Kelimesi kelimesine (isteğe bağlı)', literal)),
      h('div', { class: 'row' }, field('Seviye', level),
        word.levelSource === 'estimate' && h('p', { class: 'soft' }, 'Bu seviye bir tahmin. Uygun değilse düzeltin; onaylarsanız kabul edilmiş sayılır.'))),
    h('section', { class: 'card' }, h('h2', {}, 'Örnek cümleler'),
      examples.map((x, i) => h('div', { class: 'row' }, field(`${i + 1}. İngilizce`, x.en), field('Türkçesi', x.tr)))),
    questions.map((q) => h('section', { class: 'card' }, h('h2', {}, 'Soru'), field('Soru metni (boşluk yerine ____)', q.prompt),
      h('fieldset', {}, h('legend', {}, 'Şıklar (doğru cevabı işaretleyin)'), q.options.map((o) => h('div', { class: 'option' }, o.radio, o.input))),
      field('Açıklama', q.explanation))),
    history,
    h('div', { class: 'actions' },
      h('span', { class: 'soft grow', id: 'hint' }),
      h('button', { class: 'btn', id: 'save', onclick: save }, 'Kaydet'),
      word.status === 'published'
        ? h('button', { class: 'btn danger', onclick: reopen }, 'Onayı kaldır')
        : [word.status === 'draft' && h('button', { class: 'btn danger', onclick: flag }, 'Sorun var'),
          h('button', { class: 'btn primary', onclick: approve, title: 'Ctrl + Enter' }, 'Onayla ve sonraki')]),
  ];
}

async function loadHistory(word, details, notice) {
  try {
    const rows = await api('GET', `words/${word.key}/history`);
    details.lastChild.replaceWith(rows.length === 0 ? h('p', { class: 'soft' }, 'Henüz işlem yapılmamış.')
      : h('ul', { class: 'history' }, rows.map((r) => h('li', {}, `${r.reviewer} ${ACTION[r.action]} · ${new Date(r.at).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })}`, r.note && h('p', {}, r.note)))));
    const flagged = word.status === 'inReview' && rows.find((r) => r.action === 'flagged');
    if (flagged) notice.replaceWith(h('div', { class: 'card notice' }, h('h2', {}, 'İşaretlenen sorun'), h('p', {}, flagged.note), h('p', {}, `— ${flagged.reviewer}`)));
  } catch {
    details.lastChild.textContent = 'Geçmiş yüklenemedi.';
  }
}

function updateActions() {
  const saveButton = document.getElementById('save');
  if (!saveButton) return;
  document.querySelectorAll('.actions button').forEach((b) => { b.disabled = state.busy; });
  saveButton.disabled = state.busy || !state.dirty;
  document.getElementById('hint').textContent = state.dirty ? 'Kaydedilmemiş değişiklik var.' : 'Kısayol: Ctrl + Enter onaylar.';
}

// ---------- Start ----------

document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || !current() || document.querySelector('dialog') || !document.getElementById('save')) return;
  if (event.key === 'Enter' && current().word.status !== 'published') {
    event.preventDefault();
    approve();
  } else if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (state.dirty) save();
  }
});
window.addEventListener('beforeunload', (event) => { if (state.dirty) event.preventDefault(); });

async function start() {
  state.name = (await api('GET', 'me')).name;
  await refreshRoots();
  const root = state.roots.find((r) => r.approved < r.total) ?? state.roots[0];
  if (root) await openRoot(root.key);
}
start().catch((error) => showLogin(error.status === 401 ? undefined : error.message));
