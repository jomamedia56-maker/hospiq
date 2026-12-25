import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Wallet, CreditCard, Banknote, TrendingUp, TrendingDown, Search, Receipt, Plus, X, RefreshCw, ShieldCheck, AlertCircle, CheckCircle2, Clock3 } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Payments.css";

const EMPTY = { booking_id: "", transaction_reference: "", amount: "", payment_method: "cash", payment_notes: "" };
const money = value => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(Number(value || 0));
const dateTime = value => value ? new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—";
const label = value => String(value || "pending").replaceAll("_", " ").replace(/\b\w/g, x => x.toUpperCase());

export default function Payments() {
  const { workspaceResponse } = useWorkspace();
  const workspace = workspaceResponse?.workspaces?.length === 1 ? workspaceResponse.workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || "";
  const role = String(workspace?.membership?.role || workspace?.role || workspaceResponse?.membership?.role || "").toLowerCase();
  const canVerify = ["owner", "manager"].includes(role);
  const [payments, setPayments] = useState([]); const [bookings, setBookings] = useState([]); const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(""); const [tab, setTab] = useState("all"); const [modal, setModal] = useState(false); const [form, setForm] = useState(EMPTY); const [verifying, setVerifying] = useState(null); const [verificationReference, setVerificationReference] = useState("");

  const loadData = useCallback(async () => {
    if (!hotelId) { setLoading(false); setError("Your hotel workspace could not be identified."); return; }
    setLoading(true); setError("");
    try {
      const [paymentResult, bookingResult, expenseResult] = await Promise.all([
        apiRequest(`/api/payments?hotel_id=${encodeURIComponent(hotelId)}`),
        apiRequest(`/api/bookings?hotel_id=${encodeURIComponent(hotelId)}`),
        apiRequest(`/api/expenses?hotel_id=${encodeURIComponent(hotelId)}`)
      ]);
      setPayments(Array.isArray(paymentResult?.payments) ? paymentResult.payments : []);
      setBookings(Array.isArray(bookingResult?.bookings) ? bookingResult.bookings : []);
      setExpenses(Array.isArray(expenseResult?.expenses) ? expenseResult.expenses : Array.isArray(expenseResult) ? expenseResult : []);
    } catch (err) { setError(err.message || "Unable to load financial records."); }
    finally { setLoading(false); }
  }, [hotelId]);
  useEffect(() => { loadData(); }, [loadData]);

  const verified = payments.filter(p => p.payment_status === "recorded" && ["verified", "not_required"].includes(p.verification_status));
  const pending = payments.filter(p => p.verification_status === "pending");
  const revenue = verified.reduce((n,p)=>n+Number(p.amount||0),0);
  const totalExpenses = expenses.reduce((n,e)=>n+Number(e.amount||0),0);
  const filtered = useMemo(() => payments.filter(p => {
    const q = search.trim().toLowerCase(); const booking = bookings.find(b=>b.id===p.booking_id);
    const matches = !q || [p.transaction_reference,p.payment_method,booking?.booking_reference,booking?.guest?.full_name].some(v=>String(v||"").toLowerCase().includes(q));
    return matches && (tab === "all" || (tab === "pending" ? p.verification_status === "pending" : p.payment_status === "recorded" && ["verified","not_required"].includes(p.verification_status)));
  }), [payments, bookings, search, tab]);

  async function submitPayment(e) {
    e.preventDefault(); if(!hotelId)return;
    setSaving(true);setError("");setNotice("");
    try {
      await apiRequest("/api/payments",{method:"POST",body:{...form,hotel_id:hotelId,amount:Number(form.amount)}});
      setModal(false);setForm(EMPTY);setNotice("Payment recorded. Transfers and online payments remain pending until verified by an authorised manager.");await loadData();
    } catch(err){setError(err.message||"Unable to record payment.");}
    finally{setSaving(false);}
  }
  async function verifyPayment(payment) {
    setSaving(true);setError("");setNotice("");
    try {
      await apiRequest(`/api/payments/${encodeURIComponent(payment.id)}/verify`,{method:"POST",body:{hotel_id:hotelId,verification_reference:verificationReference.trim()||null}});
      setVerifying(null);setVerificationReference("");setNotice("Payment verified successfully.");await loadData();
    } catch(err){setError(err.message||"Unable to verify payment.");}
    finally{setSaving(false);}
  }
  const stats = [["Verified Revenue",money(revenue),TrendingUp,"green"],["Total Expenses",money(totalExpenses),TrendingDown,"orange"],["Net Operating Income",money(revenue-totalExpenses),Wallet,"blue"],["Pending Verification",pending.length,Clock3,"purple"]];

  return <div className="pay-page">
    <header className="pay-header"><div><span className="pay-eyebrow">HOTEL OPERATIONS / FINANCE</span><h1>Payments & Expenses</h1><p>Record guest payments, verify transfers and monitor hotel financial activity.</p></div><div className="pay-header-actions"><button className="pay-refresh" onClick={loadData} disabled={loading}><RefreshCw size={15}/> Refresh</button><button className="pay-add-button" onClick={()=>setModal(true)}><Plus size={17}/> Record Payment</button></div></header>
    {error&&<div className="pay-alert error"><AlertCircle size={16}/>{error}<button onClick={()=>setError("")}><X size={14}/></button></div>}{notice&&<div className="pay-alert success"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
    <section className="pay-stats">{stats.map(([title,value,Icon,color],i)=><motion.article key={title} className="pay-stat-card" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:i*.05}}><div className={`pay-stat-icon ${color}`}><Icon size={20}/></div><span>{title}</span><strong>{value}</strong><small>Live financial records</small></motion.article>)}</section>
    <section className="pay-overview"><div className="pay-section-heading"><div><span className="pay-section-label">FINANCIAL SNAPSHOT</span><h2>Income & Expenditure</h2><p>Only verified payments are counted as revenue.</p></div><span className="pay-period">All time</span></div><div className="pay-income-grid"><div className="pay-income-card revenue"><div className="pay-income-top"><div className="pay-income-icon"><TrendingUp size={18}/></div><span>VERIFIED INCOME</span></div><strong>{money(revenue)}</strong><small>{verified.length} verified payment records</small></div><div className="pay-income-card expense"><div className="pay-income-top"><div className="pay-income-icon"><TrendingDown size={18}/></div><span>RECORDED EXPENSES</span></div><strong>{money(totalExpenses)}</strong><small>{expenses.length} expense records</small></div><div className="pay-income-card balance"><div className="pay-income-top"><div className="pay-income-icon"><Wallet size={18}/></div><span>NET OPERATING INCOME</span></div><strong>{money(revenue-totalExpenses)}</strong><small>Verified income less recorded expenses</small></div></div></section>
    <section className="pay-records"><div className="pay-section-heading"><div><h2>Guest Payment Records</h2><p>Review transaction status and verification history.</p></div><span className="pay-secure-label"><ShieldCheck size={14}/> Secure records</span></div><div className="pay-toolbar"><div className="pay-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search reference, booking or guest..."/></div><div className="pay-tabs"><button className={tab==="all"?"active":""} onClick={()=>setTab("all")}>All ({payments.length})</button><button className={tab==="pending"?"active":""} onClick={()=>setTab("pending")}>Pending ({pending.length})</button><button className={tab==="verified"?"active":""} onClick={()=>setTab("verified")}>Verified ({verified.length})</button></div></div>
      {loading?<div className="pay-empty"><span className="pay-spinner"/>Loading payment records...</div>:filtered.length===0?<div className="pay-empty"><Receipt size={30}/><h3>No payment records</h3><p>{payments.length?"No records match your search or filter.":"Guest payments will appear here after they are recorded against a booking."}</p>{!payments.length&&<button className="pay-add-button" onClick={()=>setModal(true)}><Plus size={15}/> Record First Payment</button>}</div>:<div className="pay-table-wrap"><table className="pay-table"><thead><tr><th>Transaction</th><th>Booking / Guest</th><th>Method</th><th>Amount</th><th>Date</th><th>Status</th><th>Action</th></tr></thead><tbody>{filtered.map(p=>{const b=bookings.find(x=>x.id===p.booking_id);const status=p.verification_status||p.payment_status||"pending";return <tr key={p.id}><td><strong>{p.transaction_reference}</strong><small>{String(p.id).slice(0,8)}</small></td><td><strong>{b?.booking_reference||"Booking"}</strong><small>{b?.guest?.full_name||"Guest"}</small></td><td>{label(p.payment_method)}</td><td><strong>{money(p.amount)}</strong></td><td>{dateTime(p.created_at)}</td><td><span className={`pay-status ${status}`}>{label(status)}</span></td><td>{status==="pending"&&canVerify?<button className="pay-verify-button" onClick={()=>{setVerifying(p);setVerificationReference("")}}><CheckCircle2 size={14}/> Verify</button>:status==="pending"?<span className="pay-manager-only">Manager only</span>:<span className="pay-verified-label"><ShieldCheck size={14}/> Verified</span>}</td></tr>})}</tbody></table></div>}
    </section>
    <p className="pay-footnote"><ShieldCheck size={14}/> Bank transfers and online payments remain pending until independently verified by an authorised manager. Pending payments are not included in revenue.</p>
    {modal&&<div className="pay-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setModal(false)}}><form className="pay-modal" onSubmit={submitPayment}><div className="pay-modal-head"><div><span>PAYMENT ENTRY</span><h2>Record Guest Payment</h2></div><button type="button" onClick={()=>setModal(false)}><X size={19}/></button></div><div className="pay-form-grid"><label className="wide">Booking *<select required value={form.booking_id} onChange={e=>setForm({...form,booking_id:e.target.value})}><option value="">Select booking</option>{bookings.filter(b=>!["cancelled"].includes(String(b.status).toLowerCase())).map(b=><option key={b.id} value={b.id}>{b.booking_reference||String(b.id).slice(0,8)} — {b.guest?.full_name||"Guest"} — Room {b.room?.room_number||"—"}</option>)}</select></label><label>Amount (₦) *<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} placeholder="0.00"/></label><label>Payment Method *<select required value={form.payment_method} onChange={e=>setForm({...form,payment_method:e.target.value})}><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="pos">POS</option><option value="online">Online</option></select></label><label className="wide">Transaction Reference *<input required maxLength={150} value={form.transaction_reference} onChange={e=>setForm({...form,transaction_reference:e.target.value})} placeholder="Receipt number or transaction reference"/></label><label className="wide">Payment Notes<textarea rows="3" value={form.payment_notes} onChange={e=>setForm({...form,payment_notes:e.target.value})} placeholder="Optional notes"/></label></div><p className="pay-modal-note">Bank transfer and online payments will be marked pending until verified by a manager. Cash and POS records follow the backend verification rules.</p><div className="pay-modal-actions"><button type="button" className="pay-cancel" onClick={()=>setModal(false)}>Cancel</button><button className="pay-add-button" disabled={saving||!bookings.length}>{saving?"Saving...":"Save Payment"}</button></div></form></div>}
    {verifying&&<div className="pay-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setVerifying(null)}}><form className="pay-modal pay-verify-modal" onSubmit={e=>{e.preventDefault();verifyPayment(verifying)}}><div className="pay-modal-head"><div><span>MANAGER VERIFICATION</span><h2>Verify Payment</h2></div><button type="button" onClick={()=>setVerifying(null)}><X size={19}/></button></div><p>Confirm that the funds have independently reflected in the hotel's account before approving this payment.</p><div className="pay-verify-summary"><strong>{money(verifying.amount)}</strong><span>{verifying.transaction_reference}</span></div><label>Verification Reference (optional)<input value={verificationReference} onChange={e=>setVerificationReference(e.target.value)} placeholder="Bank credit reference or note"/></label><div className="pay-modal-actions"><button type="button" className="pay-cancel" onClick={()=>setVerifying(null)}>Cancel</button><button className="pay-add-button" disabled={saving}>{saving?"Verifying...":"Confirm Funds & Verify"}</button></div></form></div>}
  </div>;
}
