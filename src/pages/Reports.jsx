import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3, TrendingUp, Wallet, BedDouble, CalendarDays, Download,
  FileSpreadsheet, FileText, PieChart, Receipt, ArrowUpRight, Clock,
  CircleHelp, X, RefreshCw, Users, AlertTriangle, CheckCircle2
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Reports.css";

const money = value => new Intl.NumberFormat("en-NG", {
  style: "currency", currency: "NGN", maximumFractionDigits: 2
}).format(Number(value || 0));

const dateLabel = value => {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-NG", {
    day: "2-digit", month: "short", year: "numeric"
  });
};

const localDateString = date => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function periodRange(period, customStart, customEnd) {
  const now = new Date();
  const today = localDateString(now);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let from = null;
  let to = today;

  if (period === "today") from = today;
  if (period === "this_week") {
    const day = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - day);
    from = localDateString(start);
  }
  if (period === "this_month") from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  if (period === "last_month") {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    from = localDateString(first);
    to = localDateString(last);
  }
  if (period === "this_year") from = `${now.getFullYear()}-01-01`;
  if (period === "custom") {
    from = customStart || null;
    to = customEnd || today;
  }
  return { from, to };
}

function withinRange(value, range) {
  if (!value) return false;
  const day = String(value).slice(0, 10);
  if (range.from && day < range.from) return false;
  if (range.to && day > range.to) return false;
  return true;
}

