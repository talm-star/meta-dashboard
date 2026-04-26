const pptxgen = require('pptxgenjs');
const fs = require('fs');
const path = require('path');

const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'data.json'), 'utf8'));

// ─── Brand Colors ─────────────────────────────────────────────────────────────
const C = {
  navy:      '192666',
  coral:     'FB5361',
  teal:      '2C816E',
  mint:      '98E5AB',
  lavender:  '9C9CFD',
  cream:     'FBFAF9',
  white:     'FFFFFF',
  dark:      '1A1A2E',
  gray:      'E8E8F0',
  lightgray: 'F4F4F8',
};

// ─── Formatters ───────────────────────────────────────────────────────────────
function fmt$(n)    { return n ? '$' + Math.round(n).toLocaleString() : '—'; }
function fmtPct(n)  { return n ? n.toFixed(1) + '%' : '—'; }
function fmtNum(n)  { return n ? Math.round(n).toLocaleString() : '—'; }
function fmtRoas(n) { return n ? Math.round(n) + '%' : '—'; }

function shortName(name, maxLen = 55) {
  if (!name) return '';
  if (name.includes('|')) {
    const parts = name.split('|').map(s => s.trim());
    const cat     = parts[1] || '';
    const hook    = parts[2] || '';
    const creator = parts[5] || '';
    const date    = parts[parts.length - 1] || '';
    const label   = [cat, hook, creator, date].filter(Boolean).join(' · ');
    return label.length > maxLen ? label.substring(0, maxLen - 1) + '…' : label;
  }
  let clean = name.replace(/\.mp4$/i, '').replace(/_/g, ' ');
  return clean.length > maxLen ? clean.substring(0, maxLen - 1) + '…' : clean;
}

// ─── PPTX Setup ───────────────────────────────────────────────────────────────
const pres = new pptxgen();
pres.layout  = 'LAYOUT_WIDE'; // 13.33" × 7.5"
pres.author  = 'Marble Marketing';
pres.title   = 'Video Ads Performance Analysis 2024–2026';
pres.subject = 'Creative Analysis';

// ─── Slide helpers ────────────────────────────────────────────────────────────
function addTitleSlide() {
  const slide = pres.addSlide();
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: '100%', h: '100%', fill: { color: C.navy } });
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 3.2, w: '100%', h: 0.06, fill: { color: C.coral } });
  slide.addText('Video Ads Performance Analysis', {
    x: 0.7, y: 1.5, w: 11.9, h: 1.0,
    fontSize: 36, bold: true, color: C.white, fontFace: 'Calibri', align: 'left',
  });
  slide.addText('2024 – 2026  |  Creative Source & Type Breakdown', {
    x: 0.7, y: 2.65, w: 11.9, h: 0.5,
    fontSize: 18, color: C.lavender, fontFace: 'Calibri', align: 'left',
  });
  slide.addText('Spend · ROAS · Leads · CPL · LSS · Cost per LSS', {
    x: 0.7, y: 5.8, w: 11.9, h: 0.4,
    fontSize: 12, color: 'AAAACC', fontFace: 'Calibri', align: 'left',
  });
}

function slideHeader(slide, title, subtitle) {
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: '100%', h: '100%', fill: { color: C.cream } });
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 0, w: '100%', h: 0.85, fill: { color: C.navy } });
  slide.addShape(pres.ShapeType.rect, { x: 0, y: 0.85, w: '100%', h: 0.055, fill: { color: C.coral } });
  slide.addText(title, {
    x: 0.3, y: 0.08, w: 10, h: 0.68,
    fontSize: 20, bold: true, color: C.white, fontFace: 'Calibri', valign: 'middle',
  });
  if (subtitle) {
    slide.addText(subtitle, {
      x: 0, y: 0.08, w: 12.9, h: 0.68,
      fontSize: 11, color: C.lavender, fontFace: 'Calibri', align: 'right', valign: 'middle',
    });
  }
}

// ─── Table builder ────────────────────────────────────────────────────────────
const COL_HEADERS = ['Ad Name', 'Spend', 'Spend %', 'ROAS', 'Leads', 'CPL', 'LSS', 'Cost/LSS'];

function makeHeaderRow() {
  return COL_HEADERS.map(h => ({
    text: h,
    options: {
      bold: true, color: C.white,
      fill: { color: C.navy },
      align: h === 'Ad Name' ? 'left' : 'center',
      fontSize: 9.5,
      border: [
        { type: 'solid', color: C.navy, pt: 0.5 },
        { type: 'solid', color: C.navy, pt: 0.5 },
        { type: 'solid', color: C.coral, pt: 1 },
        { type: 'solid', color: C.navy, pt: 0.5 },
      ],
    },
  }));
}

