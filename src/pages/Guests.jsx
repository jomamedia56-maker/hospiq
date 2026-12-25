import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Users, UserPlus, Search, RefreshCw, X, Mail, Phone, MapPin, IdCard, AlertCircle } from "lucide-react";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Guests.css";

const EMPTY = { full_name: "", phone: "", email: "", address: "", identification_type: "", identification_number: "", notes: "" };
const moneyDate = value => value ? new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function Guests() {
  const { workspaceResponse } = useWorkspace();
  const workspace = workspaceResponse?.workspaces?.length === 1 ? workspaceResponse.workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || "";
  const [guests, setGuests] = useState([]);
  const [returningGuestIds, setReturningGuestIds] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All Guests");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY);

  const loadGuests = useCallback(async () => {
    if (!hotelId) { setLoading(false); setError("Your hotel workspace could not be identified."); return; }
    setLoading(true); setError("");
    try {
      const [result, bookingResult] = await Promise.all([
        apiRequest(`/api/guests?hotel_id=${encodeURIComponent(hotelId)}`),
        apiRequest(`/api/bookings?hotel_id=${encodeURIComponent(hotelId)}`)
      ]);
      const rows = Array.isArray(result?.guests) ? result.guests : [];
      const counts = new Map();
      (bookingResult?.bookings || []).forEach(booking => {
        if (booking.guest_id) counts.set(booking.guest_id, (counts.get(booking.guest_id) || 0) + 1);
      });
      setGuests(rows);
      setReturningGuestIds(rows.filter(g => (counts.get(g.id) || 0) > 1).map(g => g.id));
    } catch (err) { setError(err.message || "Unable to load guest records."); }
    finally { setLoading(false); }
  }, [hotelId]);
  useEffect(() => { loadGuests(); }, [loadGuests]);

  const filtered = useMemo(() => guests.filter(g => {
    const q = search.trim().toLowerCase();
    const matches = !q || [g.full_name, g.email, g.phone, g.address].some(v => String(v || "").toLowerCase().includes(q));
    const isReturning = returningGuestIds.includes(g.id);
    return matches && (filter === "All Guests" || (filter === "Returning Guests" ? isReturning : !isReturning));
  }), [guests, search, filter, returningGuestIds]);

  async function submitGuest(event) {
    event.preventDefault();
    if (!hotelId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/guests", { method: "POST", body: { ...form, hotel_id: hotelId } });
      setForm(EMPTY); setModal(false); setNotice("Guest profile created successfully."); await loadGuests();
    } catch (err) { setError(err.message || "Unable to create guest profile."); }
    finally { setSaving(false); }
  }

  const stats = [
    ["Total Guests", guests.length, "Registered guest profiles", Users, "blue"],
    ["Returning Guests", guests.filter(g => returningGuestIds.includes(g.id)).length, "Guests with previous stays", Users, "green"],
    ["New Guests", guests.filter(g => !returningGuestIds.includes(g.id)).length, "First-time profiles", UserPlus, "purple"],
    ["Added This Month", guests.filter(g => { const d = new Date(g.created_at); const n = new Date(); return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear(); }).length, "New profiles this month", Users, "orange"]
  ];

  return <div className="guests-page">
    <header className="guests-heading"><div><div className="guests-eyebrow">HOTEL OPERATIONS</div><h1>Guests Management</h1><p>Manage guest profiles, contact information and stay history.</p></div><button className="guest-add-button" onClick={() => { setForm(EMPTY); setModal(true); }}><UserPlus size={17}/> Add Guest</button></header>
    {error && <div className="guest-alert error"><AlertCircle size={17}/>{error}<button onClick={() => setError("")} aria-label="Dismiss"><X size={15}/></button></div>}
    {notice && <div className="guest-alert success">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15}/></button></div>}
    <div className="guest-stats-grid">{stats.map(([label,value,note,Icon,color],i)=><motion.article key={label} className="guest-stat-card" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} transition={{delay:i*.05}}><div className="guest-stat-top"><span>{label}</span><div className={`guest-stat-icon ${color}`}><Icon size={18}/></div></div><h2>{value}</h2><p>{note}</p></motion.article>)}</div>
    <section className="guest-directory-card"><div className="guest-section-heading"><div><h2>Guest Directory</h2><p>{filtered.length} guest profile{filtered.length===1?"":"s"}</p></div><button className="guest-refresh" onClick={loadGuests} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      <div className="guest-toolbar"><div className="guest-search"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, email, phone or address..."/></div><div className="guest-filter-list">{["All Guests","Returning Guests","New Guests"].map(x=><button key={x} className={`guest-filter-chip ${filter===x?"active":""}`} onClick={()=>setFilter(x)}>{x}</button>)}</div></div>
      {loading ? <div className="guest-empty-state"><span className="guest-spinner"/>Loading guest records...</div> : filtered.length===0 ? <div className="guest-empty-state"><div className="guest-empty-icon"><Users size={30}/></div><h3>{guests.length?"No matching guests":"No guest records yet"}</h3><p>{guests.length?"Try another search or filter.":"Add your first guest profile to begin building the guest directory."}</p>{!guests.length&&<button className="guest-add-button" onClick={()=>setModal(true)}><UserPlus size={16}/> Add First Guest</button>}</div> : <div className="guest-table-wrap"><table className="guest-table"><thead><tr><th>Guest</th><th>Contact</th><th>Address</th><th>Identification</th><th>Date Added</th></tr></thead><tbody>{filtered.map(g=><tr key={g.id}><td><strong>{g.full_name}</strong><small>Guest ID: {String(g.id).slice(0,8)}</small></td><td>{g.phone&&<span><Phone size={13}/>{g.phone}</span>}{g.email&&<span><Mail size={13}/>{g.email}</span>}{!g.phone&&!g.email&&"—"}</td><td>{g.address||"—"}</td><td>{g.identification_type?`${g.identification_type}: ${g.identification_number||"—"}`:"—"}</td><td>{moneyDate(g.created_at)}</td></tr>)}</tbody></table></div>}
    </section>
    {modal&&<div className="guest-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)setModal(false);}}><form className="guest-modal" onSubmit={submitGuest}><div className="guest-modal-head"><div><span>GUEST PROFILE</span><h2>Add New Guest</h2></div><button type="button" onClick={()=>setModal(false)} disabled={saving}><X size={19}/></button></div><div className="guest-form-grid"><label className="wide">Full Name *<input required minLength={2} maxLength={150} value={form.full_name} onChange={e=>setForm({...form,full_name:e.target.value})} placeholder="Enter guest's full name"/></label><label>Phone Number<input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} placeholder="e.g. 080..."/></label><label>Email Address<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="guest@email.com"/></label><label className="wide">Address<input value={form.address} onChange={e=>setForm({...form,address:e.target.value})} placeholder="Residential address"/></label><label>Identification Type<input value={form.identification_type} onChange={e=>setForm({...form,identification_type:e.target.value})} placeholder="e.g. National ID"/></label><label>Identification Number<input value={form.identification_number} onChange={e=>setForm({...form,identification_number:e.target.value})} placeholder="ID number"/></label><label className="wide">Notes<textarea rows="3" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Additional guest notes (optional)"/></label></div>{error&&<p className="guest-form-error">{error}</p>}<div className="guest-modal-actions"><button type="button" className="guest-cancel" onClick={()=>setModal(false)} disabled={saving}>Cancel</button><button className="guest-save" disabled={saving}>{saving?"Saving...":"Save Guest Profile"}</button></div></form></div>}
  </div>;
}
