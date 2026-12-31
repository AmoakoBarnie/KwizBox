export const reportReasons = {
  answer: 'The answer seems wrong',
  explanation: 'The explanation is confusing',
  wording: 'The question or choices are unclear',
  level: 'This seems to be for a different class',
  media: 'The picture or sound is missing or unclear',
}

export const reportStatuses = {
  open: 'Awaiting review',
  needs_fix: 'Needs correction',
  verified: 'Correct as shown',
  retested: 'Correction retested',
}

// Only the navigation from a successful online submit carries the attempt.
// A cached score alone does not establish who completed a quiz.
export function canReport(result, user, attemptId) {
  return Boolean(user?.id && result?._owner_id === user.id && result.session_id > 0 &&
    !result.offline && !result.unofficial && !result.challenge &&
    typeof attemptId === 'string' && /^[0-9a-f]{64}$/.test(attemptId))
}

export function reviewDecision(item, status, checked, pr) {
  const allowed = {
    open: ['verified', 'needs_fix'],
    needs_fix: ['retested', 'open'],
    verified: ['open'],
    retested: ['open'],
  }
  if (!allowed[item.status]?.includes(status) || (status !== 'open' && !checked)) return null
  const decision = { revision: item.revision, status, checked }
  if (status === 'retested') {
    if (!/^[1-9]\d{0,9}$/.test(pr) || Number(pr) > 2147483647) return null
    decision.correction_pr = Number(pr)
  }
  return decision
}