function makeOverviewHeaderRow() {
  return ['Creative Source', 'Spend', 'Spend %', 'ROAS', 'Leads', 'CPL', 'LSS', 'Cost/LSS'].map(h => ({
    text: h,
    options: {
      bold: true, color: C.white,
      fill: { color: C.navy },
      align: h === 'Creative Source' ? 'left' : 'center',
      fontSize: 11,
      border: [
        { type: 'solid', color: C.navy, pt: 0.5 },
        { type: 'solid', color: C.navy, pt: 0.5 },
        { type: 'solid', color: C.coral, pt: 1.5 },
        { type: 'solid', color: C.navy, pt: 0.5 },
      ],
    },
  }));
}

function makeDataRow(label, s, idx, isTotal = false, fontSize = 9.5) {
  const bg  = isTotal ? C.navy : (idx % 2 === 0 ? C.white : C.lightgray);
  const fg  = isTotal ? C.white : C.dark;
  const bld = isTotal;

  const cell = (text, align = 'center') => ({
    text,
    options: {
      color: fg, bold: bld,
      fill: { color: bg },
      align,
      fontSize: isTotal ? fontSize + 0.5 : fontSize,
      border: [
        { type: 'solid', color: 'DDDDEE', pt: 0.3 },
        { type: 'solid', color: 'DDDDEE', pt: 0.3 },
        { type: 'solid', color: 'DDDDEE', pt: 0.3 },
        { type: 'solid', color: 'DDDDEE', pt: 0.3 },
      ],
    },
  });

  return [
    cell(label, 'left'),
    cell(fmt$(s.spend)),
    cell(fmtPct(s.spendPct)),
    cell(fmtRoas(s.roas)),
    cell(fmtNum(s.leads)),
    cell(fmt$(s.cpl)),
    cell(fmtNum(s.lss)),
    cell(fmt$(s.costPerLss)),
  ];
}

function totalRow(rows) {
  const spend    = rows.reduce((s, r) => s + (r.spend || 0), 0);
  const leads    = rows.reduce((s, r) => s + (r.leads || 0), 0);
  const lss      = rows.reduce((s, r) => s + (r.lss || 0), 0);
  const cash     = rows.reduce((s, r) => s + ((r.roas / 100) * r.spend || 0), 0);
  const spendPct = rows.reduce((s, r) => s + (r.spendPct || 0), 0);
  return {
    spend, leads, lss, spendPct,
    roas:       spend > 0 ? cash / spend * 100 : 0,
    cpl:        leads > 0 ? spend / leads : 0,
    costPerLss: lss   > 0 ? spend / lss   : 0,
  };
}

// ─── Slide 1: Title ───────────────────────────────────────────────────────────
addTitleSlide();

// ─── Slide 2: Overview by Creative Source ────────────────────────────────────
(function() {
  const slide = pres.addSlide();
  slideHeader(slide, 'Video Ads — Overview by Creative Source', `Total Video Spend: ${fmt$(data.totalVideoSpend)}`);

  const ov   = data.overview;
  const rows = Object.entries(ov);
  const tot  = totalRow(rows.map(([, s]) => s));

  const tableRows = [
    makeOverviewHeaderRow(),
    ...rows.map(([label, s], i) => makeDataRow(label, s, i, false, 11)),
    makeDataRow('TOTAL', tot, rows.length, true, 11),
  ];

  slide.addTable(tableRows, {
    x: 1.2, y: 1.2, w: 10.9, h: 5.5,
    rowH: 0.9,
    colW: [2.5, 1.5, 1.3, 1.3, 1.3, 1.3, 1.1, 1.6],
    border: { type: 'solid', color: 'DDDDEE', pt: 0.3 },
    fontFace: 'Calibri',
  });
})();

// ─── Slide 3: 2025 Overview by Creative Source ───────────────────────────────
(function() {
  const slide = pres.addSlide();
  slideHeader(slide, '2025 — Overview by Creative Source', `2025 Video Spend: ${fmt$(data.totalVideoSpend2025)}`);

  const ov   = data.overview2025;
  const rows = Object.entries(ov);
  const tot  = totalRow(rows.map(([, s]) => s));

  const tableRows = [
    makeOverviewHeaderRow(),
    ...rows.map(([label, s], i) => makeDataRow(label, s, i, false, 11)),
    makeDataRow('TOTAL', tot, rows.length, true, 11),
  ];

  slide.addTable(tableRows, {
    x: 1.2, y: 1.2, w: 10.9, h: 5.5,
    rowH: 0.9,
    colW: [2.5, 1.5, 1.3, 1.3, 1.3, 1.3, 1.1, 1.6],
    border: { type: 'solid', color: 'DDDDEE', pt: 0.3 },
    fontFace: 'Calibri',
  });
})();

