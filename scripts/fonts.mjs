// Copies the open-licensed faces we use out of @fontsource packages into src/fonts and writes fonts.css.
// Usage: node scripts/fonts.mjs <folder that holds node_modules/@fontsource>
import fs from 'node:fs';
import path from 'node:path';
const from = path.resolve(process.argv[2] ?? '.', 'node_modules/@fontsource');
const to = path.resolve('src/fonts');
const R = ['400-normal'], RI = ['400-normal', '400-italic'], RIB = ['400-normal', '400-italic', '700-normal'], RB = ['400-normal', '700-normal'];
const faces = {
  'amarante': ['Amarante', R], 'londrina-solid': ['Londrina Solid', R], 'emilys-candy': ['Emilys Candy', R], 'griffy': ['Griffy', R], 'irish-grover': ['Irish Grover', R],
  'kelly-slab': ['Kelly Slab', R], 'life-savers': ['Life Savers', RB], 'kranky': ['Kranky', R], 'almendra-sc': ['Almendra SC', R], 'caesar-dressing': ['Caesar Dressing', R],
  'berkshire-swash': ['Berkshire Swash', R], 'sancreek': ['Sancreek', R], 'abril-fatface': ['Abril Fatface', R], 'barriecito': ['Barriecito', R], 'sue-ellen-francisco': ['Sue Ellen Francisco', R],
  'jolly-lodger': ['Jolly Lodger', R], 'uncial-antiqua': ['Uncial Antiqua', R], 'macondo-swash-caps': ['Macondo Swash Caps', R], 'fontdiner-swanky': ['Fontdiner Swanky', R], 'ribeye': ['Ribeye', R],
  'original-surfer': ['Original Surfer', R], 'mystery-quest': ['Mystery Quest', R], 'im-fell-double-pica': ['IM Fell Double Pica', RI], 'mynerve': ['Mynerve', R], 'covered-by-your-grace': ['Covered By Your Grace', R],
  'chelsea-market': ['Chelsea Market', R], 'delicious-handrawn': ['Delicious Handrawn', R], 'reenie-beanie': ['Reenie Beanie', R], 'homemade-apple': ['Homemade Apple', R], 'gochi-hand': ['Gochi Hand', R], 'kalam': ['Kalam', R],
  'alegreya': ['Alegreya', RIB, 'ext'], 'literata': ['Literata', RIB, 'ext'], 'eb-garamond': ['EB Garamond', RIB, 'ext'], 'goudy-bookletter-1911': ['Goudy Bookletter 1911', R],
  'atkinson-hyperlegible': ['Atkinson Hyperlegible', RIB], 'lexend': ['Lexend', RB], 'opendyslexic': ['OpenDyslexic', RB], 'special-elite': ['Special Elite', R],
  // Hindi and other Devanagari titles, texts and handwriting
  'yatra-one': ['Yatra One', R, 'deva'], 'modak': ['Modak', R, 'deva'], 'rozha-one': ['Rozha One', R, 'deva'], 'amita': ['Amita', R, 'deva'], 'tiro-devanagari-hindi': ['Tiro Devanagari Hindi', RI, 'deva'],
};
faces.kalam.push('both');
const RANGE = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  devanagari: 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF',
};
fs.mkdirSync(to, { recursive: true });
let css = '/* Written by scripts/fonts.mjs. All faces are under the SIL Open Font License or Apache 2.0. */\n', bytes = 0, n = 0;
for (const [dir, [family, styles, ext]] of Object.entries(faces)) {
  for (const st of styles) for (const sub of { ext: ['latin', 'latin-ext'], deva: ['devanagari'], both: ['latin', 'devanagari'] }[ext] ?? ['latin']) {
    const [w, i] = st.split('-'), file = `${dir}-${sub}-${st}.woff2`, src = path.join(from, dir, 'files', file);
    if (!fs.existsSync(src)) { console.warn('missing', file); continue; }
    fs.copyFileSync(src, path.join(to, file)); bytes += fs.statSync(src).size; n++;
    css += `@font-face{font-family:"${family}";font-style:${i};font-weight:${w};font-display:swap;src:url("./${file}") format("woff2");unicode-range:${RANGE[sub]}}\n`;
  }
}
fs.writeFileSync(path.join(to, 'fonts.css'), css);
console.log(n, 'files', Math.round(bytes / 1024), 'KB');
