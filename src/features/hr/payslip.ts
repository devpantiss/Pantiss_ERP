import type { SalaryRecord } from "../finance/salaryData";

export type PayHead = { id: string; label: string; amount: string };

export function salaryHeads(record?: SalaryRecord) {
  const head = (label: string, amount?: number): PayHead => ({
    id: label, label, amount: amount?.toString() ?? "",
  });
  return {
    earnings: [head("Basic + HRA", record?.basicHra), head("Allowances", record?.allowance ?? 0)],
    deductions: [
      head("Provident fund", record?.pfDeduction ?? 0),
      head("ESI", record?.esiDeduction ?? 0),
      head("TDS", record?.tdsDeduction ?? 0),
    ],
  };
}

export function payTotals({ earnings, deductions }: ReturnType<typeof salaryHeads>) {
  const sum = (rows: PayHead[]) => rows.reduce((total, row) => total + Math.round(Number(row.amount) * 100), 0);
  const gross = sum(earnings);
  const withheld = sum(deductions);
  return { gross: gross / 100, withheld: withheld / 100, net: (gross - withheld) / 100 };
}

const small = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const scales = [[10000000, "crore"], [100000, "lakh"], [1000, "thousand"], [100, "hundred"]] as const;

function words(value: number): string {
  if (value < 20) return small[value];
  for (const [unit, label] of scales) {
    if (value >= unit) {
      const rest = value % unit;
      return `${words(Math.floor(value / unit))} ${label}${rest ? " " + words(rest) : ""}`;
    }
  }
  return tens[Math.floor(value / 10)] + (value % 10 ? "-" + small[value % 10] : "");
}

export function payInWords(amount: number) {
  const total = Math.round(amount * 100);
  if (!Number.isSafeInteger(total) || total < 0) return "—";
  const rupees = Math.floor(total / 100);
  const paise = total % 100;
  const text = `${words(rupees)} ${rupees === 1 ? "rupee" : "rupees"}`;
  return text[0].toUpperCase() + text.slice(1)
    + (paise ? ` and ${words(paise)} ${paise === 1 ? "paisa" : "paise"}` : "") + " only";
}
