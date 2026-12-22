// Each theme swaps the main colour, the completed days and the quiet background tones. Category colours, gold for
// records and rust for problems stay the same everywhere, as they carry meaning.
// Crimson repeats the defaults of index.css.
const theme = (label, main, deep, pale, day, oat, oatDeep, line) => ({
  label,
  colors: { main, 'main-deep': deep, 'main-pale': pale, day, oat, 'oat-deep': oatDeep, line },
})

export const THEMES = {
  crimson: theme('Crimson', '#a11d33', '#741020', '#fbecee', '#f9b57c', '#f7f6f3', '#ebe8e1', '#dedad2'),
  terracotta: theme('Terracotta', '#ad4a1f', '#7d3211', '#fbeee6', '#f7c98b', '#f8f5f0', '#eee6dc', '#e1d8cb'),
  rose: theme('Rose', '#b5336a', '#84204a', '#fcebf2', '#f8b9c8', '#f9f5f6', '#f0e6e9', '#e3d7db'),
  plum: theme('Plum', '#7a3b8f', '#562566', '#f5ecf8', '#dcbdec', '#f7f4f8', '#ebe5ee', '#ddd6e1'),
  ocean: theme('Ocean', '#1f6391', '#12456a', '#e8f1f8', '#a3d0ec', '#f3f6f8', '#e3e9ed', '#d4dce2'),
  cocoa: theme('Cocoa', '#7b4b32', '#573220', '#f5ede7', '#e8c39c', '#f7f4f0', '#ebe4db', '#ddd4c8'),
}

const KEY = 'liftimals.theme'

/** Colour the page. The choice is kept on the device too, so the app opens in it before the account has loaded. */
export function applyTheme(id) {
  const name = Object.hasOwn(THEMES, id ?? '') ? id : 'crimson'
  const { colors } = THEMES[name]
  for (const [k, v] of Object.entries(colors)) document.documentElement.style.setProperty(`--color-${k}`, v)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors.oat)
  try {
    localStorage.setItem(KEY, name)
  } catch {
    // Without storage the theme arrives with the account.
  }
}

export function applyStoredTheme() {
  try {
    applyTheme(localStorage.getItem(KEY))
  } catch {
    // Keep the defaults.
  }
}
