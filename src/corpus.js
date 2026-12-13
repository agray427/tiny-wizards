export function shapeOf(line) {
  return line
    .replace(/(?:\{[^}]+\})+/g, '{mana}')
    .replace(/\b(white|blue|black|red|green|colorless)\b/g, '{color}')
    .replace(/[+-]?\b(?:\d+|x|a|an|one|two|three|four|five|six|seven)\b(?=\/[+-]?(?:\d+|x)\b)|(?<=\/)[+-]?(?:\d+|x)\b/g, '{n}')
    .replace(/\b(?:\d+|one|two|three|four|five|six|seven|x)\b/g, '{n}');
}
