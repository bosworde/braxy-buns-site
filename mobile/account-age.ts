// Evaluated locally. Birth dates are never persisted or sent to a server.
export function accountAgeDecision(month: string, day: string, year: string, today = new Date()): 'adult' | 'guest' | null {
  if (!/^\d{1,2}$/.test(month) || !/^\d{1,2}$/.test(day) || !/^\d{4}$/.test(year)) return null
  const m = Number(month), d = Number(day), y = Number(year)
  const birth = new Date(y, m - 1, d)
  if (y < 1900 || birth.getFullYear() !== y || birth.getMonth() !== m - 1 || birth.getDate() !== d) return null
  if (birth > today) return null
  const birthdayPending = today.getMonth() < m - 1 || (today.getMonth() === m - 1 && today.getDate() < d)
  return today.getFullYear() - y - Number(birthdayPending) >= 18 ? 'adult' : 'guest'
}