// ─── Slide 4 (was 3): Internal — Home Office ─────────────────────────────────
(function() {
  const rows = data.slides.internal;
  if (!rows || rows.length === 0) return;

  const slide = pres.addSlide();
  slideHeader(slide, 'Internal — Jeff & Kellyn (Home Office)', `${rows.length} creatives | Sorted by Spend`);

  const tot = totalRow(rows);
  const tableRows = [
    makeHeaderRow(),
    ...rows.map((r, i) => makeDataRow(r.name, r, i)),
    makeDataRow('TOTAL', tot, rows.length, true),
  ];

  const rowH = Math.min(0.55, 5.6 / (rows.length + 2));
  slide.addTable(tableRows, {
    x: 0.3, y: 1.05, w: 12.7,
    rowH,
    colW: [4.5, 1.4, 1.1, 1.1, 1.0, 1.2, 1.0, 1.4],
    border: { type: 'solid', color: 'DDDDEE', pt: 0.3 },
    fontFace: 'Calibri',
  });
})();

// ─── Slide 4: Gum&Gum MA ─────────────────────────────────────────────────────
(function() {
  const rows = data.slides.ggMA;
  if (!rows || rows.length === 0) return;

  const slide = pres.addSlide();
  slideHeader(slide, 'Gum&Gum — MA Videos', `${rows.length} groups | Sorted by Classification`);

  const tot = totalRow(rows);
  const tableRows = [
    makeHeaderRow(),
    ...rows.map((r, i) => makeDataRow(r.name, r, i)),
    makeDataRow('TOTAL', tot, rows.length, true),
  ];

  const rowH = Math.min(0.42, 5.6 / (rows.length + 2));
  slide.addTable(tableRows, {
    x: 0.3, y: 1.05, w: 12.7,
    rowH,
    colW: [4.5, 1.4, 1.1, 1.1, 1.0, 1.2, 1.0, 1.4],
    border: { type: 'solid', color: 'DDDDEE', pt: 0.3 },
    fontFace: 'Calibri',
  });
})();

// ─── Slide 5: Gum&Gum UGC ────────────────────────────────────────────────────
(function() {
  const rows = data.slides.ggUGC;
  if (!rows || rows.length === 0) return;

  const slide = pres.addSlide();
  slideHeader(slide, 'Gum&Gum — UGC Videos', `${rows.length} creatives | Sorted by Spend`);

  const tot = totalRow(rows);
  const tableRows = [
    makeHeaderRow(),
    ...rows.map((r, i) => makeDataRow(shortName(r.name), r, i)),
    makeDataRow('TOTAL', tot, rows.length, true),
  ];

  const rowH = Math.min(0.42, 5.6 / (rows.length + 2));
  slide.addTable(tableRows, {
    x: 0.3, y: 1.05, w: 12.7,
    rowH,
    colW: [4.5, 1.4, 1.1, 1.1, 1.0, 1.2, 1.0, 1.4],
    border: { type: 'solid', color: 'DDDDEE', pt: 0.3 },
    fontFace: 'Calibri',
  });
})();

// ─── Slides 6 & 7: Billo (split into 2) ─────────────────────────────────────
(function() {
  const rows = data.slides.billo;
  if (!rows || rows.length === 0) return;

  const half = Math.ceil(rows.length / 2);
  const parts = [rows.slice(0, half), rows.slice(half)];
  const tot = totalRow(rows);

  parts.forEach((chunk, partIdx) => {
    const slide = pres.addSlide();
    const label = partIdx === 0 ? '(1/2)' : '(2/2)';
    slideHeader(slide, `Billo — UGC Videos ${label}`, `${rows.length} creatives | Sorted by Spend`);

    const isLastPart = partIdx === parts.length - 1;
    const tableRows = [
      makeHeaderRow(),
      ...chunk.map((r, i) => makeDataRow(shortName(r.name), r, i)),
      ...(isLastPart ? [makeDataRow('TOTAL', tot, chunk.length, true)] : []),
    ];

    const rowH = Math.min(0.42, 5.6 / (tableRows.length + 1));
    slide.addTable(tableRows, {
      x: 0.3, y: 1.05, w: 12.7,
      rowH,
      colW: [4.5, 1.4, 1.1, 1.1, 1.0, 1.2, 1.0, 1.4],
      border: { type: 'solid', color: 'DDDDEE', pt: 0.3 },
      fontFace: 'Calibri',
    });
  });
})();

// ─── Write file ───────────────────────────────────────────────────────────────
const outPath = path.join(__dirname, 'video-ads-analysis.pptx');
pres.writeFile({ fileName: outPath }).then(() => {
  const size = fs.statSync(outPath).size;
  console.log(`✅ PPTX written: ${outPath}`);
  console.log(`   File size: ${(size / 1024).toFixed(0)} KB`);
}).catch(err => {
  console.error('❌ Error:', err);
});
