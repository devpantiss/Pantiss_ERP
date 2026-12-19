import assert from "node:assert/strict";
import test from "node:test";
import { createSalaryRecords } from "../src/features/finance/salaryData.ts";
import { salaryHeads, payTotals, payInWords } from "../src/features/hr/payslip.ts";

test("payslip heads reconcile with monthly payroll", () => {
  for (const record of createSalaryRecords()) {
    assert.equal(payTotals(salaryHeads(record)).net, record.netPay);
  }
});

test("custom heads add and subtract in paise", () => {
  const heads = salaryHeads();
  heads.earnings[0].amount = "100.10";
  heads.earnings.push({ id: "bonus", label: "Bonus", amount: "0.20" });
  heads.deductions[0].amount = "0.29";
  assert.deepEqual(payTotals(heads), { gross: 100.3, withheld: 0.29, net: 100.01 });
  assert.equal(payTotals({ ...heads, deductions: [] }).net, 100.3);
});

test("printed net pay uses Indian currency units and includes paise", () => {
  assert.equal(payInWords(115300), "One lakh fifteen thousand three hundred rupees only");
  assert.equal(payInWords(10000000.42), "One crore rupees and forty-two paise only");
  assert.equal(payInWords(1.01), "One rupee and one paisa only");
  assert.equal(payInWords(0), "Zero rupees only");
});
