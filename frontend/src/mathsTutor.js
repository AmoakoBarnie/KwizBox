// Only substitute numbers from a complete, recognised question. Leave the
// last operation to the learner. No choices, answer key or expression eval.
export function splitGroups(count) {
  return count > 10 ? 10 : count > 5 ? 5 : Math.floor(count / 2)
}

function cleanStem(question) {
  return question.trim().replace(/\s+/g, ' ').replace(/^What is the correct answer\? /i, '')
}

export function linearEquation(question) {
  const match = /^(?:solve(?: for x)?[: ]+|if )?([1-9]\d{0,2})?x\s*([+−-])\s*(\d{1,4})\s*=\s*(\d{1,4})(?:, what is x)?[?.]?$/i.exec(cleanStem(question))
  if (!match) return
  const [, factor, sign, amount, total] = match
  const plus = sign === '+'
  return {
    term: (factor || '') + 'x', factor: Number(factor || 1), sign, amount, total,
    undo: plus ? `Subtract ${amount} from` : `Add ${amount} to`,
    expression: `${total} ${plus ? '−' : '+'} ${amount}`,
    result: plus ? Number(total) - Number(amount) : Number(total) + Number(amount),
  }
}

// Only ask for an intermediate whole number, never the requested result.
function guided(hints, step, finalValue) {
  if (step.value <= 0 || step.value === finalValue) return { hints }
  return { hints, step }
}

export function mathsStep(q) {
  if (q.question_type !== 'mcq' || !['Mathematics', 'Elective Mathematics'].includes(q.subject) ||
      typeof q.question !== 'string') return
  return numberGuide(cleanStem(q.question), q.class_level)?.step
}

export function checkStep(step, input) {
  if (!/^\d{1,9}$/.test(input.trim())) return 'Enter a whole number using digits only.'
  const value = Number(input)
  if (value === step.value) return `Yes! ${step.next}`
  if (value === step.mistake) return step.coach
  return `Try again. ${step.retry}`
}

