const COLUMNS = ['name', 'mana_cost', 'type_line', 'text_length', 'oracle_id'];

function rulesText(card) {
  return (card.oracle_text ?? card.card_faces?.[0]?.oracle_text ?? '').replace(/\s*\([^)]*\)/g, '').replace(/[ \t]+/g, ' ').trim();
}

export function textLength(card) {
  return rulesText(card).length;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function keywordCheck(allowed, abilities) {
  const ok = new Set(allowed.map((k) => k.toLowerCase()));
  const named = abilities.filter((k) => !ok.has(k.toLowerCase())).map((k) => [k, new RegExp(`\\b${escape(k.toLowerCase())}\\b`)]);
  return (card) => {
    const text = rulesText(card);
    let lower = text.toLowerCase();
    for (const name of card.name.toLowerCase().split(' // ')) lower = lower.split(name).join('~');
    const out = new Map();
    const add = (k) => { if (!ok.has(k.toLowerCase()) && !out.has(k.toLowerCase())) out.set(k.toLowerCase(), k); };
    for (const k of card.keywords || []) add(k);
    for (const [k, re] of named) if (re.test(lower)) add(k);
    for (const m of text.matchAll(/^([^—•+\n][^—•\n]*?) — /gm)) add(m[1]);
    return [...out.values()];
  };
}

const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));

export function poolCsv(cards) {
  const rows = [...cards].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)).map((c) => [c.name, c.mana_cost || '', c.type_line || '', textLength(c), c.oracle_id]);
  return [COLUMNS, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

export function readPoolCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (ch === '"') quoted = false; else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  if (!head) return [];
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, h === 'text_length' ? Number(r[i]) : r[i]])));
}
