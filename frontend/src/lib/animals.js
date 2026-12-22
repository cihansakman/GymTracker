// Pixel portraits. Each row holds the left half of a 20x20 grid and is mirrored,
// then `extra` rows of [x, y, "chars"] are drawn on top for the asymmetric bits.
// The letter `e` marks eye pixels so they can blink over the `under` colour.

export const ANIMALS = {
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
  grumpy: {
    animal: 'Cat',
    label: 'Grumpy',
    under: 'y',
    tint: '#f3cdbb',
    colors: { o: '#dc8b4e', d: '#b0643a', c: '#fbe6cb', e: '#2d2230', y: '#e6cf62', n: '#b0504f', p: '#eab09a', k: '#4c302b' },
    rows: [
      '..........',
      '..dd......',
      '..dodd....',
      '..dpood...',
      '..dppooddd',
      '..doooodoo',
      '..doooodoo',
      '..dooooooo',
      '..dkkooooo',
      '..dokkkooo',
      '.ddoyykkoo',
      '..doyeeooo',
      '.ddoooocco',
      '..doooccnn',
      '..ddoccccn',
      '...doockkk',
      '....dokccc',
      '....dddooo',
      '...doooocc',
      '...doooocc',
    ],
  },
}

export const MOODS = Object.keys(ANIMALS)

/** Merge horizontal runs of the same colour into rects: [{x, y, w, c}]. */
export function toRuns({ rows, extra = [], under }) {
  const grid = rows.map((r) => [...r, ...[...r].reverse()])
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