function numberGuide(stem, class_level) {
  const binary = /^(?:What is |Calculate |Evaluate )?(\d{1,4})\s*([×÷+−x*-])\s*(\d{1,4})(?:\s*=\s*)?[?.]?$/i.exec(stem)
  if (binary) {
    const [, left, sign, right] = binary
    const a = Number(left)
    const b = Number(right)
    if (/[×x*]/i.test(sign) && a > 1 && b > 1) {
      const part = splitGroups(a)
      const rest = a - part
      const clue = /^B[456]$/.test(class_level)
        ? `Picture ${a} rows of ${b} dots. Cover the last ${rest === 1 ? 'row' : rest + ' rows'}.`
        : /^S[123]$/.test(class_level)
          ? `Use the distributive law. Rewrite ${a} × ${b} as (${part} + ${rest}) × ${b}.`
          : `Split ${a} groups of ${b} into two sets of ${part} and ${rest} groups.`
      const next = rest === 1 ? 'one more ' + b : rest + ' × ' + b
      return guided([clue, `For ${a} equal groups, start with ${part} × ${b} = ${part * b}. Now add ${next}.`], {
        prompt: `First, what is ${part} × ${b}?`,
        value: part * b, next: `Start with ${part * b}. Now add ${next}.`,
        mistake: part + b, coach: `You added the numbers. Count ${part} ${part === 1 ? 'group' : 'groups'} of ${b} instead.`,
        retry: `Start at zero. Count up by ${b} a total of ${part} ${part === 1 ? 'time' : 'times'}.`,
      }, a * b)
    }
    if (sign === '÷' && !b) return { hints: [
      'Write the division as a missing multiplication. What would a number times zero have to equal?',
      'Try different multipliers with zero. Can the original number be recovered in exactly one way?',
    ] }
    if (sign === '÷' && a > b && a % b === 0) {
      const part = a > 10 * b ? 10 : a > 5 * b ? 5 : 1
      return guided([
        `How many groups of ${b} fit into ${a}? Start with ${part} × ${b} = ${part * b}.`,
        `Try sharing equally. Subtract ${part * b} from ${a}. Count the extra groups of ${b} and add them to ${part}.`,
      ], {
        prompt: `After taking away ${part * b} from ${a}, how many are left?`,
        value: a - part * b, next: `Divide what is left by ${b}, then add ${part} to count all the groups.`,
        retry: `Count on from ${part * b} to ${a}. How big is the gap?`,
      }, a / b)
    }
    if (sign === '+' || sign === '−' || sign === '-') {
      const plus = sign === '+'
      const jump = b >= 10 ? Math.floor(b / 10) * 10 : Math.floor(b / 2)
      const direction = plus ? 'right' : 'left'
      const landed = plus ? a + jump : a - jump
      if (jump && b !== jump) return guided([
        `Start at ${a}. Split ${b} into ${jump} and ${b - jump} for two jumps on a number line.`,
        `Move ${direction} by ${jump} to reach ${landed}. Move ${b - jump} more in the same direction.`,
      ], {
        prompt: `Where does the first jump land? ${a} ${sign} ${jump} = ?`,
        value: landed, next: `Move ${b - jump} more to the ${direction}.`,
        retry: `Move ${direction} from ${a}. Count only the first ${jump} places.`,
      }, plus ? a + b : a - b)
      return { hints: [`Mark ${a} on a number line. Are you adding or taking away?`,
        `Move ${b} places to the ${direction}. Reverse the jump to check that you land on ${a}.`] }
    }
  }

  const equation = linearEquation(stem)
  if (equation) {
    const { term, factor, sign, amount, total, undo, expression, result } = equation
    const hints = [
      `Get ${term} on its own first. What undoes the ${sign} ${amount} next to it?`,
      factor > 1
        ? `${undo} both sides. Now divide the result of ${expression} by ${factor}.`
        : `${undo} both sides. Put your result back in place of x. Do you get ${total}?`,
    ]
    if (factor === 1 || !Number(amount)) return { hints }
    return guided(hints, {
      prompt: `Before dividing, what should ${term} equal?`,
      value: result, next: `${term} = ${result}. Now divide both sides by ${factor}.`,
      mistake: Number(total) * 2 - result,
      coach: `Use the opposite operation. ${undo} both sides.`,
      retry: `Leave ${term} together for now. Work out ${expression}.`,
    }, result / factor)
  }

  const percent = /^(?:what is |find |calculate )?(\d{1,3})% of (\d{1,6})(?: exercise books)?[?.]?$/i.exec(stem)
  if (percent) {
    const [, rate, whole] = percent
    return guided([
      `The whole is ${whole}. Think of ${rate}% as ${rate} parts out of 100.`,
      `Set up (${whole} × ${rate}) ÷ 100. Multiply first, then move the decimal point two places left.`,
    ], {
      prompt: `Before dividing by 100, what is ${whole} × ${rate}?`,
      value: whole * rate, next: 'Divide that product by 100. Which way does the decimal point move?',
      retry: `Multiply ${whole} by ${rate} as whole numbers. Save the division for later.`,
    }, whole * rate / 100)
  }
  const ratio = /^Share (\d{1,6}) in the ratio ([1-9]\d?):([1-9]\d?)\. How much is the (smaller|larger) share\?$/i.exec(stem)
  if (ratio) {
    const [, total, left, right, size] = ratio
    const parts = Number(left) + Number(right)
    const share = size.toLowerCase() === 'smaller' ? Math.min(left, right) : Math.max(left, right)
    return guided([
      `Draw a bar for ${total}. One person gets ${left} parts and the other gets ${right}. How many parts in all?`,
      `One part is ${total} ÷ (${left} + ${right}). Multiply that by the ${size} number in the ratio.`,
    ], {
      prompt: 'How many equal parts make the whole bar?',
      value: parts, next: `Divide ${total} by ${parts} to find one part. How many parts make the ${size} share?`,
      retry: `Count both sections together. Add ${left} and ${right}.`,
    }, total * share / parts)
  }
  const time = /^How many minutes are there in (\d{1,3}) hours? (\d{1,2}) minutes\?$/i.exec(stem)
  if (time) return guided([
    'Change the hours to minutes first. Each hour is a group of 60 minutes.',
    `Work out ${time[1]} × 60. Then add the extra ${time[2]} minutes.`,
  ], {
    prompt: 'How many minutes come from the hours alone?',
    value: time[1] * 60, next: `Now add the extra ${time[2]} minutes.`,
    retry: `Count ${time[1]} lots of 60. Leave the extra minutes out for now.`,
  }, time[1] * 60 + Number(time[2]))
}

