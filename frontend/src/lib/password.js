/** The API's rule, checked early: at least 8 characters, at most 72 bytes. */
export function checkPassword(value) {
  if (value.length < 8) throw new Error('The password needs at least 8 characters.')
  if (new TextEncoder().encode(value).length > 72) throw new Error('The password is too long. Use at most 72 characters.')
}
