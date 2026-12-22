// Pixel portraits on a 20x20 grid. A row of 10 is the left half and is mirrored, a longer row is
// drawn as it is. `extra` rows of [x, y, "chars"] go on top for the asymmetric bits.
// The letter `e` marks eye pixels so they can blink over the `under` colour.

export const ANIMALS = {
  beast: {
    animal: 'Raven',
    label: 'Beast',
    under: 'd',
    tint: '#f2bf9d',
    colors: { d: '#141a2c', b: '#29344f', l: '#435680', v: '#7089bb', k: '#3b4252', h: '#8d98ab', w: '#c9d1dc', m: '#8f2f35', e: '#ffb52e', g: '#f0562f' },
    rows: [
      '.............d..d...',
      '.........d.ddbddb.d.',
      '........dbdbbbbbbdb.',
      '.......dbbllvlbbbbbd',
      '......dbblvvllbbbbbd',
      '.....dddbbllbbbbbbbb',
      '...kkddddbbbbbbbbbbb',
      '..kwhkdeegddbblbbbbb',
      '.kwhhhkdeeddbllbbbbb',
      'kwhhhhhkddbbllbbbbbb',
      'khhhhkkkkkbblbbblbbb',
      'khkkkmmmmbbbbbbllbbb',
      'kk.mmmmkkbbbbbblbbbb',
      '....kkkkbdbbdbbbbblb',
      '.......dbbdblbdbbllb',
      '......dbldblvdblbbbb',
      '......dbbdlvdblvdbbb',
      '.....dbdlbdbdlvdbblb',
      '.....dbbdbbbdbdbbllb',
      '....dbblbdblbbbblvlb',
    ],
  },
  strong: {
    animal: 'Gorilla',
    label: 'Strong',
    under: 'f',
    tint: '#dcd9e3',
    colors: { d: '#3c3745', g: '#575163', f: '#b39c93', n: '#5b4644', e: '#231d29', c: '#8d8090', w: '#fbf6ee', r: '#d8584a' },
    rows: [
      '..........',
      '.......ddd',
      '......dggg',
      '.....dgggg',
      '.....rrrrr',
      '.....ddddd',
      '....dgfddf',
      '.gg.dgfeff',
      'gggggdffff',
      'ggdg.dfffn',
      'dgg..dffff',
      '.dgg.dfnww',
      '.dgggddfff',
      '.dggggdddd',
      '..dggggggg',
      '...dggcccd',
      '....dgcccd',
      '....dggccd',
      '....dggggg',
      '....dggggg',
    ],
  },
  energetic: {
    animal: 'Rabbit',
    label: 'Energetic',
    under: 'w',
    tint: '#f8e3a8',
    colors: { w: '#fffaf1', s: '#dccbb8', p: '#eda6a0', e: '#352736', n: '#d1685f', b: '#3b8c86', l: '#73bab0' },
    rows: [
      '....ss....',
      '...swws...',
      '...swpws..',
      '...swpws..',
      '...swpws..',
      '...swpws..',
      '....swpws.',
      '....swwwss',
      '....swwwww',
      '...sbbbbbb',
      '...sllllll',
      '...swwwwww',
      '...swweeww',
      '...swweeww',
      '...sppwwwn',
      '...sppwnww',
      '....swwwnn',
      '.....sswww',
      '....swwwww',
      '....swwwww',
    ],
  },
  calm: {
    animal: 'Capybara',
    label: 'Calm',
    under: 'b',
    tint: '#cfe3d3',
    colors: { b: '#b98a5e', d: '#8c6242', l: '#cfa67a', e: '#3a2721', n: '#5a3c30', o: '#f09a3a', y: '#ffc266', g: '#4f8a55', c: '#8cc3cf', a: '#b9dfe4' },
    rows: [
      '..........',
      '..........',
      '.......ooo',
      '......oooo',
      '......oooo',
      '...dd..ooo',
      '..dndbbbbb',
      '..dddbbbbb',
      '...dbbbbbb',
      '...dbbbbbb',
      '...deeebbb',
      '...dbbblll',
      '...dbbllll',
      '...dbbllnn',
      '...dbbllll',
      '...dbbblln',
      '....dbbbll',
      'aa.adbbbbb',
      'cccccccccc',
      'cccccccccc',
    ],
    extra: [[10, 1, 'gg'], [9, 2, 'g'], [7, 3, 'y'], [2, 18, 'aaa'], [13, 19, 'aaaa']],
  },
  tired: {
    animal: 'Sloth',
    label: 'Tired',
    under: 'm',
    tint: '#e4d8c6',
    colors: { b: '#94806a', d: '#6f5d4c', c: '#ead9bd', m: '#5d483d', e: '#fbf3e4', n: '#33262a', i: '#8b8f98', w: '#c4574b', z: '#8b7fa6' },
    rows: [
      '.w........',
      'wwiiiiiiii',
      'ww.dcd....',
      '.w.dbd....',
      '...dbd....',
      '...dbd.ddd',
      '...dbddbbb',
      '...dbdbbbb',
      '...dbdbccc',
      '...dbbcccc',
      '...dbbcccc',
      '...dbbmmcc',
      '....dbmmmc',
      '....dmeemc',
      '....dmmccn',
      '....dbcccc',
      '.....dbcnn',
      '....dbbbbb',
      '...dbbbbbb',
      '...dbbbbbb',
    ],
  },
  sore: {
    animal: 'Turtle',
    label: 'Sore',
    under: 'g',
    tint: '#d9e4b8',
    colors: { g: '#93b765', d: '#688a48', s: '#a06a45', h: '#7a4c35', l: '#c48b5c', e: '#2f3327', w: '#fff8ec', t: '#e0b9a0', r: '#d8584a', n: '#50683a' },
    rows: [
      '..........',
      '......hhhh',
      '....hhslls',
      '...hslllss',
      '..hsslllsh',
      '..hslssshs',
      '.hsllssddd',
      '.hsssddggg',
      '.hslsdggng',
      '.hhssdgngg',
      '..hhsdgeeg',
      '.dd.hdgeeg',
      'dggdhdgggg',
      'dgggddggnn',
      '.dgggdgngg',
      '..dgghdddd',
      '....hhtttt',
      '...ddhhttt',
      '..dgggdhhh',
      '..dddd....',
    ],
    extra: [[12, 2, 'ww'], [11, 3, 'wtww'], [11, 4, 'wwtw'], [12, 5, 'ww']],
  },
}