export function mathsHints({ question, class_level }) {
  const stem = cleanStem(question)
  const guide = numberGuide(stem, class_level)
  if (guide) return guide.hints
  if (!stem.includes('=') && /[<>≤≥]/.test(stem) && /\b(?:solve|inequality|solutions?)\b/i.test(stem)) return [
    'Collect terms with the unknown on one side. Track the sign of its coefficient.',
    'Reverse the inequality when multiplying or dividing by a negative. Test a value inside your range.',
  ]
  if (/^simplify:? \d*[a-z](?:\s*[+−-]\s*\d*[a-z])+[.?]?$/i.test(stem)) return [
    'Group terms with the same letter. Keep the sign in front of each term.',
    'Add or subtract the numbers in front of each matching letter. Keep the letter unchanged.',
  ]
  if (/÷\s*10[¹²³⁴⁵⁶⁷⁸⁹][?.]?$/.test(stem)) return [
    'The small raised number counts the factors of ten in the divisor.',
    'Each division by ten moves the decimal point one place left. Add zeros where needed.',
  ]
  if (/[⁰¹²³⁴⁵⁶⁷⁸⁹].*[×÷].*[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(stem) && !/[a-z]²/i.test(stem)) return [
    'Look at the small raised numbers. They count repeated factors. Which powers have the same base?',
    'For a shared base, add exponents when multiplying and subtract them when dividing. Handle other factors apart.',
  ]
  if (/\b(chance|probability)\b[^.?]*\bor\b[^.?]*\?$/i.test(stem)) return [
    'Could both events happen at once? Draw two circles and mark any overlap.',
    'Add the two probabilities. If they overlap, subtract the probability of both happening once.',
  ]
  const polygon = /^One interior angle of an? (triangle|quadrilateral|pentagon|hexagon|heptagon|octagon) is (\d{1,3})°\. What is the sum of the remaining interior angles\?$/i.exec(stem)
  if (polygon) return [
    `Count the sides of the ${polygon[1]}. Subtract 2 to get the number of triangles from one corner.`,
    `Multiply that count by 180° to get the total inside the shape. Then subtract the known ${polygon[2]}°.`,
  ]
  if (/^factori[sz]e:? x²\s*[+−-]\s*\d*x\s*[+−-]\s*\d+[.?]?$/i.test(stem)) return [
    'Find two signed numbers whose product is the constant and whose sum is the coefficient of x.',
    'Put one number next to x in each bracket. Expand the brackets and check all three terms.',
  ]
  const fraction = /^(?:What is |Convert )?(\d{1,3})\/([1-9]\d{0,2}) (?:written )?(?:as|to) a (decimal|percentage)[?.]?$/i.exec(stem)
  if (fraction) {
    const [, top, bottom, form] = fraction
    return [
      `The fraction bar means division. Put ${top} first in ${top} ÷ ${bottom}.`,
      form.toLowerCase() === 'decimal'
        ? `Write ${top} as ${top}.00 and keep dividing by ${bottom}. Add more decimal zeros if you need them.`
        : `Multiply the result of ${top} ÷ ${bottom} by 100. Remember to write the percent sign.`,
    ]
  }
  const fractions = /^(?:What is |Calculate )?(\d{1,2})\/([1-9]\d?)\s*([+−×÷-])\s*(\d{1,2})\/([1-9]\d?)(?: in simplest form)?[?.]?$/i.exec(stem)
  if (fractions) {
    const [, a, b, sign, c, d] = fractions
    if (sign === '÷' && Number(c) === 0) return
    if (sign === '×' || sign === '÷') return [
      sign === '×' ? 'Multiply the two top numbers together, then the two bottom numbers.'
        : `Turn division into multiplication by flipping the second fraction to ${d}/${c}.`,
      sign === '×' ? `Write (${a} × ${c}) over (${b} × ${d}). Cancel common factors before multiplying.`
        : `Multiply ${a}/${b} by ${d}/${c}. Multiply across the tops and across the bottoms, then simplify.`,
    ]
    return [
      `The pieces need to be the same size. Find a number that both ${b} and ${d} divide into.`,
      `Rewrite both fractions with that denominator. ${sign === '+' ? 'Add' : 'Subtract'} the tops and keep the bottom. Simplify.`,
    ]
  }
  const power = /^(?:What is )?(\d{1,3})\^([2-9])\?$/i.exec(stem)
  if (power) return [
    `The exponent tells you how many copies of ${power[1]} to multiply together.`,
    `Write ${power[2]} copies of ${power[1]} with × between them. Multiply the first two, then continue.`,
  ]
}
