// ---- Simple dataset generator for demo ----
// We'll have multiple datasets keyed by timeframe & segment.
// In real life these come from telemetry; here we synthesize plausible arrays.

const datasets = {
  "1": { // Today: 6 points
    all: [120, 135, 128, 140, 155, 162],
    mobile: [70, 75, 72, 80, 86, 90],
    desktop: [50, 60, 56, 60, 69, 72]
  },
  "7": { // 7 days: 14 points (example)
    all: [85,88,92,95,100,105,110,115,120,122,130,134,140,150],
    mobile: [45,46,48,50,53,56,58,61,64,66,70,72,75,80],
    desktop: [40,42,44,45,47,49,52,54,56,56,60,62,65,70]
  },
  "30": { // 30 days: 20 points for visualization
    all: [40,45,48,52,56,60,64,68,72,78,82,88,94,100,106,110,115,120,128,135],
    mobile: [22,24,26,28,30,33,36,39,42,45,48,52,56,60,64,67,70,74,78,82],
    desktop: [18,20,22,24,26,27,28,29,30,33,34,36,38,40,42,44,45,46,50,53]
  }
};

// ---- Helpers ----
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const kpiValueEl = $('#kpiValue');
const deltaEl = $('#delta');
const deltaArrowEl = $('#deltaArrow');
const deltaPercentEl = $('#deltaPercent');
const sparkPath = $('#sparkPath');
const sparkSVG = $('#spark');

const kpiCard = $('#kpiCard');
const flipBtn = $('#flipBtn');
const applyBtn = $('#applyBtn');
const closeBtn = $('#closeBtn');

// state
let selectedTF = "1"; // default timeframe (days key)
let segments = new Set(['all']); // segment filter

// Setup listeners for flip
flipBtn.addEventListener('click', () => kpiCard.classList.add('flipped'));
closeBtn.addEventListener('click', () => kpiCard.classList.remove('flipped'));

// apply button reads form inputs and updates visuals
applyBtn.addEventListener('click', () => {
  // read timeframe radio
  const tf = $$('input[name="tf"]');
  const checked = tf.find(r => r.checked);
  selectedTF = checked ? checked.value : '1';

  // read segment checkboxes; if 'all' is checked, treat as all
  const segInputs = $$('input[name="seg"]');
  const checkedSeg = segInputs.filter(i => i.checked).map(i => i.value);
  if (checkedSeg.includes('all') || checkedSeg.length === 0) {
    segments = new Set(['all']);
  } else {
    segments = new Set(checkedSeg);
  }

  // update and animate
  updateKPIAndSpark(true);
  kpiCard.classList.remove('flipped');
});

// initial render
updateKPIAndSpark(false);

// ----------------- Core: updateKPIAndSpark -----------------
function updateKPIAndSpark(animate=true){
  // pick merged dataset depending on segments
  const raw = datasets[selectedTF];
  // merge segments: if all => raw.all, else sum selected segments
  let data = [];
  if (segments.has('all')) {
    data = raw.all.slice();
  } else {
    // if multiple segments selected, average them for simple demo
    const segs = Array.from(segments);
    const arrays = segs.map(s => raw[s] || raw['all']);
    const len = Math.min(...arrays.map(a=>a.length));
    // average last len points
    for(let i=0;i<len;i++){
      let sum = 0;
      for(let a of arrays) sum += a[i];
      data.push(Math.round(sum / arrays.length));
    }
  }

  // compute KPI: use last value
  const last = data[data.length - 1] || 0;

  // compute delta: compare last vs previous (if exists)
  const prev = data.length > 1 ? data[data.length - 2] : last;
  const deltaPct = prev === 0 ? 0 : ((last - prev) / prev) * 100;

  // animate count-up
  animateCountTo(kpiValueEl, last, animate ? 900 : 0);

  // update delta UI
  if (deltaPct >= 0) {
    deltaEl.classList.remove('down');
    deltaEl.classList.add('up');
    deltaArrowEl.textContent = '▲';
  } else {
    deltaEl.classList.remove('up');
    deltaEl.classList.add('down');
    deltaArrowEl.textContent = '▼';
  }
  deltaPercentEl.textContent = `${Math.abs(deltaPct).toFixed(1)}%`;

  // draw sparkline and animate
  drawSparkline(data, animate ? 900 : 0);
}

// ----------------- animateCountTo: smooth number tween -----------------
function animateCountTo(el, target, duration = 800){
  const start = parseInt(el.textContent.replace(/,/g,'')) || 0;
  const end = Math.round(target);
  if (duration <= 0) { el.textContent = formatNum(end); return; }
  const startTime = performance.now();

  function easeOutQuad(t){ return t*(2-t); }

  function frame(now){
    const t = Math.min(1, (now - startTime) / duration);
    const eased = easeOutQuad(t);
    const value = Math.round(start + (end - start) * eased);
    el.textContent = formatNum(value);
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function formatNum(n){
  return n.toLocaleString();
}

// ----------------- drawSparkline -----------------
function drawSparkline(values, duration=800){
  if (!Array.isArray(values) || values.length === 0){
    sparkPath.setAttribute('d','');
    return;
  }

  // normalize to viewBox 100 x 30 (padding included)
  const W = 100, H = 30, pad = 4;
  const len = values.length;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const stepX = (W - pad*2) / Math.max(1, len-1);

  const points = values.map((v,i) => {
    const x = pad + i * stepX;
    const y = pad + (1 - (v - min) / range) * (H - pad*2);
    return [x, y];
  });

  // build path (smooth-ish) using simple polyline (you can improve with bezier)
  let d = `M ${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  for (let i = 1; i < points.length; i++){
    d += ` L ${points[i][0].toFixed(2)} ${points[i][1].toFixed(2)}`;
  }
  sparkPath.setAttribute('d', d);

  // animate stroke-dashoffset to "draw" the line
  // first measure path length
  const totalLen = sparkPath.getTotalLength();
  sparkPath.style.transition = 'none';
  sparkPath.style.strokeDasharray = totalLen;
  sparkPath.style.strokeDashoffset = totalLen;
  // trigger layout then animate
  requestAnimationFrame(() => {
    sparkPath.style.transition = `stroke-dashoffset ${duration}ms cubic-bezier(.2,.9,.28,1)`;
    sparkPath.style.strokeDashoffset = '0';
  });

  // subtle "pulse" color flash to show update
  sparkPath.style.transition += `, stroke ${Math.min(400,duration/2)}ms ease`;
  sparkPath.style.stroke = 'var(--accent)';
  setTimeout(()=> sparkPath.style.stroke = '', Math.min(600, duration+80));
}

// ----------------- small UX: keyboard close back with Escape -----------------
document.addEventListener('keydown', (e)=>{
  if (e.key === 'Escape') kpiCard.classList.remove('flipped');
});

// ---- Accessibility: allow flip via Enter on button ----
flipBtn.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); kpiCard.classList.add('flipped'); }
});

// ---- Auto demo: animate every 8s to simulate live updates ----
setInterval(() => {
  // randomly nudge the underlying data slightly for demo effect
  // mutate datasets[selectedTF].all a bit
  const ds = datasets[selectedTF].all;
  for (let i = 0; i < ds.length; i++){
    if (Math.random() < 0.15) {
      ds[i] = Math.max(3, Math.round(ds[i] * (0.95 + Math.random()*0.1)));
    }
  }
  updateKPIAndSpark(true);
}, 8000);
