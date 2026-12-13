// Browser cookies are installed before fetch resolves. Serialize identity
// changes so a late login/logout response cannot replace a newer session.
export function createSessionQueue() {
  let tail = Promise.resolve()
  return function enqueue(operation) {
    const result = tail.then(operation)
    tail = result.catch(() => {})
    return result
  }
}
