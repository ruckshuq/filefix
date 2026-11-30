// Generates favicon.svg/.ico, PNG app icons and the social share image (all
// compressed). Run with `npm run icons`; outputs are committed in public/.
import sharp from 'sharp';
import { writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

const mark = (bg = 'none') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  ${bg !== 'none' ? `<rect width="64" height="64" fill="${bg}"/>` : ''}
  <rect x="7" y="7" width="54" height="54" rx="18" fill="#05030d" opacity=".9"/>
  <rect x="3" y="3" width="54" height="54" rx="18" fill="#9D7BFF" stroke="#160F2E" stroke-width="3"/>
  <path d="M19 18h22v8H28v6h11v8H28v11h-9z" fill="#FFC93C" stroke="#160F2E" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="45" cy="45" r="6" fill="#FF5DA2" stroke="#160F2E" stroke-width="3"/>
</svg>`;

writeFileSync(join(pub, 'favicon.svg'), mark());

const png = (size, bg) => sharp(Buffer.from(mark(bg)), { density: 600 }).resize(size, size).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer();

const p32 = await png(32);
// ICO container with an embedded PNG (supported by every modern browser)
const ico = Buffer.alloc(22);
ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9);
ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(p32.length, 14); ico.writeUInt32LE(22, 18);
writeFileSync(join(pub, 'favicon.ico'), Buffer.concat([ico, p32]));
writeFileSync(join(pub, 'apple-touch-icon.png'), await png(180, '#120E24'));
writeFileSync(join(pub, 'icon-192.png'), await png(192, '#120E24'));
writeFileSync(join(pub, 'icon-512.png'), await png(512, '#120E24'));

// Open Graph image 1200×630
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#120E24"/>
  <g transform="translate(90 92) scale(2.2)">${mark().replace(/<\/?svg[^>]*>/g, '')}</g>
  <text x="90" y="350" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="92" fill="#F7F3FF" letter-spacing="-3">Every file.</text>
  <text x="90" y="450" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="92" fill="#F7F3FF" letter-spacing="-3">One simple solution.</text>
  <text x="92" y="530" font-family="Arial, sans-serif" font-size="34" fill="#C0B6E2">Convert images, video and audio privately in your browser</text>
  ${[['PNG', '#FF5DA2', 820, 120, -10], ['MP4', '#36D6F5', 980, 190, 8], ['MP3', '#FFC93C', 860, 250, 4]].map(([t, c, x, y, r]) =>
    `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="4" y="4" width="150" height="62" rx="31" fill="#05030d"/><rect width="150" height="62" rx="31" fill="${c}" stroke="#160F2E" stroke-width="4"/><text x="75" y="43" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="30" fill="#160F2E">.${t}</text></g>`).join('')}
</svg>`;
writeFileSync(join(pub, 'og-image.png'), await sharp(Buffer.from(og)).png({ compressionLevel: 9, palette: true, quality: 85 }).toBuffer());

const manifest = {
  name: 'FileFix – private file converter',
  short_name: 'FileFix',
  description: 'Convert, compress and resize images, video and audio in your browser.',
  start_url: './',
  display: 'standalone',
  background_color: '#120E24',
  theme_color: '#9D7BFF',
  icons: [
    { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
  ],
};
writeFileSync(join(pub, 'manifest.webmanifest'), JSON.stringify(manifest, null, 2));
for (const f of ['favicon.ico', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'og-image.png']) {
  console.log(f.padEnd(22), (readFileSync(join(pub, f)).length / 1024).toFixed(1), 'KB');
}
