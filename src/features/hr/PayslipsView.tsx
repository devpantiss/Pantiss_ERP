import { useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Printer, X } from "lucide-react";
import { payrollMonths, salaryMonthLabel } from "../finance/salaryData";
import { useSalaryRecords } from "../finance/useSalaryRecords";
import { areaName } from "./components";
import type { HRState } from "./model";
import { payInWords, payTotals, salaryHeads, type PayHead } from "./payslip";
import "./payslip.css";

const decimal = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const fields = {
  name: "Employee name", code: "Employee code", designation: "Designation",
  department: "Department", location: "Work location", days: "Paid days",
};
const groups = { earnings: "Earnings", deductions: "Deductions" };

export function PayslipsView({ data }: { data: HRState }) {
  const { records, error } = useSalaryRecords("hr");
  const [month, setMonth] = useState(payrollMonths[0]);
  const [employeeId, setEmployeeId] = useState(records.find(r => r.month === month)?.id ?? "");
  const [edited, setEdited] = useState(false);
  const employee = data.employees.find(e => e.id === employeeId);
  const record = records.find(r => r.month === month && r.id === employeeId);

  function changeSource(id: string, period: string) {
    if (edited && !window.confirm("Discard edits and load the new payslip?")) return;
    setEmployeeId(id);
    setMonth(period);
    setEdited(false);
  }

  return <>
    {error && <p className="hr-error" role="alert">{error}</p>}
    <div className="cxo-panel slip-source">
      <label>Employee<select className="hr-field" value={employeeId} onChange={e => changeSource(e.target.value, month)}>
        <option value="">Enter manually</option>
        {data.employees.map(e => <option key={e.id} value={e.id}>{e.name} · {e.id}</option>)}
      </select></label>
      <label>Pay month<input className="hr-field" type="month" required min="1900-01" max="9999-12" form="slip-form" value={month} onChange={e => changeSource(employeeId, e.target.value)} /></label>
      <button className="hr-primary focus-ring" form="slip-form"><Printer size={16} />Print / Save PDF</button>
    </div>
    <p className="hr-description my-3">{record ? `Monthly payroll · ${record.status}` : "No payroll loaded · Enter amounts manually"}. Edits apply only to this preview and are cleared on leaving.</p>
    <PayslipEditor key={employeeId + ":" + month} month={month} onEdit={() => setEdited(true)}
      initialHeads={salaryHeads(record)}
      initialDetails={{
        name: record?.name ?? employee?.name ?? "", code: employeeId,
        designation: record?.designation ?? data.designations.find(d => d.id === employee?.designationId)?.title ?? "",
        department: record?.department ?? (employee ? areaName(employee.areaId) : ""),
        location: record?.location ?? "", days: record?.workingDays.toString() ?? "",
      }} />
  </>;
}

