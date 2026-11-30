// WCAG 2.2 contrast check for every text/background pairing used by the theme.
// Normal text needs 4.5:1 (AA), large/bold UI text 3:1. Exits 1 on failure.
const T = {
  light: { bg: '#fbf8ff', surface: '#ffffff', surface2: '#f2ecff', ink: '#1b1433', muted: '#554a73', link: '#5b2fd6', danger: '#b0202e', success: '#0a7350', warn: '#8a5a00', focus: '#5b2fd6' },
  dark: { bg: '#120e24', surface: '#1c1638', surface2: '#272050', ink: '#f7f3ff', muted: '#c0b6e2', link: '#c4b0ff', danger: '#ff9488', success: '#6aefbd', warn: '#ffd66e', focus: '#ffc93c' },
};
const CANDY = { pink: '#ff5da2', cyan: '#36d6f5', sun: '#ffc93c', grape: '#9d7bff', mint: '#3be0a0', coral: '#ff6b5b' };
const ON_CANDY = '#160f2e';

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

let fail = 0;
const check = (label, fg, bg, min = 4.5) => {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) fail++;
  console.log(`${ok ? '✔' : '✖'} ${r.toFixed(2).padStart(5)}:1 (need ${min}) ${label}`);
};
for (const [name, t] of Object.entries(T)) {
  console.log(`\n${name}`);
  for (const bg of ['bg', 'surface', 'surface2']) {
    check(`ink on ${bg}`, t.ink, t[bg]);
    check(`muted on ${bg}`, t.muted, t[bg]);
    for (const k of ['link', 'danger', 'success', 'warn']) check(`${k} on ${bg}`, t[k], t[bg]);
    check(`focus ring vs ${bg}`, t.focus, t[bg], 3);
  }
}
console.log('\ncandy fills');
for (const [k, v] of Object.entries(CANDY)) check(`on-candy text on ${k}`, ON_CANDY, v);
check('selected chip (sun) text on-candy', ON_CANDY, CANDY.sun);
check('candy fill vs dark bg (non-text, 3:1)', CANDY.grape, T.dark.bg, 3);
console.log(fail ? `\n${fail} pair(s) fail` : '\nAll pairs pass WCAG AA');
process.exit(fail ? 1 : 0);
