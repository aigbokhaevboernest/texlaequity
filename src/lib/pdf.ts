// PDF receipts and statements. jsPDF is loaded on demand so it never slows
// down the normal pages. Amounts print with the currency CODE (not a symbol)
// because the built-in PDF fonts can't draw symbols such as ₦ or ₹.

export interface PdfTx {
  id: string;
  type: string;
  method: string | null;
  amount_usd: number | string;
  status: string;
  created_at: string;
}

export interface PdfUser {
  name: string;
  email: string;
  currency: string;
}

const BRAND = "Tesla Equity";
const SUPPORT = "support@teslagrowthequity.com";

const money = (n: number, cur: string) =>
  `${cur} ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ref = (id: string) => id.slice(0, 8).toUpperCase();
const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const dt = (iso: string) => new Date(iso).toLocaleString();

async function newDoc() {
  const { jsPDF } = await import("jspdf");
  return new jsPDF({ unit: "pt", format: "a4" });
}

function header(doc: any, title: string) {
  doc.setFillColor(227, 25, 55);
  doc.rect(0, 0, 595, 6, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(20, 20, 20);
  doc.text(BRAND, 48, 56);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(title, 547, 56, { align: "right" });
  doc.setDrawColor(225, 225, 225);
  doc.line(48, 70, 547, 70);
}

function footer(doc: any) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8.5);
    doc.setTextColor(140, 140, 140);
    doc.text(`${BRAND} · ${SUPPORT}`, 48, 812);
    doc.text(`Page ${i} of ${pages}`, 547, 812, { align: "right" });
  }
}

function save(doc: any, name: string) {
  footer(doc);
  doc.save(name);
}

/** One receipt for a single transaction. */
export async function downloadReceipt(tx: PdfTx, user: PdfUser) {
  const doc = await newDoc();
  header(doc, "Transaction receipt");

  const amount = Number(tx.amount_usd);
  doc.setFontSize(10);
  doc.setTextColor(110, 110, 110);
  doc.text(tx.type === "deposit" ? "DEPOSIT" : tx.type === "withdrawal" ? "WITHDRAWAL" : tx.type.toUpperCase(), 48, 112);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.setTextColor(20, 20, 20);
  doc.text(money(amount, user.currency), 48, 146);

  const status = label(tx.status);
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(
    ["approved", "completed"].includes(tx.status) ? 22 : 120,
    ["approved", "completed"].includes(tx.status) ? 140 : 120,
    ["approved", "completed"].includes(tx.status) ? 80 : 120,
  );
  doc.text(`Status: ${status}`, 48, 168);

  const rows: [string, string][] = [
    ["Reference", ref(tx.id)],
    ["Date", dt(tx.created_at)],
    ["Type", label(tx.type)],
    ["Method", tx.method ? tx.method.replace(/·/g, "-") : "-"],
    ["Account holder", user.name || "-"],
    ["Email", user.email || "-"],
  ];
  let y = 210;
  doc.setFontSize(11);
  for (const [k, v] of rows) {
    doc.setTextColor(120, 120, 120);
    doc.text(k, 48, y);
    doc.setTextColor(20, 20, 20);
    doc.text(String(v), 547, y, { align: "right", maxWidth: 360 });
    doc.setDrawColor(238, 238, 238);
    doc.line(48, y + 10, 547, y + 10);
    y += 32;
  }

  doc.setFontSize(9);
  doc.setTextColor(140, 140, 140);
  doc.text(
    "This receipt is generated from your account records. Questions? Contact support and quote the reference above.",
    48, y + 16, { maxWidth: 499 },
  );
  save(doc, `Receipt-${ref(tx.id)}.pdf`);
}

/** Statement listing every transaction in the given period. */
export async function downloadStatement(txs: PdfTx[], user: PdfUser, periodLabel: string) {
  const doc = await newDoc();
  header(doc, "Account statement");

  doc.setFontSize(11);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "bold");
  doc.text(user.name || user.email, 48, 98);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(110, 110, 110);
  doc.text(`${user.email}  ·  ${periodLabel}  ·  Generated ${new Date().toLocaleDateString()}`, 48, 114);

  const done = txs.filter((t) => ["approved", "completed"].includes(t.status));
  const dep = done.filter((t) => t.type === "deposit").reduce((s, t) => s + Number(t.amount_usd), 0);
  const wd = done.filter((t) => t.type === "withdrawal").reduce((s, t) => s + Number(t.amount_usd), 0);
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text(`Completed deposits: ${money(dep, user.currency)}`, 48, 140);
  doc.text(`Completed withdrawals: ${money(wd, user.currency)}`, 300, 140);

  const cols = { date: 48, ref: 175, type: 245, method: 320, status: 430, amount: 547 };
  let y = 172;
  const head = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(110, 110, 110);
    doc.text("DATE", cols.date, y);
    doc.text("REF", cols.ref, y);
    doc.text("TYPE", cols.type, y);
    doc.text("METHOD", cols.method, y);
    doc.text("STATUS", cols.status, y);
    doc.text("AMOUNT", cols.amount, y, { align: "right" });
    doc.setDrawColor(210, 210, 210);
    doc.line(48, y + 6, 547, y + 6);
    y += 22;
    doc.setFont("helvetica", "normal");
    doc.setTextColor(20, 20, 20);
  };
  head();

  if (txs.length === 0) {
    doc.setTextColor(120, 120, 120);
    doc.text("No transactions in this period.", 48, y);
  }
  for (const t of txs) {
    if (y > 770) { doc.addPage(); header(doc, "Account statement"); y = 100; head(); }
    doc.setFontSize(9);
    doc.text(new Date(t.created_at).toLocaleDateString(), cols.date, y);
    doc.text(ref(t.id), cols.ref, y);
    doc.text(label(t.type), cols.type, y);
    doc.text((t.method ?? "-").replace(/·/g, "-"), cols.method, y, { maxWidth: 100 });
    doc.text(label(t.status), cols.status, y);
    doc.text(money(Number(t.amount_usd), user.currency), cols.amount, y, { align: "right" });
    y += 20;
  }
  save(doc, `Statement-${new Date().toISOString().slice(0, 10)}.pdf`);
}
