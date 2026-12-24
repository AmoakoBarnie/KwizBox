// Keep the API, saved accounts, question packs and curriculum indexed by the
// original codes. Use the same learner-facing names in every class picker.
export const CLASSES = ['B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'S1', 'S2', 'S3']

export function classLabel(code) {
  if (/^B[4-9]$/.test(code)) return 'BS' + code[1]
  if (/^S[1-3]$/.test(code)) return 'SHS ' + code[1]
  return code || ''
}

export function isSeniorClass(code) {
  return /^S(?:HS|S)?\s?[123]$/.test(code)
}