function downloadCsv(filename, rows) {
  const escape = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const csv = rows.map(row => row.map(escape).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const { workspaceResponse } = useWorkspace();
  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id;

  const [period, setPeriod] = useState("this_month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [activeReport, setActiveReport] = useState(null);

  const loadReports = async (quiet = false) => {
    if (!hotelId) {
      setLoading(false);
      setReportData(null);
      return;
    }
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const result = await apiRequest(`/api/reports?hotel_id=${encodeURIComponent(hotelId)}`);
      setReportData(result || null);
    } catch (err) {
      setError(err.message || "Unable to load hotel reports.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadReports();
    // The workspace ID is the only external dependency for this request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotelId]);

  const range = useMemo(
    () => periodRange(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const filtered = useMemo(() => {
    const payments = (reportData?.payments || []).filter(item =>
      item.payment_status === "recorded" &&
      ["verified", "not_required"].includes(item.verification_status) &&
      withinRange(item.created_at, range)
    );
    const expenses = (reportData?.expenses || []).filter(item =>
      withinRange(item.expense_date || item.created_at, range)
    );
    const bookings = (reportData?.bookings || []).filter(item => withinRange(item.created_at, range));
    const revenue = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const expenditure = expenses.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const categories = Object.values(expenses.reduce((groups, item) => {
      const name = item.category || "Other";
      if (!groups[name]) groups[name] = { name, amount: 0, count: 0 };
      groups[name].amount += Number(item.amount || 0);
      groups[name].count += 1;
      return groups;
    }, {})).sort((a, b) => b.amount - a.amount);
    return { payments, expenses, bookings, revenue, expenditure, net: revenue - expenditure, categories };
  }, [reportData, range]);

  const summary = reportData?.summary || {};
  const occupancy = summary.total_rooms
    ? (Number(summary.occupied_rooms || 0) / Number(summary.total_rooms)) * 100
    : 0;

  const stats = [
    { label: "Verified Revenue", value: money(filtered.revenue), note: `${filtered.payments.length} verified payment records`, icon: Wallet, color: "blue" },
    { label: "Total Expenses", value: money(filtered.expenditure), note: `${filtered.expenses.length} expense records`, icon: Receipt, color: "purple" },
    { label: "Net Operating Income", value: money(filtered.net), note: "Revenue less recorded expenses", icon: TrendingUp, color: filtered.net >= 0 ? "green" : "red" },
    { label: "Room Occupancy", value: `${occupancy.toFixed(1)}%`, note: `${summary.occupied_rooms || 0} of ${summary.total_rooms || 0} rooms occupied`, icon: BedDouble, color: "gold" }
  ];

  const reports = [
    { title: "Revenue Report", description: "Verified hotel payments and income performance.", icon: Wallet, category: "FINANCIAL", value: money(filtered.revenue), detail: `${filtered.payments.length} verified payments` },
    { title: "Expense Report", description: "Recorded operating expenses and category breakdown.", icon: Receipt, category: "FINANCIAL", value: money(filtered.expenditure), detail: `${filtered.expenses.length} recorded expenses` },
    { title: "Profitability Report", description: "Net operating income after recorded expenses.", icon: TrendingUp, category: "FINANCIAL", value: money(filtered.net), detail: "Verified revenue minus expenses" },
    { title: "Occupancy Report", description: "Current room occupancy and availability.", icon: BedDouble, category: "ROOMS", value: `${occupancy.toFixed(1)}%`, detail: `${summary.available_rooms || 0} rooms currently available` },
    { title: "Booking Report", description: "Reservations, cancellations and booking trends.", icon: CalendarDays, category: "RESERVATIONS", value: String(filtered.bookings.length), detail: `${summary.active_bookings || 0} active bookings overall` },
    { title: "Performance Report", description: "Hotel activity, guests, inventory and maintenance.", icon: Users, category: "PERFORMANCE", value: String(summary.total_guests || 0), detail: `${summary.open_maintenance_tasks || 0} open maintenance tasks` }
  ];

  const selectedReport = reports.find(item => item.title === activeReport);
  const maxCategory = Math.max(1, ...filtered.categories.map(item => item.amount));

  const exportReport = () => {
    const rows = [
      ["HOSPIQ REPORT", hotel.hotel_name || "Hotel Workspace"],
      ["Period", range.from ? `${range.from} to ${range.to || "Present"}` : "All available records"],
      [],
      ["METRIC", "VALUE"],
      ["Verified Revenue (NGN)", filtered.revenue.toFixed(2)],
      ["Total Expenses (NGN)", filtered.expenditure.toFixed(2)],
      ["Net Operating Income (NGN)", filtered.net.toFixed(2)],
      ["Bookings", filtered.bookings.length],
      ["Verified Payments", filtered.payments.length],
      ["Expenses", filtered.expenses.length],
      [],
      ["EXPENSE DATE", "TITLE", "CATEGORY", "PAYMENT METHOD", "AMOUNT (NGN)"],
      ...filtered.expenses.map(item => [item.expense_date, item.title, item.category, item.payment_method, item.amount])
    ];
    downloadCsv(`hospiq-report-${localDateString(new Date())}.csv`, rows);
  };

  return (
    <div className="reports-page">
      <motion.header className="reports-header" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
        <div>
          <div className="reports-eyebrow"><span className="reports-pulse" /> BUSINESS INTELLIGENCE</div>
          <h1>Reports & Analytics</h1>
          <p>Track verified income, operating expenses and hotel performance from your workspace records.</p>
        </div>
        <button className="reports-refresh-button" onClick={() => loadReports(true)} disabled={loading || refreshing}>
          <RefreshCw size={16} className={refreshing ? "reports-spin" : ""} />
          Refresh
        </button>
      </motion.header>

      {error && <div className="reports-error"><AlertTriangle size={18} /><span>{error}</span><button onClick={() => loadReports()}>Try again</button></div>}
      {!hotelId && !loading && <div className="reports-notice"><CircleHelp size={19} /><div><strong>Hotel workspace unavailable</strong><p>Select or connect one hotel workspace to load its reports.</p></div></div>}

      <div className="reports-toolbar">
        <div><h2>Performance Overview</h2><p>{hotel.hotel_name || "Your hotel"} · {range.from ? `${dateLabel(range.from)} – ${dateLabel(range.to)}` : "All available records"}</p></div>
        <div className="reports-period-controls">
          <select value={period} onChange={event => setPeriod(event.target.value)} aria-label="Report period">
            <option value="today">Today</option><option value="this_week">This Week</option><option value="this_month">This Month</option><option value="last_month">Last Month</option><option value="this_year">This Year</option><option value="all_time">All Time</option><option value="custom">Custom Period</option>
          </select>
          {period === "custom" && <div className="reports-custom-dates"><input aria-label="Start date" type="date" value={customStart} onChange={event => setCustomStart(event.target.value)} /><input aria-label="End date" type="date" value={customEnd} min={customStart || undefined} onChange={event => setCustomEnd(event.target.value)} /></div>}
        </div>
      </div>

      <section className="reports-stats-grid">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return <motion.article className="reports-stat-card" key={stat.label} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.07 }}>
            <div className={`reports-stat-icon ${stat.color}`}><Icon size={21} /></div>
            <div className="reports-stat-content"><span>{stat.label}</span><strong>{loading ? "…" : stat.value}</strong><small>{stat.note}</small></div>
          </motion.article>;
        })}
      </section>

      <section className="reports-insight-grid">
        <article className="reports-panel reports-financial-panel">
          <div className="reports-card-heading"><div><h3>Income & Expenditure</h3><p>Financial position for the selected period</p></div><BarChart3 size={20} /></div>
          <div className="reports-financial-bars">
            <div className="reports-financial-row"><div><span>Verified revenue</span><strong>{money(filtered.revenue)}</strong></div><div className="reports-track"><i className="revenue-bar" style={{ width: `${filtered.revenue + filtered.expenditure ? filtered.revenue / (filtered.revenue + filtered.expenditure) * 100 : 0}%` }} /></div></div>
            <div className="reports-financial-row"><div><span>Expenses</span><strong>{money(filtered.expenditure)}</strong></div><div className="reports-track"><i className="expense-bar" style={{ width: `${filtered.revenue + filtered.expenditure ? filtered.expenditure / (filtered.revenue + filtered.expenditure) * 100 : 0}%` }} /></div></div>
          </div>
          <div className={`reports-net-strip ${filtered.net < 0 ? "negative" : ""}`}><span>NET OPERATING INCOME</span><strong>{money(filtered.net)}</strong></div>
        </article>

        <article className="reports-panel">
          <div className="reports-card-heading"><div><h3>Expense Breakdown</h3><p>Spending grouped by category</p></div><PieChart size={20} /></div>
          {filtered.categories.length ? <div className="reports-category-list">{filtered.categories.map(item => <div className="reports-category-row" key={item.name}><div className="reports-category-label"><span>{item.name}</span><strong>{money(item.amount)}</strong></div><div className="reports-track"><i style={{ width: `${item.amount / maxCategory * 100}%` }} /></div><small>{item.count} record{item.count === 1 ? "" : "s"}</small></div>)}</div> : <div className="reports-empty-inline"><Receipt size={25} /><strong>No expenses in this period</strong><span>Expense entries will appear here when recorded.</span></div>}
        </article>
      </section>

      <section className="reports-records-grid">
        <article className="reports-panel">
          <div className="reports-card-heading"><div><h3>Recent Expenses</h3><p>Latest expense records in this period</p></div><Receipt size={19} /></div>
          {filtered.expenses.length ? <div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>Expense</th><th>Date</th><th>Category</th><th>Amount</th></tr></thead><tbody>{filtered.expenses.slice(0, 7).map(item => <tr key={item.id}><td><strong>{item.title}</strong><small>{item.payment_method}</small></td><td>{dateLabel(item.expense_date)}</td><td>{item.category}</td><td>{money(item.amount)}</td></tr>)}</tbody></table></div> : <div className="reports-empty-inline"><Receipt size={24} /><strong>No expense records</strong><span>There are no expenses for the selected period.</span></div>}
        </article>
        <article className="reports-panel">
          <div className="reports-card-heading"><div><h3>Verified Payments</h3><p>Payments counted as recognised revenue</p></div><CheckCircle2 size={19} /></div>
          {filtered.payments.length ? <div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>Payment date</th><th>Payment ID</th><th>Amount</th></tr></thead><tbody>{filtered.payments.slice(0, 7).map(item => <tr key={item.id}><td>{dateLabel(item.created_at)}</td><td><strong>{String(item.id).slice(0, 8).toUpperCase()}</strong></td><td>{money(item.amount)}</td></tr>)}</tbody></table></div> : <div className="reports-empty-inline"><Wallet size={24} /><strong>No verified payments</strong><span>Pending or unverified payments are excluded from revenue.</span></div>}
        </article>
      </section>

      <section className="reports-section">
        <div className="reports-section-heading"><div><h2>Available Reports</h2><p>Open a report for its current period summary.</p></div><span>6 REPORT TYPES</span></div>
        <div className="reports-list-grid">{reports.map((report, index) => { const Icon = report.icon; return <motion.button type="button" className="reports-report-card" key={report.title} onClick={() => setActiveReport(report.title)} whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
          <div className="reports-report-top"><div className="reports-report-icon"><Icon size={22} /></div><ArrowUpRight size={18} /></div><span className="reports-category">{report.category}</span><h3>{report.title}</h3><p>{report.description}</p><div className="reports-report-footer"><Clock size={13} /><strong>{loading ? "Loading…" : report.value}</strong><span>{report.detail}</span></div>
        </motion.button>; })}</div>
      </section>

      <section className="reports-export-section">
        <div className="reports-export-heading"><div className="reports-export-icon"><Download size={22} /></div><div><h2>Export Centre</h2><p>Download a CSV report for the selected period or print this page to PDF.</p></div></div>
        <div className="reports-export-options">
          <button className="reports-export-item" onClick={exportReport}><FileSpreadsheet size={22} /><span><strong>Download CSV</strong><small>Summary and expense details</small></span><Download size={17} /></button>
          <button className="reports-export-item" onClick={() => window.print()}><FileText size={22} /><span><strong>Print / Save as PDF</strong><small>Use your browser's print dialog</small></span><ArrowUpRight size={17} /></button>
        </div>
      </section>

      <div className="reports-footer-note"><BarChart3 size={17} /><span>HOSPIQ Analytics · Revenue includes only recorded payments marked verified or not requiring verification. Expenses are based on recorded expense dates.</span></div>

      <AnimatePresence>{activeReport && selectedReport && <div className="reports-modal-overlay" onClick={() => setActiveReport(null)}><motion.div className="reports-modal" initial={{ opacity: 0, scale: 0.94, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} onClick={event => event.stopPropagation()}>
        <button type="button" className="reports-modal-close" onClick={() => setActiveReport(null)}><X size={20} /></button><div className="reports-modal-icon"><selectedReport.icon size={25} /></div><span className="reports-modal-category">{selectedReport.category}</span><h2>{selectedReport.title}</h2><p>{selectedReport.description}</p><strong className="reports-modal-value">{selectedReport.value}</strong><span className="reports-modal-detail">{selectedReport.detail}</span><button type="button" className="reports-modal-button" onClick={() => setActiveReport(null)}>Close report</button>
      </motion.div></div>}</AnimatePresence>
    </div>
  );
}