/** A sleepy moon for the days off, on a 16x16 grid. */
export const REST_DAY = {
  under: 'm',
  colors: { m: '#c3b6e6', d: '#9a8bc7', h: '#ddd4f3', z: '#8d80b3' },
  rows: [
    '................',
    '..........zzzz..',
    '............z...',
    '....dd.....z....',
    '...dm.....zzzz..',
    '..dmm...........',
    '.dmmh...........',
    '.dmmm....zzz....',
    '.dmhm.....z.....',
    '.dmmmm...zzz....',
    '.dmmmm..........',
    '.dmmmhmm....d...',
    '..dmmmmmmmmd....',
    '...dmmmmmmd.....',
    '....dddddd......',
    '................',
  ],
}

export const MOODS = Object.keys(ANIMALS)
export const moodLabel = (mood) => ANIMALS[mood]?.label.toLowerCase()

/** Merge horizontal runs of the same colour into rects: [{x, y, w, c}]. */
export function toRuns({ rows, extra = [], under }) {
  const grid = rows.map((r) => (r.length === 10 ? [...r, ...[...r].reverse()] : [...r]))
  for (const [x, y, s] of extra) [...s].forEach((c, i) => (grid[y][x + i] = c))
  const body = []
  const eyes = []
  grid.forEach((row, y) => {
    const scan = (out, pick) => {
      let run = null
      row.forEach((raw, x) => {
        const c = pick(raw)
        if (run && run.c === c) run.w += 1
        else {
          run = c === '.' ? null : { x, y, w: 1, c }
          if (run) out.push(run)
        }
      })
    }
    scan(body, (c) => (c === 'e' ? under : c))
    scan(eyes, (c) => (c === 'e' ? 'e' : '.'))
  })
  return { body, eyes }
}
