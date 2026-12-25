import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CalendarDays, Plus, Search, RefreshCw, X, BedDouble, UserRound, Clock3, CheckCircle2, LogIn, LogOut, AlertCircle } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import { getRooms } from "../lib/api";
import "./Bookings.css";

const EMPTY = { guest_id: "", room_id: "", check_in: "", expected_check_out: "", number_of_guests: "1", nightly_rate: "", discount_amount: "0", special_requests: "" };
const money = value => new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 2 }).format(Number(value || 0));
const dateTime = value => value ? new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—";
const statusLabel = value => String(value || "reserved").replaceAll("_", " ").replace(/\b\w/g, x => x.toUpperCase());

export default function Bookings() {
  const { workspaceResponse } = useWorkspace();
  const workspace = workspaceResponse?.workspaces?.length === 1 ? workspaceResponse.workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || "";
  const [bookings, setBookings] = useState([]); const [guests, setGuests] = useState([]); const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [search, setSearch] = useState(""); const [filter, setFilter] = useState("All Bookings"); const [modal, setModal] = useState(false); const [form, setForm] = useState(EMPTY);

  const loadData = useCallback(async () => {
    if (!hotelId) { setLoading(false); setError("Your hotel workspace could not be identified."); return; }
    setLoading(true); setError("");
    try {
      const [bookingResult, guestResult, roomResult] = await Promise.all([
        apiRequest(`/api/bookings?hotel_id=${encodeURIComponent(hotelId)}`),
        apiRequest(`/api/guests?hotel_id=${encodeURIComponent(hotelId)}`),
        getRooms(hotelId)
      ]);
      setBookings(Array.isArray(bookingResult?.bookings) ? bookingResult.bookings : []);
      setGuests(Array.isArray(guestResult?.guests) ? guestResult.guests : []);
      setRooms(Array.isArray(roomResult?.rooms) ? roomResult.rooms : []);
    } catch (err) { setError(err.message || "Unable to load booking records."); }
    finally { setLoading(false); }
  }, [hotelId]);
  useEffect(() => { loadData(); }, [loadData]);

  const filtered = useMemo(() => bookings.filter(b => {
    const q = search.trim().toLowerCase();
    const guestName = b.guest?.full_name || ""; const roomNumber = b.room?.room_number || "";
    const matches = !q || [b.booking_reference, guestName, roomNumber, b.status].some(v => String(v || "").toLowerCase().includes(q));
    const s = String(b.status || "reserved").toLowerCase();
    const statusMatch = filter === "All Bookings" || (filter === "Confirmed" ? ["reserved","confirmed"].includes(s) : filter === "Pending" ? s === "pending" : filter === "Checked In" ? s === "checked_in" : filter === "Checked Out" ? s === "checked_out" : s === "cancelled");
    return matches && statusMatch;
  }), [bookings, search, filter]);

  const stats = [
    ["Total Bookings", bookings.length, CalendarDays, "blue"],
    ["Confirmed", bookings.filter(b => ["reserved","confirmed"].includes(String(b.status).toLowerCase())).length, CheckCircle2, "green"],
    ["Currently Checked In", bookings.filter(b => String(b.status).toLowerCase() === "checked_in").length, LogIn, "orange"],
    ["Guests on Bookings", bookings.reduce((n,b)=>n+Number(b.number_of_guests||0),0), UserRound, "purple"]
  ];

  function openCreate() {
    const available = rooms.find(r => r.status === "available");
    const today = new Date(); const tomorrow = new Date(today); tomorrow.setDate(today.getDate()+1);
    const local = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
    setForm({ ...EMPTY, room_id: available?.id || "", check_in: local(today), expected_check_out: local(tomorrow), nightly_rate: String(available?.effective_price ?? available?.price_override ?? available?.category?.default_price ?? "") });
    setModal(true);
  }
  function chooseRoom(roomId) {
    const room = rooms.find(r=>r.id===roomId);
    setForm(f=>({...f,room_id:roomId,nightly_rate:String(room?.effective_price ?? room?.price_override ?? room?.category?.default_price ?? "")}));
  }
  async function submitBooking(e) {
    e.preventDefault(); if(!hotelId)return;
    setSaving(true);setError("");setNotice("");
    try {
      await apiRequest("/api/bookings",{method:"POST",body:{...form,hotel_id:hotelId,number_of_guests:Number(form.number_of_guests),nightly_rate:Number(form.nightly_rate),discount_amount:Number(form.discount_amount||0),check_in:new Date(`${form.check_in}T14:00:00`).toISOString(),expected_check_out:new Date(`${form.expected_check_out}T12:00:00`).toISOString()}});
      setModal(false);setNotice("Booking created successfully.");await loadData();
    }catch(err){setError(err.message||"Unable to create booking.");}
    finally{setSaving(false);}
  }
  async function transition(booking, action) {
    setError("");setNotice("");
    try { await apiRequest(`/api/bookings/${encodeURIComponent(booking.id)}/${action}`,{method:"POST",body:{hotel_id:hotelId}}); setNotice(action==="check-in"?"Guest checked in successfully.":"Guest checked out successfully."); await loadData(); }
    catch(err){setError(err.message||`Unable to ${action} guest.`);}
  }

  return <div className="bookings-page">
    <header className="bookings-heading"><div><div className="bookings-eyebrow">HOTEL OPERATIONS</div><h1>Bookings & Reservations</h1><p>Create reservations, monitor arrivals and manage guest check-in/check-out.</p></div><button className="booking-create-button" onClick={openCreate}><Plus size={17}/> New Booking</button></header>
    {error&&<div className="booking-alert error"><AlertCircle size={16}/>{error}<button onClick={()=>setError("")}><X size={14}/></button></div>}{notice&&<div className="booking-alert success">{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
    <div className="booking-stats-grid">{stats.map(([label,value,Icon,color],i)=><motion.article key={label} className="booking-stat-card" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:i*.05}}><div className="booking-stat-top"><span>{label}</span><div className={`booking-stat-icon ${color}`}><Icon size={18}/></div></div><h2>{value}</h2><p>Live workspace records</p></motion.article>)}</div>
    <section className="booking-list-card"><div className="booking-section-heading"><div><h2>All Reservations</h2><p>{filtered.length} booking record{filtered.length===1?"":"s"}</p></div><button className="booking-refresh" onClick={loadData} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      <div className="booking-toolbar"><div className="booking-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search guest, room or booking reference..."/></div><div className="booking-filter-scroll">{["All Bookings","Confirmed","Pending","Checked In","Checked Out","Cancelled"].map(x=><button key={x} className={`booking-filter-chip ${filter===x?"active":""}`} onClick={()=>setFilter(x)}>{x}</button>)}</div></div>
      {loading?<div className="booking-empty-state"><span className="booking-spinner"/>Loading reservations...</div>:filtered.length===0?<div className="booking-empty-state"><div className="booking-empty-icon"><CalendarDays size={30}/></div><h3>{bookings.length?"No matching reservations":"No bookings yet"}</h3><p>{bookings.length?"Try another search or filter.":"Create a reservation to start managing guest arrivals and room occupancy."}</p>{!bookings.length&&<button className="booking-create-button" onClick={openCreate}><Plus size={16}/> Create First Booking</button>}</div>:<div className="booking-table-wrap"><table className="booking-table"><thead><tr><th>Booking</th><th>Guest</th><th>Room</th><th>Stay</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map(b=>{const s=String(b.status||"reserved").toLowerCase();return <tr key={b.id}><td><strong>{b.booking_reference||String(b.id).slice(0,8)}</strong><small>{dateTime(b.created_at)}</small></td><td><strong>{b.guest?.full_name||"Guest record"}</strong><small>{b.guest?.phone||b.guest?.email||"—"}</small></td><td>{b.room?.room_number||"—"}<small>{b.room?.category?.name||b.room?.category?.room_categories?.name||""}</small></td><td><span>{dateTime(b.check_in)}</span><small>to {dateTime(b.expected_check_out)}</small></td><td><strong>{money(Number(b.total_amount||0)-Number(b.discount_amount||0))}</strong><small>Paid: {money(b.paid_amount)}</small></td><td><span className={`booking-status ${s}`}>{statusLabel(s)}</span></td><td><div className="booking-row-actions">{s==="reserved"||s==="confirmed"?<button onClick={()=>transition(b,"check-in")} title="Check in"><LogIn size={15}/> Check in</button>:s==="checked_in"?<button onClick={()=>transition(b,"check-out")} title="Check out"><LogOut size={15}/> Check out</button>:<span>—</span>}</div></td></tr>})}</tbody></table></div>}
    </section>
    {modal&&<div className="booking-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setModal(false)}}><form className="booking-modal" onSubmit={submitBooking}><div className="booking-modal-head"><div><span>RESERVATION DETAILS</span><h2>Create New Booking</h2></div><button type="button" onClick={()=>setModal(false)} disabled={saving}><X size={19}/></button></div><div className="booking-form-grid"><label className="wide">Guest *<select required value={form.guest_id} onChange={e=>setForm({...form,guest_id:e.target.value})}><option value="">Select a registered guest</option>{guests.map(g=><option key={g.id} value={g.id}>{g.full_name}{g.phone?` — ${g.phone}`:""}</option>)}</select><small>Register a guest in Guests Management before creating their booking.</small></label><label className="wide">Available Room *<select required value={form.room_id} onChange={e=>chooseRoom(e.target.value)}><option value="">Select an available room</option>{rooms.filter(r=>r.status==="available").map(r=><option key={r.id} value={r.id}>Room {r.room_number} — {r.category?.name||"Room"} ({money(r.effective_price??r.price_override??r.category?.default_price)}/night)</option>)}</select></label><label>Check-in Date *<input required type="date" value={form.check_in} onChange={e=>setForm({...form,check_in:e.target.value})}/></label><label>Expected Check-out *<input required type="date" min={form.check_in} value={form.expected_check_out} onChange={e=>setForm({...form,expected_check_out:e.target.value})}/></label><label>Number of Guests *<input required type="number" min="1" max="100" value={form.number_of_guests} onChange={e=>setForm({...form,number_of_guests:e.target.value})}/></label><label>Nightly Rate (₦) *<input required type="number" min="0" step="0.01" value={form.nightly_rate} onChange={e=>setForm({...form,nightly_rate:e.target.value})}/></label><label>Discount (₦)<input type="number" min="0" step="0.01" value={form.discount_amount} onChange={e=>setForm({...form,discount_amount:e.target.value})}/></label><label className="wide">Special Requests<textarea rows="3" value={form.special_requests} onChange={e=>setForm({...form,special_requests:e.target.value})} placeholder="Optional requests or notes"/></label></div>{error&&<p className="booking-form-error">{error}</p>}<div className="booking-modal-actions"><button type="button" className="booking-cancel" onClick={()=>setModal(false)} disabled={saving}>Cancel</button><button className="booking-submit" disabled={saving||!guests.length||!rooms.some(r=>r.status==="available")}>{saving?"Creating...":"Create Booking"}</button></div></form></div>}
  </div>;
}
