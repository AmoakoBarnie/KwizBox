"""Independent checks for KwizBox's basic mathematics templates."""
from decimal import Decimal, ROUND_HALF_UP
from fractions import Fraction
import math
import re
from statistics import multimode


def numeric(value):
    text = re.sub(r"^[A-D]\. ", "", value.strip())
    text = re.sub(r"^(?:GHS |x\s*=\s*)|(?: (?:cm²|cm|km/h|minutes|degrees)|°)$", "", text)
    standard = re.fullmatch(r"(\d+(?:\.\d+)?) × 10\^(-?\d{1,2})", text)
    if standard:
        return Fraction(standard[1]) * Fraction(10) ** int(standard[2])
    try:
        return Fraction(text.replace("−", "-"))
    except (ValueError, ZeroDivisionError):
        return None


def ratio_problem(stem):
    match = re.fullmatch(
        r"Share (\d+) in the ratio (\d+):(\d+)\. How much is the smaller share\?", stem
    )
    return tuple(map(int, match.groups())) if match else None


def expected_value(question):
    """Return the exact target, or None if the prompt needs individual review."""
    stem = question.removeprefix("What is the correct answer? ").strip()
    standard = re.fullmatch(r"Write (\d+) in standard form\.", stem)
    if standard:
        return int(standard[1])
    significant = re.fullmatch(r"Round (\d+(?:\.\d+)?) to two significant figures\.", stem)
    if significant:
        number = Decimal(significant[1])
        return number.quantize(Decimal(1).scaleb(number.adjusted() - 1), rounding=ROUND_HALF_UP)
    calculation = re.fullmatch(
        r"Calculate (\d+(?:\.\d+)?) ([+×÷]) (\d+(?:\.\d+)?)\. Round the answer to two decimal places\.",
        stem,
    )
    ribbon = re.fullmatch(
        r"A (\d+(?:\.\d+)?) m ribbon is cut into (\d+) equal pieces\. "
        r"How long is each piece in metres, to two decimal places\?", stem,
    )
    if calculation or ribbon:
        if calculation:
            left, operator, right = calculation.groups()
        else:
            left, right = ribbon.groups()
            operator = "÷"
        a, b = Decimal(left), Decimal(right)
        if operator == "÷" and b == 0:
            return None
        result = a / b if operator == "÷" else (a + b if operator == "+" else a * b)
        return result.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    match = re.fullmatch(
        r"(?:What is |Calculate:? )?(-?\d+(?:[./]\d+)?)\s*([+×÷−*-])\s*"
        r"(\d+(?:[./]\d+)?)(?:\s*=)?\s*\?", stem, re.I
    )
    if match:
        left, operator, right = match.groups()
        a, b = numeric(left), numeric(right)
        if a is None or b is None:
            return None
        if operator == "÷":
            return a / b if b else None
        if operator == "+":
            return a + b
        if operator in ("×", "*"):
            return a * b
        return a - b

    place = re.fullmatch(
        r"What is the value of the digit in the (units|tens|hundreds|thousands) place in (\d+)\?", stem
    )
    if place:
        unit = {"units": 1, "tens": 10, "hundreds": 100, "thousands": 1000}[place[1]]
        return int(place[2]) // unit % 10 * unit
    ratio = ratio_problem(stem)
    equal = re.fullmatch(r"Share (\d+) in the ratio (\d+):\2\. How much is each share\?", stem)
    if equal and int(equal[2]):
        return Fraction(int(equal[1]), 2)
    if ratio:
        total, first, second = ratio
        if first == second or min(first, second) == 0:
            return None
        return Fraction(total * min(first, second), first + second)

    rectangle = re.fullmatch(r"What is the (perimeter|area) of a rectangle (\d+) cm by (\d+) cm\?", stem)
    if rectangle:
        length, width = int(rectangle[2]), int(rectangle[3])
        return 2 * (length + width) if rectangle[1] == "perimeter" else length * width

    rounded = re.fullmatch(r"Round (\d+(?:\.\d+)?) to the nearest whole number\.?", stem)
    if rounded:
        return int(Decimal(rounded[1]).to_integral_value(rounding=ROUND_HALF_UP))

    equation = re.fullmatch(
        r"(?:If |Solve: |Solve for x: )(\d*)x ([-+−]) (\d+) = (\d+)(?:, what is x\?|\.?)", stem
    )
    if equation:
        factor = int(equation[1] or 1)
        constant = int(equation[3]) * (1 if equation[2] == "+" else -1)
        return Fraction(int(equation[4]) - constant, factor) if factor else None

    data = re.fullmatch(r"What is the (mean|mode) of these numbers: (\d+(?:, \d+)+)\?", stem)
    if data:
        numbers = list(map(int, data[2].split(", ")))
        if data[1] == "mean":
            return Fraction(sum(numbers), len(numbers))
        modes = multimode(numbers)
        return modes[0] if len(modes) == 1 else None

    if re.fullmatch(r"Add these amounts: GHS \d+(?: \+ GHS \d+)+\.", stem):
        return sum(map(int, re.findall(r"\d+", stem)))
    if re.fullmatch(r"What is \d+ \+ \d+ \+ \d+\?", stem):
        return sum(map(int, re.findall(r"\d+", stem)))
    numbers = list(map(int, re.findall(r"\d+", stem)))
    simplified = re.fullmatch(r"Simplify the fraction (\d+)/([1-9]\d*)[.?]", stem)
    if simplified:
        return Fraction(*numbers)
    angles = re.fullmatch(
        r"One (?:interior )?angle of a[n]? (\w+) is (\d+)(?: degrees|°)\. "
        r"What is the sum of the remaining (?:interior )?angles\?", stem
    )
    total = re.fullmatch(r"What is the sum of the interior angles of a[n]? (\w+)\?", stem)
    if angles or total:
        polygon = (angles or total)[1]
        sides = {"triangle": 3, "quadrilateral": 4, "pentagon": 5, "hexagon": 6,
                 "heptagon": 7, "octagon": 8}.get(polygon)
        if sides:
            return (sides - 2) * 180 - (int(angles[2]) if angles else 0)
    if re.fullmatch(r"What is the mean of \d+(?:, \d+)+\?", stem):
        return Fraction(sum(numbers), len(numbers))
    if re.fullmatch(r"What is \d+% of \d+\?", stem):
        return Fraction(numbers[0] * numbers[1], 100)
    if re.fullmatch(r"What is \d+/[1-9]\d* as a decimal\?", stem):
        return Fraction(*numbers)
    if re.fullmatch(r"A triangle has base \d+ cm and height \d+ cm\. What is its area\?", stem):
        return Fraction(numbers[0] * numbers[1], 2)
    if re.fullmatch(r"How many minutes are there in \d+ hours? \d+ minutes\?", stem):
        return numbers[0] * 60 + numbers[1]
    if re.fullmatch(r"What is \d+\^[2-4]\?", stem):
        return numbers[0] ** numbers[1]
    if re.fullmatch(r"A car travels \d+ km in [1-9]\d* hours?\. What is its average speed\?", stem):
        return Fraction((Decimal(numbers[0]) / numbers[1]).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))
    if re.fullmatch(
        r"A right triangle has legs \d+ cm and \d+ cm\. What is the length of the hypotenuse\? "
        r"\(to 2 d\.p\.\)\.?", stem
    ):
        return Fraction(f"{math.hypot(*numbers[:2]):.2f}")
    return None
