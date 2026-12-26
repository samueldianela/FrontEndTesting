(() => {
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* Sound: synthesized, so there are no files to host */
let ac, noise, rubGain, rubTone, muted = false, lastRub = null;
try { muted = localStorage.getItem('muted') === '1'; } catch {}

function wake() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  if (!ac) {
    ac = new AC();
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = new AudioBufferSourceNode(ac, { buffer: noise, loop: true });
    rubTone = new BiquadFilterNode(ac, { type: 'bandpass', frequency: 900, Q: 1.4 });
    rubGain = new GainNode(ac, { gain: 0 });
    src.connect(rubTone).connect(rubGain).connect(ac.destination);
    src.start();
  }
  if (ac.state === 'suspended') ac.resume();
}
function tap(freq, vol, len, type = 'bandpass') {
  if (muted || ac?.state !== 'running') return;
  const t = ac.currentTime;
  const src = new AudioBufferSourceNode(ac, { buffer: noise });
  const f = new BiquadFilterNode(ac, { type, frequency: freq * (.85 + Math.random() * .3), Q: 2 });
  const g = new GainNode(ac, { gain: vol });
  g.gain.exponentialRampToValueAtTime(.001, t + len);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t, Math.random() * .5, len);
}
addEventListener('pointerdown', wake, true);
addEventListener('keydown', wake, true);
addEventListener('keydown', e => { if (e.target.matches('input:not([type=checkbox]),textarea') && (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter')) tap(e.key === ' ' ? 1100 : 2600, .22, .035); });
addEventListener('click', e => { if (e.target.closest('button,input[type=checkbox]')) { tap(380, .7, .07, 'lowpass'); tap(2200, .12, .02); } });

$('fog').addEventListener('pointermove', e => {
  const now = performance.now(), p = [e.clientX, e.clientY, now];
  if (!muted && ac?.state === 'running' && lastRub && now > lastRub[2]) {
    const speed = Math.min(Math.hypot(p[0] - lastRub[0], p[1] - lastRub[1]) / (now - lastRub[2]), 2);
    const t = ac.currentTime;
    rubGain.gain.cancelScheduledValues(t);
    rubGain.gain.setTargetAtTime(speed * .09, t, .03);
    rubGain.gain.setTargetAtTime(0, t + .08, .06);
    rubTone.frequency.setTargetAtTime(700 + speed * 900, t, .05);
  }
  lastRub = p;
});

const btn = $('sound');
const label = () => { btn.textContent = muted ? 'Sound off' : 'Sound on'; btn.setAttribute('aria-pressed', !muted); };
btn.onclick = () => { muted = !muted; try { localStorage.setItem('muted', muted ? 1 : 0); } catch {} label(); };
label();

/* Notes that write back */
function note(text, mine) {
  const n = document.createElement('p');
  n.className = mine ? 'msg mine' : 'msg';
  n.textContent = text;
  $('replies').append(n);
  while ($('replies').children.length > 3) $('replies').firstChild.remove();
  setTimeout(() => n.remove(), 7000);
  return n;
}
function reply(text) {
  const n = note('');
  n.innerHTML = '<span class="dots" aria-label="Writing"><i></i><i></i><i></i></span>';
  setTimeout(() => { n.textContent = text; n.classList.add('landed'); tap(1500, .15, .05); }, 700 + text.length * 14);
}
$('add').addEventListener('submit', () => {
  const title = $('goal').value.trim();
  if (!title || !$('steps').value.trim()) return;
  note(title, true);
  reply('Pinned it up. Start with the smallest step.');
});
$('list').addEventListener('change', e => {
  if (!e.target.checked) return;
  const boxes = [...e.target.closest('article').querySelectorAll('input')];
  const left = boxes.filter(b => !b.checked).length;
  reply(left ? `One down, ${left} to go.` : 'That whole goal is done. Well earned.');
});

/* Town: three pre-drawn layers, then moving snow and smoke */
const c = $('city'), x = c.getContext('2d');
let W = 0, H = 0, layers = [], chimneys = [], flakes = [], look = 0, eased = 0;
let seed;
const rnd = (a = 1, b = 0) => (seed = seed * 16807 % 2147483647) / 2147483647 * a + b;
const PAD = 40;

function layer(depth, base, wall, roof, size) {
  const o = document.createElement('canvas'), g = o.getContext('2d');
  o.width = W + PAD * 2; o.height = H;
  const rect = (color, ...r) => { g.fillStyle = color; g.fillRect(...r); };
  const poly = (color, ...pts) => { g.fillStyle = color; g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.fill(); };
  for (let left = -10; left < o.width;) {
    const w = rnd(50, 45) * size, h = rnd(H * .2, H * .12) * size, top = H * base - h, peak = top - w * rnd(.3, .25);
    const side = g.createLinearGradient(left, 0, left + w, 0);
    side.addColorStop(0, wall); side.addColorStop(1, roof);
    rect(side, left, top, w, H - top);
    for (let y = top + 7; y < H; y += 7) rect('#0002', left, y, w, 1);
    const cx = left + w * .72;
    rect(roof, cx, peak, 9 * size, top - peak);
    rect('#dbe7ea', cx - 1, peak - 3, 9 * size + 2, 4);
    if (depth > .3 && rnd() > .5) chimneys.push([cx + 4, peak - 4, depth]);
    poly(roof, [left - 5, top + 2], [left + w / 2, peak], [left + w + 5, top + 2]);
    poly('#dbe7ea', [left - 5, top + 2], [left + w / 2, peak], [left + w + 5, top + 2], [left + w + 1, top], [left + w / 2, peak + 7 * size], [left - 1, top]);
    for (let wy = top + 12; wy < H * base + 20; wy += 27 * size)
      for (let wx = left + 9; wx < left + w - 14 * size; wx += 22 * size) {
        const lit = rnd() > .58, ww = 10 * size, wh = 15 * size;
        g.shadowColor = '#ffb347'; g.shadowBlur = lit ? 14 * size : 0;
        rect(lit ? ['#ffd58a', '#f2a93f', '#ffe7b8'][rnd(3) | 0] : '#0a1a24', wx, wy, ww, wh);
        g.shadowBlur = 0;
        rect(roof, wx + ww / 2 - .5, wy, 1, wh);
        rect(roof, wx, wy + wh * .45, ww, 1);
        rect('#dbe7eacc', wx - 1, wy + wh, ww + 2, 2);
      }
    left += w + rnd(8, -2);
  }
  return { o, depth };
}
function build() {
  W = c.clientWidth; H = c.clientHeight;
  if (!W || !H) return;
  c.width = W; c.height = H; seed = 2027; chimneys = [];
  layers = [layer(.2, .66, '#456270', '#354f60', .6), layer(.5, .79, '#2b4350', '#1b2e3b', .85), layer(1, .95, '#3a2f35', '#14202a', 1.2)];
  flakes = Array.from({ length: W / 7 | 0 }, () => [rnd(W), rnd(H), rnd(2, .6)]);
  draw(0);
}
function draw(t) {
  eased += (look - eased) * .05;
  const sky = x.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b1b33'); sky.addColorStop(.6, '#3d5a73'); sky.addColorStop(1, '#c58f78');
  x.fillStyle = sky; x.fillRect(0, 0, W, H);
  x.shadowColor = '#fff3cf'; x.shadowBlur = 30; x.fillStyle = '#fff3cf';
  x.beginPath(); x.arc(W * .82 - eased * 3, H * .18, 17, 0, 7); x.fill(); x.shadowBlur = 0;
  layers.forEach(({ o, depth }) => {
    x.drawImage(o, -PAD - eased * depth * 30, 0);
    for (const [sx, sy, d] of chimneys) if (d === depth)
      for (let i = 0; i < 4; i++) {
        const age = (t / 4000 + i / 4 + sx) % 1;
        x.fillStyle = `rgba(220,230,235,${.22 * (1 - age)})`;
        x.beginPath(); x.arc(sx - PAD - eased * d * 30 + age * age * 28, sy - age * 45, 3 + age * 9, 0, 7); x.fill();
      }
    x.fillStyle = `rgba(160,190,205,${(1 - depth) * .15})`; x.fillRect(0, 0, W, H);
  });
  x.fillStyle = '#fffc';
  for (const f of flakes) {
    if (!calm.matches) { f[1] = (f[1] + f[2] * .4) % H; f[0] = (f[0] + Math.sin(t / 900 + f[2] * 9) * .3 + W) % W; }
    x.beginPath(); x.arc(f[0], f[1], f[2], 0, 7); x.fill();
  }
}
new ResizeObserver(build).observe(c);
addEventListener('pointermove', e => look = calm.matches ? 0 : e.clientX / innerWidth * 2 - 1);
(function loop(t = 0) { if (!calm.matches && layers.length) draw(t); requestAnimationFrame(loop); })();
})();
