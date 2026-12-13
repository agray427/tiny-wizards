const inline = (v) => {
  if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
  if (v && typeof v === 'object') return `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(', ')} }`;
  return JSON.stringify(v);
};

export function prettyJson(value) {
  return JSON.stringify(value, null, 2).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]') + '\n';
}

export function decksJson(decks) {
  const deck = (d) => {
    const lines = Object.entries(d).map(([k, v]) => {
      if (k !== 'cards') return `      "${k}": ${inline(v)}`;
      return `      "cards": [\n${v.map((c) => `        ${inline(c)}`).join(',\n')}\n      ]`;
    });
    return `    {\n${lines.join(',\n')}\n    }`;
  };
  const rest = Object.entries(decks).filter(([k]) => k !== 'decks').map(([k, v]) => `  "${k}": ${JSON.stringify(v, null, 2).replace(/\n/g, '\n  ')}`);
  return `{\n  "decks": [\n${decks.decks.map(deck).join(',\n')}\n  ]${rest.length ? `,\n${rest.join(',\n')}` : ''}\n}\n`;
}
