const SUPABASE_URL = '';
const SUPABASE_KEY = '';
const db = SUPABASE_URL && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const $ = id => document.getElementById(id);
const shared = new URLSearchParams(location.search).get('s');
let user = null, goals = [];

const toast = msg => { $('toast').textContent = msg; setTimeout(() => $('toast').textContent = '', 4000); };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const read = key => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch { toast('This browser cannot save data.'); } };
const cacheKey = () => 'goals:' + (user ? user.id : 'guest');
const row = g => ({ id: g.id, title: g.title, milestones: g.milestones });

function tick() {
  const year = new Date().getFullYear() + 1;
  const s = Math.max(0, Math.floor((new Date(year, 0, 1) - Date.now()) / 1000));
  const parts = { days: s / 86400, hours: s / 3600 % 24, minutes: s / 60 % 60, seconds: s % 60 };
  $('title').textContent = 'Firstlight: counting down to ' + year;
  $('clock').replaceChildren(...Object.entries(parts).map(([name, v]) =>
    el('div', {}, el('b', { textContent: String(Math.floor(v)).padStart(2, '0') }), name)));
}

async function save(g) {
  write(cacheKey(), goals);
  if (!user) return;
  const { error } = await db.from('goals').upsert(row(g));
  if (error) toast('Not synced. Check your connection and try again.');
}

async function remove(g) {
  if (!confirm('Delete this goal?')) return;
  if (user) {
    const { error } = await db.from('goals').delete().eq('id', g.id);
    if (error) return toast('Could not delete. Try again.');
  }
  goals = goals.filter(x => x !== g);
  write(cacheKey(), goals);
  render();
}

async function share(g) {
  const done = g.milestones.filter(m => m.done).length;
  const data = { title: g.title, text: `${g.title}: ${done} of ${g.milestones.length} milestones done` };
  if (user) {
    const { data: link, error } = await db.from('goals').update({ is_public: true }).eq('id', g.id).select('share_id').single();
    if (error) return toast('Could not create the link.');
    data.url = `${location.origin}${location.pathname}?s=${link.share_id}`;
  }
  try {
    if (navigator.share) await navigator.share(data);
    else { await navigator.clipboard.writeText([data.text, data.url].filter(Boolean).join(' ')); toast('Copied'); }
  } catch (e) { if (e.name !== 'AbortError') toast('Could not share.'); }
}

function card(g) {
  const bar = el('progress', { max: g.milestones.length, value: g.milestones.filter(m => m.done).length, ariaLabel: 'Progress' });
  const steps = g.milestones.map(m => el('label', {},
    el('input', { type: 'checkbox', checked: m.done, disabled: !!shared, onchange: e => {
      m.done = e.target.checked;
      bar.value = g.milestones.filter(x => x.done).length;
      save(g);
    } }), m.text));
  const node = el('article', { className: 'glass' }, el('h2', { textContent: g.title }), bar, ...steps);
  if (!shared) node.append(el('div', { className: 'row' },
    el('button', { textContent: 'Share progress', onclick: () => share(g) }),
    el('button', { textContent: 'Delete', className: 'quiet', onclick: () => remove(g) })));
  return node;
}

function render() {
  $('list').replaceChildren(...(goals.length ? goals.map(card)
    : [el('p', { className: 'glass', textContent: shared ? 'This shared goal is not available.' : 'No goals yet. Add one and split it into small milestones.' })]));
}

async function load() {
  if (user) {
    const guest = read('goals:guest');
    if (guest.length) {
      const { error } = await db.from('goals').upsert(guest.map(row));
      if (!error) write('goals:guest', []);
    }
    const { data, error } = await db.from('goals').select('id,title,milestones').order('created_at');
    goals = error ? read(cacheKey()) : data;
    if (!error) write(cacheKey(), goals);
  } else goals = read(cacheKey());
  render();
}

$('add').onsubmit = e => {
  e.preventDefault();
  const title = $('goal').value.trim();
  const milestones = $('steps').value.split('\n').map(t => t.trim()).filter(Boolean).map(text => ({ text, done: false }));
  if (!title || !milestones.length) return toast('Add a goal and at least one milestone.');
  const g = { id: crypto.randomUUID(), title, milestones };
  goals.push(g);
  save(g);
  render();
  e.target.reset();
};

$('auth').onsubmit = async e => {
  e.preventDefault();
  const { error } = await db.auth.signInWithOtp({ email: $('email').value, options: { emailRedirectTo: location.origin + location.pathname } });
  toast(error ? error.message : 'Check your email for the link.');
};
$('out').onclick = () => db.auth.signOut();

tick();
setInterval(tick, 1000);
if (shared) {
  $('add').hidden = true;
  if (db) db.rpc('get_shared_goal', { p: shared }).then(({ data }) => { goals = data || []; render(); });
  else render();
} else if (db) {
  db.auth.onAuthStateChange((_, session) => {
    user = session?.user ?? null;
    $('auth').hidden = !!user;
    $('out').hidden = !user;
    setTimeout(load);
  });
} else load();
