// The user and the categories, kept on the device so the app opens at once while the server wakes up.
// Fresh data always replaces them. Signing out removes them.
const PREFIX = 'liftimals.saved.'

export function readSaved(key) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key)) ?? undefined
  } catch {
    return undefined
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Full or blocked storage only costs the head start.
  }
}

export function clearSaved() {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  } catch {
    // Nothing was saved then.
  }
}