function PayslipEditor({ month, initialDetails, initialHeads, onEdit }: {
  month: string; initialDetails: Record<keyof typeof fields, string>;
  initialHeads: ReturnType<typeof salaryHeads>; onEdit: () => void;
}) {
  const [details, setDetails] = useState(initialDetails);
  const [heads, setHeads] = useState(initialHeads);
  const { gross, withheld, net } = payTotals(heads);
  const invalid = gross <= 0 || net < 0;
  const entries = Object.keys(fields) as (keyof typeof fields)[];
  const sections = Object.keys(groups) as (keyof typeof groups)[];
  const lastDay = month ? new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate() : 31;

  const rowCount = Math.max(heads.earnings.length, heads.deductions.length);
  const paper = <article className="slip-paper">
    <header>
      <img src="/pantiss-logo.png" alt="Pantiss Group of Non-Profits" />
      <div>
        <h3>Payslip</h3>
        <p>{month && salaryMonthLabel(month)}</p>
        <small>Ref. {month && details.code.trim() ? `PS/${month.replace("-", "")}/${details.code.trim()}` : "—"}</small>
      </div>
    </header>
    <div className="slip-person">
      <div>
        <h4>{details.name.trim() || "Employee name"}</h4>
        <p>{details.designation.trim() || "Designation"}</p>
      </div>
      <div><span>Employee code</span><strong>{details.code.trim() || "—"}</strong></div>
    </div>
    <dl>
      <div><dt>Department</dt><dd>{details.department.trim() || "—"}</dd></div>
      <div><dt>Work location</dt><dd>{details.location.trim() || "—"}</dd></div>
      <div><dt>Calendar days</dt><dd>{month ? lastDay : "—"}</dd></div>
      <div><dt>Paid days</dt><dd>{details.days || "—"}</dd></div>
    </dl>
    <div className="slip-tables">{sections.map(group => <table key={group} aria-label={groups[group]}>
      <thead><tr><th scope="col">{groups[group]}</th><th scope="col">Amount (₹)</th></tr></thead>
      <tbody>{heads[group].map(row => <tr key={row.id}>
        <th scope="row">{row.label || "—"}</th><td>{decimal.format(Number(row.amount))}</td>
      </tr>)}
      {heads[group].length === 0 && <tr><td colSpan={2}>No deductions</td></tr>}
      {Array.from({ length: rowCount - Math.max(1, heads[group].length) }, (_, index) =>
        <tr className="slip-spacer" aria-hidden="true" key={index}><td colSpan={2}>&nbsp;</td></tr>)}
      </tbody>
      <tfoot><tr><th scope="row">{group === "earnings" ? "Gross earnings" : "Total deductions"}</th>
        <td>{currency.format(group === "earnings" ? gross : withheld)}</td></tr></tfoot>
    </table>)}</div>
    <div className="slip-settlement">
      <div className="slip-net"><strong>Net pay</strong>
        <b>{currency.format(net)}</b>
      </div>
      <p><span>Amount in words</span>{payInWords(net)}</p>
    </div>
    <footer>
      <p>This payslip was generated electronically. For queries, contact Human Resources.</p>
      <div><strong>Pantiss Group of Non-Profits</strong><span>Private &amp; confidential</span></div>
    </footer>
  </article>;

  return <form className="slip-layout" id="slip-form" autoComplete="off" onChange={onEdit}
    onSubmit={event => { event.preventDefault(); if (invalid) event.currentTarget.querySelector<HTMLElement>("[role=alert]")?.focus(); else window.print(); }}>
    <div className="cxo-panel slip-editor">
      <h3>Employee details</h3>
      <div className="slip-details">{entries.map(key => <label key={key}>{fields[key]}
        <input className="hr-field" required={["name", "code", "designation", "days"].includes(key)}
          {...(key === "days" ? { type: "number", min: 0, max: lastDay, step: 0.5 } : { pattern: ".*\\S.*", maxLength: 80 })}
          value={details[key]} onChange={e => setDetails({ ...details, [key]: e.target.value })} />
      </label>)}</div>
      {sections.map(group => <HeadEditor key={group} title={groups[group]} rows={heads[group]}
        minimum={group === "earnings" ? 1 : 0} update={rows => { onEdit(); setHeads({ ...heads, [group]: rows }); }} />)}
    </div>
    <section className="slip-preview">
      <h3>Live preview</h3>
      {invalid && <p tabIndex={-1} className="hr-error" role="alert">{net < 0 ? "Deductions exceed earnings." : "Enter earnings above zero to print."}</p>}
      {paper}
    </section>
    {createPortal(<div className="slip-print">{!invalid && paper}</div>, document.body)}
  </form>;
}

function HeadEditor({ title, rows, minimum, update }: {
  title: string; rows: PayHead[]; minimum: number; update: (rows: PayHead[]) => void;
}) {
  function change(id: string, patch: Partial<PayHead>) {
    update(rows.map(row => row.id === id ? { ...row, ...patch } : row));
  }
  return <section>
    <div className="slip-heading"><h3>{title}</h3>
      <button type="button" className="focus-ring" aria-label={`Add ${title} head`} onClick={() => update([...rows, { id: crypto.randomUUID(), label: "", amount: "" }])}><Plus size={15} />Add head</button>
    </div>
    {rows.map((row, i) => <div key={row.id} className="slip-row">
      <input className="hr-field" aria-label={`${title} head ${i + 1}`} required pattern=".*\S.*" maxLength={60} placeholder="Head name" value={row.label} onChange={e => change(row.id, { label: e.target.value })} />
      <input className="hr-field" aria-label={`${title} amount ${i + 1} in rupees`} type="number" required min="0" max="999999999" step="0.01" placeholder="₹ 0.00" value={row.amount} onChange={e => change(row.id, { amount: e.target.value })} />
      <button type="button" className="focus-ring" disabled={rows.length <= minimum} aria-label={`Remove ${title} head ${i + 1}`} onClick={() => update(rows.filter(item => item.id !== row.id))}><X size={16} /></button>
    </div>)}
  </section>;
}
