import { multiplyMinor } from "./money";

export type PaymentFrequency =
  | "weekly"
  | "accelerated_weekly"
  | "biweekly"
  | "accelerated_biweekly"
  | "semimonthly"
  | "monthly"
  | "quarterly"
  | "annual"
  | "custom";

export type CompoundingConvention =
  | "monthly"
  | "semi_annual_not_in_advance"
  | "annual";

export interface MortgageScheduleInput {
  principalMinor: bigint;
  annualRateBasisPoints: number;
  amortizationPayments: number;
  paymentFrequency: PaymentFrequency;
  compoundingConvention: CompoundingConvention;
  firstPaymentDate: Date;
  regularPaymentMinor?: bigint;
  customPaymentsPerYear?: number;
}

export interface MortgageScheduleLine {
  paymentNumber: number;
  scheduledDate: Date;
  openingBalanceMinor: bigint;
  paymentMinor: bigint;
  interestMinor: bigint;
  principalMinor: bigint;
  additionalPrincipalMinor: bigint;
  feesMinor: bigint;
  closingBalanceMinor: bigint;
  status: "projected";
}

function paymentsPerYear(input: MortgageScheduleInput): number {
  if (input.paymentFrequency === "custom") {
    if (!input.customPaymentsPerYear || input.customPaymentsPerYear < 1) {
      throw new Error("Custom payment frequency requires payments per year");
    }
    return input.customPaymentsPerYear;
  }
  return {
    weekly: 52,
    accelerated_weekly: 52,
    biweekly: 26,
    accelerated_biweekly: 26,
    semimonthly: 24,
    monthly: 12,
    quarterly: 4,
    annual: 1,
  }[input.paymentFrequency];
}

function periodicRate(input: MortgageScheduleInput): number {
  const annualRate = input.annualRateBasisPoints / 10_000;
  const periods = paymentsPerYear(input);
  if (input.compoundingConvention === "semi_annual_not_in_advance") {
    return Math.pow(1 + annualRate / 2, 2 / periods) - 1;
  }
  if (input.compoundingConvention === "monthly") {
    return Math.pow(1 + annualRate / 12, 12 / periods) - 1;
  }
  return Math.pow(1 + annualRate, 1 / periods) - 1;
}

function calculatedPayment(input: MortgageScheduleInput, rate: number): bigint {
  if (input.regularPaymentMinor !== undefined) return input.regularPaymentMinor;
  if (rate === 0) {
    return multiplyMinor(input.principalMinor, 1n, BigInt(input.amortizationPayments));
  }
  const principal = Number(input.principalMinor);
  const payment = principal * (rate / (1 - Math.pow(1 + rate, -input.amortizationPayments)));
  return BigInt(Math.round(payment));
}

function nextDate(date: Date, frequency: PaymentFrequency): Date {
  const next = new Date(date);
  if (frequency === "weekly" || frequency === "accelerated_weekly") {
    next.setUTCDate(next.getUTCDate() + 7);
  } else if (frequency === "biweekly" || frequency === "accelerated_biweekly") {
    next.setUTCDate(next.getUTCDate() + 14);
  } else if (frequency === "semimonthly") {
    next.setUTCDate(next.getUTCDate() + 15);
  } else {
    const months = frequency === "quarterly" ? 3 : frequency === "annual" ? 12 : 1;
    next.setUTCMonth(next.getUTCMonth() + months);
  }
  return next;
}

export function generateMortgageSchedule(
  input: MortgageScheduleInput,
): MortgageScheduleLine[] {
  if (input.principalMinor <= 0n) throw new Error("Principal must be positive");
  if (input.amortizationPayments < 1) {
    throw new Error("Amortization must include at least one payment");
  }
  const rate = periodicRate(input);
  const scheduledPayment = calculatedPayment(input, rate);
  const lines: MortgageScheduleLine[] = [];
  let balance = input.principalMinor;
  let date = new Date(input.firstPaymentDate);

  for (let number = 1; number <= input.amortizationPayments && balance > 0n; number++) {
    const interest = BigInt(Math.round(Number(balance) * rate));
    const payment =
      number === input.amortizationPayments || scheduledPayment > balance + interest
        ? balance + interest
        : scheduledPayment;
    const principal = payment - interest;
    const closing = balance - principal;
    lines.push({
      paymentNumber: number,
      scheduledDate: new Date(date),
      openingBalanceMinor: balance,
      paymentMinor: payment,
      interestMinor: interest,
      principalMinor: principal,
      additionalPrincipalMinor: 0n,
      feesMinor: 0n,
      closingBalanceMinor: closing,
      status: "projected",
    });
    balance = closing;
    date = nextDate(date, input.paymentFrequency);
  }

  return lines;
}
