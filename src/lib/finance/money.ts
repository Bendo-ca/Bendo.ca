const MONEY_PATTERN = /^-?\d+(?:\.\d{1,4})?$/;

export function toMinorUnits(value: string | number, scale = 2): bigint {
  const text = typeof value === "number" ? value.toFixed(scale) : value.trim();
  if (!MONEY_PATTERN.test(text)) {
    throw new Error("Invalid monetary amount");
  }

  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [whole, fraction = ""] = unsigned.split(".");
  const padded = `${fraction}${"0".repeat(scale)}`;
  const nextDigit = Number(padded[scale] || "0");
  let minor = BigInt(whole) * 10n ** BigInt(scale);
  minor += BigInt(padded.slice(0, scale) || "0");
  if (nextDigit >= 5) minor += 1n;
  return negative ? -minor : minor;
}

export function fromMinorUnits(value: bigint, scale = 2): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const divisor = 10n ** BigInt(scale);
  const whole = absolute / divisor;
  const fraction = (absolute % divisor).toString().padStart(scale, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

export function minorUnitsToNumber(value: bigint, scale = 2): number {
  return Number(fromMinorUnits(value, scale));
}

export function multiplyMinor(
  amount: bigint,
  numerator: bigint,
  denominator: bigint,
): bigint {
  if (denominator === 0n) throw new Error("Cannot divide by zero");
  const product = amount * numerator;
  const sign = product < 0n ? -1n : 1n;
  const absolute = product < 0n ? -product : product;
  const quotient = absolute / denominator;
  const remainder = absolute % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  return rounded * sign;
}

export function percent(numerator: bigint, denominator: bigint): number | null {
  if (denominator === 0n) return null;
  return Number((numerator * 1_000_000n) / denominator) / 10_000;
}

export function serializeMoney<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, item) =>
      typeof item === "bigint" ? fromMinorUnits(item) : item,
    ),
  ) as T;
}
