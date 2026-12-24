import { readSaved, save } from './saved'

// The note that introduces paws is shown on Home until it was opened or closed once.
export const showPawsIntro = () => !readSaved('paws-intro')
export const hidePawsIntro = () => save('paws-intro', true)

export const sessionPaws = (session) => session.exercises.reduce((n, e) => n + e.paws, 0)
