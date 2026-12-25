/** How far along an account form is, for the picture beside it. */
export const looksLikeEmail = (value: string) => /^\S+@\S+\.\S{2,}$/.test(value.trim())

/** Two teeth for each field: one for starting it, one for finishing it. */
export function signUpTeeth({ name, email, passwordLength }: { name: string; email: string; passwordLength: number }) {
  if (passwordLength) return passwordLength >= 8 ? 6 : 5
  if (email.trim()) return looksLikeEmail(email) ? 4 : 3
  const words = name.trim().split(/\s+/)
  return words.length > 1 ? 2 : words[0].length > 1 ? 1 : 0
}

export function resetTeeth(password: string, confirm: string) {
  if (confirm) return password.length >= 8 && confirm === password ? 6 : 4
  return password ? (password.length >= 8 ? 3 : 1) : 0
}

/** 0 outside the lock, 1 halfway, 2 home. */
export function keyDepth({ email, passwordLength }: { email: string; passwordLength: number }): 0 | 1 | 2 {
  if (passwordLength) return 2
  return looksLikeEmail(email) ? 1 : 0
}
