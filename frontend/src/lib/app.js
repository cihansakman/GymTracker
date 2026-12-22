/** The app's name. index.html, public/manifest.webmanifest and the README hold a copy; app.test.js compares them. */
export const APP_NAME = 'Liftimals'

/** The mascot: a gorilla looking over a loaded barbell. Same format as the animals, see animals.js. */
export const MASCOT = {
  under: 'f',
  tint: '#f5cf6b',
  colors: { d: '#443d50', g: '#665e76', f: '#a68e8a', m: '#d0b8ab', n: '#5a4147', e: '#2f2638', w: '#fffaf1', r: '#d8483f', h: '#8b7f97', b: '#8d8578', P: '#c23b45', p: '#fffaf1' },
  rows: [
    '..........',
    '.......ddd',
    '.....ddggg',
    '....dggggg',
    '...dgggggg',
    '...rrrrrrr',
    '...rrrrrrr',
    '...dggfffd',
    '..hdgfeeff',
    '..hdgfeeff',
    '...dggmmmm',
    '..PPgmmmnm',
    '.pPPgmmwww',
    '.pPPhhhmmm',
    'bpPPhhhbbb',
    'bpPPhhhbbb',
    '.pPPddd...',
    '.pPP......',
    '..PP......',
    '..........',
  ],
}
/** The rows of the mascot that the bar runs through, for scenes that draw a longer bar. */
export const BAR_ROWS = [14, 16]
