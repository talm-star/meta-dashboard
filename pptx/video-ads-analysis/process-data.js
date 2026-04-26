const fs = require('fs');
const path = require('path');

const CSV_PATH = '/Users/talmakai/Downloads/Facebook ads 1 breakdown.csv';

// ─── CSV Parser ───────────────────────────────────────────────────────────────
function parseCSV(text) {
  const lines = text.split('\n');
  const headers = parseRow(lines[0]);
  const rows = [];
  let currentYear = null;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const cells = parseRow(line);
    if (cells.length < 2) continue;

    if (cells[0] && cells[0].match(/^\d{4}$/)) currentYear = cells[0];

    const row = {};
    headers.forEach((h, idx) => { row[h] = cells[idx] || ''; });
    row['_year'] = currentYear;
    rows.push(row);
  }
  return rows;
}

function parseRow(line) {
  const cells = [];
  let inQuotes = false;
  let cell = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

// ─── Number Helpers ───────────────────────────────────────────────────────────
function parseMoney(s) {
  if (!s) return 0;
  return parseFloat(s.replace(/[$,]/g, '')) || 0;
}
function parseNum(s) {
  if (!s) return 0;
  return parseFloat(s.replace(/,/g, '')) || 0;
}

// ─── Exclusion Keywords ───────────────────────────────────────────────────────
const EXCLUDE = [
  'fiancevisa', 'fiance visa', 'fianceandi', 'k-1 visa', 'k1 visa', 'k-1',
  'immigration', 'aos', 'foreignfiance', 'haveafiance', 'bringyourfiance', 'foreign fiance',
  'bambassdor', 'bammbasador',
];

// ─── Creative Classification ──────────────────────────────────────────────────
function classify(name) {
  const n = name.toLowerCase();
  const isStructured = name.includes('|');
  const hasHO = n.includes('home office') || n.includes('homeoffice');
  const hasJK = n.includes('jeff') || n.includes('kellyn');

  // 1. Internal: jeff/kellyn + homeoffice, OR old-style (no pipes) jeff/kellyn names
  if (hasJK && (hasHO || !isStructured)) return 'Internal';

  // 2. Billo in name → always Billo (before any creator matching)
  if (n.includes('billo')) return 'Billo';

  // 3. Gum&Gum MA creators
  if (['jeff', 'kellyn', 'lowen', 'venessa', 'vanessa', 'jeniffer', 'jennifer'].some(c => n.includes(c))) return 'Gum&Gum MA';

  // 4. Gum&Gum UGC creators — 'dani' must NOT match 'danielle'
  const hasDani = n.includes('dani') && !n.includes('danielle');
  if (['gabby', 'ross', 'rumi', 'david'].some(c => n.includes(c)) || hasDani) return 'Gum&Gum UGC';

  // 5. Everything else → Billo
  return 'Billo';
}

// ─── Aggregator ───────────────────────────────────────────────────────────────
function makeAgg() {
  return { spend: 0, leads: 0, lss: 0, cash: 0 };
}

function addToAgg(agg, row) {
  agg.spend += parseMoney(row['Cost']);
  agg.leads += parseNum(row['Leads']);
  agg.lss   += parseNum(row['LSS Booked']);
  agg.cash  += parseMoney(row['1D cash, no repeats']);
}

function summarise(agg, totalSpend) {
  const { spend, leads, lss, cash } = agg;
  return {
    spend,
    spendPct: totalSpend > 0 ? (spend / totalSpend * 100) : 0,
    roas: spend > 0 ? (cash / spend * 100) : 0,
    leads,
    cpl: leads > 0 ? spend / leads : 0,
    lss,
    costPerLss: lss > 0 ? spend / lss : 0,
  };
}

// ─── Aggregate by name ────────────────────────────────────────────────────────
function aggregateByName(rows, totalSpend) {
  const map = new Map();
  rows.forEach(r => {
    const name = r['Breakdown 1'];
    if (!map.has(name)) map.set(name, makeAgg());
    addToAgg(map.get(name), r);
  });
  const result = [];
  map.forEach((agg, name) => {
    const s = summarise(agg, totalSpend);
    result.push({ name, ...s });
  });
  result.sort((a, b) => b.spend - a.spend);
  return result;
}

// ─── Internal subgroup classification ────────────────────────────────────────
function classifyInternalSubgroup(name) {
  const n = name.toLowerCase();
  const isJeff   = n.includes('jeff');
  const isKellyn = n.includes('kellyn');

  if (isJeff && (n.includes('looking') || !name.includes('|'))) return 'Jeff — Looking';
  if (isJeff && (n.includes('expenses') || n.includes('less-stress')))  return 'Jeff — Expenses / Less Stress';
  if (isKellyn && n.includes('looking'))  return 'Kellyn — Looking';
  if (isKellyn && n.includes('tips'))     return 'Kellyn — Tips';
  if (isKellyn && n.includes('divorceisdtressful')) return 'Kellyn — Divorce is Stressful';

  // fallback — shouldn't happen
  return isJeff ? 'Jeff — Looking' : 'Kellyn — Looking';
}

function aggregateInternalBySubgroup(rows, totalSpend) {
  const map = new Map();
  const ORDER = [
    'Jeff — Looking',
    'Jeff — Expenses / Less Stress',
    'Kellyn — Looking',
    'Kellyn — Tips',
    'Kellyn — Divorce is Stressful',
  ];
  ORDER.forEach(g => map.set(g, makeAgg()));

  rows.forEach(r => {
    const group = classifyInternalSubgroup(r['Breakdown 1'] || '');
    if (!map.has(group)) map.set(group, makeAgg());
    addToAgg(map.get(group), r);
  });

  const result = [];
  map.forEach((agg, name) => {
    if (agg.spend === 0) return; // skip empty groups
    const s = summarise(agg, totalSpend);
    result.push({ name, ...s });
  });
  return result;
}

// ─── GG MA subgroup classification ───────────────────────────────────────────
function classifyGGMASubgroup(name) {
  const n = name.toLowerCase();
  const isJeff   = n.includes('jeff');
  const isKellyn = n.includes('kellyn');

  if (n.includes('vanessa') || n.includes('venessa')) return 'Vanessa';
  if (n.includes('lowen'))  return 'Lowen';

  if (isJeff && n.includes('pro tip'))              return 'Jeff — Pro Tip';
  if (isJeff && n.includes('divorce is hard'))      return 'Jeff — Divorce is Hard';
  if (isJeff && n.includes('divorce lawyer react')) return 'Jeff — Divorce Lawyer React';
  if (isJeff && n.includes('difference'))           return 'Jeff — Difference';
  if (isJeff)                                        return 'Jeff — Other';

  if (isKellyn && n.includes('looking for divorce lawyer')) return 'Kellyn — Looking for Lawyer';
  if (isKellyn && n.includes('pro tip'))                    return 'Kellyn — Pro Tip';
  if (isKellyn && (n.includes('people need') || n.includes('important thing'))) return 'Kellyn — People Need / Important';
  if (isKellyn && (n.includes('hard') || n.includes('scared') || n.includes('lost'))) return 'Kellyn — Emotional';
  if (isKellyn)                                             return 'Kellyn — Other';

  return 'Other';
}

function aggregateGGMABySubgroup(rows, totalSpend) {
  const ORDER = [
    'Jeff — Pro Tip', 'Jeff — Divorce is Hard', 'Jeff — Divorce Lawyer React', 'Jeff — Difference', 'Jeff — Other',
    'Kellyn — Looking for Lawyer', 'Kellyn — Pro Tip', 'Kellyn — People Need / Important', 'Kellyn — Emotional', 'Kellyn — Other',
    'Lowen', 'Vanessa', 'Other',
  ];
  const map = new Map();
  ORDER.forEach(g => map.set(g, makeAgg()));

  rows.forEach(r => {
    const group = classifyGGMASubgroup(r['Breakdown 1'] || '');
    if (!map.has(group)) map.set(group, makeAgg());
    addToAgg(map.get(group), r);
  });

  const result = [];
  map.forEach((agg, name) => {
    if (agg.spend === 0) return;
    result.push({ name, ...summarise(agg, totalSpend) });
  });
  return result;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
const raw = fs.readFileSync(CSV_PATH, 'utf8');
const allRows = parseCSV(raw);

// Filter: only videos
const videoRows = allRows.filter(r => (r['Breakdown 1'] || '').trim().toLowerCase().startsWith('video'));

// Exclude immigration / k-1 / fiance keywords
const filtered = videoRows.filter(r => {
  const n = (r['Breakdown 1'] || '').toLowerCase();
  return !EXCLUDE.some(kw => n.includes(kw));
});

// Classify every row
const classified = filtered.map(r => {
  const name = r['Breakdown 1'] || '';
  const group = classify(name);
  return { ...r, _group: group };
});

// Total video spend
const totalVideoSpend = classified.reduce((s, r) => s + parseMoney(r['Cost']), 0);

// ─── Slide 2: Overview by group ───────────────────────────────────────────────
const groups = {
  'Internal':      makeAgg(),
  'Gum&Gum MA':   makeAgg(),
  'Gum&Gum UGC':  makeAgg(),
  'Billo':         makeAgg(),
};

classified.forEach(r => {
  addToAgg(groups[r._group], r);
});

const overview = {
  'Internal':     summarise(groups['Internal'],     totalVideoSpend),
  'Gum&Gum MA':  summarise(groups['Gum&Gum MA'],   totalVideoSpend),
  'Gum&Gum UGC': summarise(groups['Gum&Gum UGC'],  totalVideoSpend),
  'Billo':        summarise(groups['Billo'],         totalVideoSpend),
};

// ─── Per-group slides ─────────────────────────────────────────────────────────
const internalRows  = classified.filter(r => r._group === 'Internal');
const ggMARows      = classified.filter(r => r._group === 'Gum&Gum MA');
const ggUGCRows     = classified.filter(r => r._group === 'Gum&Gum UGC');
const billoRows     = classified.filter(r => r._group === 'Billo');

// ─── 2025-only overview ───────────────────────────────────────────────────────
const classified2025 = classified.filter(r => r['_year'] === '2025');
const totalVideoSpend2025 = classified2025.reduce((s, r) => s + parseMoney(r['Cost']), 0);

const groups2025 = {
  'Internal':     makeAgg(),
  'Gum&Gum MA':  makeAgg(),
  'Gum&Gum UGC': makeAgg(),
  'Billo':        makeAgg(),
};
classified2025.forEach(r => addToAgg(groups2025[r._group], r));

const overview2025 = {
  'Internal':     summarise(groups2025['Internal'],     totalVideoSpend2025),
  'Gum&Gum MA':  summarise(groups2025['Gum&Gum MA'],   totalVideoSpend2025),
  'Gum&Gum UGC': summarise(groups2025['Gum&Gum UGC'],  totalVideoSpend2025),
  'Billo':        summarise(groups2025['Billo'],         totalVideoSpend2025),
};

const internalByName = aggregateInternalBySubgroup(internalRows, totalVideoSpend);
const ggMAByName     = aggregateGGMABySubgroup(ggMARows, totalVideoSpend);
const ggUGCByName    = aggregateByName(ggUGCRows,     totalVideoSpend).filter(r => r.spend >= 5000);
const billoByName    = aggregateByName(billoRows,     totalVideoSpend).filter(r => r.spend >= 5000);

// ─── Output ───────────────────────────────────────────────────────────────────
const output = {
  totalVideoSpend,
  overview,
  totalVideoSpend2025,
  overview2025,
  slides: {
    internal:    internalByName,
    ggMA:        ggMAByName,
    ggUGC:       ggUGCByName,
    billo:       billoByName,
  },
  debug: {
    totalVideoRows: classified.length,
    byGroup: {
      'Internal':     internalRows.length,
      'Gum&Gum MA':  ggMARows.length,
      'Gum&Gum UGC': ggUGCRows.length,
      'Billo':        billoRows.length,
    },
  },
};

fs.writeFileSync(
  path.join(__dirname, 'data.json'),
  JSON.stringify(output, null, 2)
);

console.log('✅ data.json written');
console.log(`Total video rows: ${classified.length}`);
console.log(`Total video spend: $${Math.round(totalVideoSpend).toLocaleString()}`);
console.log('\nBy group:');
Object.entries(output.debug.byGroup).forEach(([k, v]) => console.log(`  ${k}: ${v} rows`));
console.log('\nOverview:');
Object.entries(overview).forEach(([label, s]) => {
  console.log(`  ${label}: $${Math.round(s.spend).toLocaleString()} spend | ${s.spendPct.toFixed(1)}% | ROAS ${Math.round(s.roas)}% | ${Math.round(s.leads)} leads | CPL $${Math.round(s.cpl)} | ${Math.round(s.lss)} LSS | Cost/LSS $${Math.round(s.costPerLss)}`);
});
