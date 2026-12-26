const SUPABASE_URL = '';
const SUPABASE_KEY = '';
const db = SUPABASE_URL && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const $ = id => document.getElementById(id);
const shared = new URLSearchParams(location.search).get('s');
let user = null, goals = [];

let toastTimer, fresh = null;
const toast = msg => { $('toast').textContent = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').textContent = '', 4000); };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const read = key => { try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; } };
const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch { toast('This browser cannot save data.'); } };
const cacheKey = () => 'goals:' + (user ? user.id : 'guest');
const row = g => ({ id: g.id, title: g.title, milestones: g.milestones });

function tick() {
  const year = new Date().getFullYear() + 1;
  const s = Math.max(0, Math.floor((new Date(year, 0, 1) - Date.now()) / 1000));
  const days = Math.floor(s / 86400);
  $('clock').replaceChildren(el('b', { textContent: days }),
    el('span', { textContent: `${days === 1 ? 'day' : 'days'}, ${Math.floor(s / 3600) % 24} h ${Math.floor(s / 60) % 60} min ${s % 60} s until ${year}` }));
}

function fog() {
  const c = $('fog'), x = c.getContext('2d'), mist = document.createElement('canvas');
  let width = 0, last = null, touched = 0, healing = 0;
  function paint() {
    const m = mist.getContext('2d'), w = mist.width = c.width, h = mist.height = c.height;
    m.fillStyle = '#b9cccd';
    m.fillRect(0, 0, w, h);
    const edge = m.createRadialGradient(w / 2, h / 2, h / 4, w / 2, h / 2, w * .7);
    edge.addColorStop(0, '#b9cccd00');
    edge.addColorStop(1, '#eef6f4');
    m.fillStyle = edge;
    m.fillRect(0, 0, w, h);
    for (let i = 0; i < w * h / 260; i++) {
      const px = Math.random() * w, py = Math.random() * h, r = Math.random() ** 3 * 3 + .4;
      for (const [color, d] of [['#54707688', 0], ['#ffffffbb', -r / 2]]) {
        m.fillStyle = color;
        m.beginPath();
        m.arc(px, py + d, d ? r / 2 : r, 0, 7);
        m.fill();
      }
    }
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.drawImage(mist, 0, 0);
  }
  function dab(px, py) {
    const g = x.createRadialGradient(px, py, 8, px, py, 34);
    g.addColorStop(0, '#000d');
    g.addColorStop(1, '#0000');
    x.globalCompositeOperation = 'destination-out';
    x.globalAlpha = 1;
    x.fillStyle = g;
    x.fillRect(px - 34, py - 34, 68, 68);
  }
  new ResizeObserver(() => {
    if (!c.clientWidth || c.clientWidth === width) return;
    width = c.width = c.clientWidth;
    c.height = c.clientHeight;
    paint();
  }).observe(c);
  const move = e => {
    const p = [e.offsetX, e.offsetY], from = last || p;
    const steps = Math.ceil(Math.hypot(p[0] - from[0], p[1] - from[1]) / 8) || 1;
    for (let i = 1; i <= steps; i++) dab(from[0] + (p[0] - from[0]) * i / steps, from[1] + (p[1] - from[1]) * i / steps);
    last = p;
    touched = Date.now();
    healing = 90;
  };
  c.onpointerdown = e => { last = null; move(e); };
  c.onpointermove = move;
  c.onpointerleave = c.onpointercancel = c.onpointerup = () => last = null;
  setInterval(() => {
    if (!healing || Date.now() - touched < 3000) return;
    healing--;
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = .04;
    x.drawImage(mist, 0, 0);
  }, 120);
}

async function save(g) {
  write(cacheKey(), goals);
  if (!user) return;
  const { error } = await db.from('goals').upsert(row(g));
  if (error) toast('Not synced. Check your connection and try again.');
}

async function remove(g, node) {
  if (!confirm('Delete this goal?')) return;
  if (user) {
    const { error } = await db.from('goals').delete().eq('id', g.id);
    if (error) return toast('Could not delete. Try again.');
  }
  if (!calm.matches) await node.animate({ opacity: 0, transform: 'translateY(60px) rotate(7deg)' }, { duration: 350, easing: 'ease-in' }).finished;
  goals = goals.filter(x => x.id !== g.id);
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
    } }), el('span', {}, el('span', { className: 'strike', textContent: m.text }))));
  const node = el('article', { className: g.id === fresh ? 'glass new' : 'glass' }, el('h2', { textContent: g.title }), bar, ...steps);
  if (!shared) node.append(el('div', { className: 'row' },
    el('button', { textContent: 'Share progress', onclick: () => share(g) }),
    el('button', { textContent: 'Delete', className: 'quiet', onclick: () => remove(g, node) })));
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
  fresh = g.id;
  render();
  fresh = null;
  e.target.reset();
};

$('auth').onsubmit = async e => {
  e.preventDefault();
  const { error } = await db.auth.signInWithOtp({ email: $('email').value, options: { emailRedirectTo: location.origin + location.pathname } });
  toast(error ? error.message : 'Check your email for the link.');
};
$('out').onclick = () => db.auth.signOut();

fog();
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
