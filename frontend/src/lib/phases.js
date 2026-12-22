import { parseDate } from './dates'

// 12x12 pixel icons, drawn like the animals.
export const PHASES = {
  bulk: {
    label: 'Bulk',
    line: 'Eat a little more than you burn, to build muscle and strength.',
    tint: '#f6dcc0',
    colors: { b: '#b5673a', l: '#dc9a5f', d: '#834423', w: '#fff8ec', s: '#dccbb8' },
    rows: [
      '....bbbb....',
      '..bbllbbbb..',
      '.bblllbbbbd.',
      '.bllbbbbbbd.',
      '.blbbbbbbbd.',
      '.bbbbbbbbdd.',
      '.dbbbbbbbd..',
      '..dbbbbddw..',
      '...dddd.wws.',
      '........swww',
      '.........wws',
      '.........ws.',
    ],
  },
  cut: {
    label: 'Cut',
    line: 'Eat a little less, to lose fat while keeping your strength.',
    tint: '#d7e6cb',
    colors: { g: '#4f8a55', l: '#7db56f', o: '#e9853a', y: '#ffb56b', d: '#b95d22' },
    rows: [
      '.......g..l.',
      '....g..gl.g.',
      '....lg.gggl.',
      '.....gggg...',
      '....oogglgl.',
      '...oyooog...',
      '...yoooood..',
      '..oyodood...',
      '..oooood....',
      '.oydood.....',
      '.oood.......',
      'ood.........',
    ],
  },
  maintain: {
    label: 'Maintain',
    line: 'Hold your weight steady and keep getting better at the lifts.',
    tint: '#f6ebbd',
    colors: { d: '#37583a', g: '#6f9a4a', l: '#d9e39a', s: '#7a4c35', t: '#a9714b' },
    rows: [
      '.....dd.....',
      '....dggd....',
      '...dgllgd...',
      '...dgllgd...',
      '..dgllllgd..',
      '..dgllllgd..',
      '.dgllssllgd.',
      '.dglstsslgd.',
      '.dglsssslgd.',
      '.dgllssllgd.',
      '..dgllllgd..',
      '...dddddd...',
    ],
  },
}

/** Week number of a phase, counting the first seven days as week 1. Null before it starts. */
export function phaseWeek(startedOn, today) {
  if (!startedOn) return null
  const days = Math.round((parseDate(today) - parseDate(startedOn)) / 86400000)
  return days < 0 ? null : Math.floor(days / 7) + 1
}

/** "Bulk, week 6" */
export function phaseText(user, today) {
  if (!user.phase) return null
  const week = phaseWeek(user.phase_started_on, today)
  return `${PHASES[user.phase].label}${week ? `, week ${week}` : ''}`
}
