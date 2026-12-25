import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell, Check, CheckCheck, Search, Filter, Clock, CalendarDays,
  BedDouble, CreditCard, Users, Package, Settings, Activity,
  ShieldAlert, X, ClipboardList, RefreshCw, AlertCircle
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Notifications.css";

const TYPES = ["All", "Bookings", "Rooms", "Payments", "Guests", "Inventory", "System"];
const ICONS = {
  booking: CalendarDays, bookings: CalendarDays, room: BedDouble, rooms: BedDouble,
  payment: CreditCard, payments: CreditCard, guest: Users, guests: Users,
  inventory: Package, system: Settings, security: ShieldAlert
};
const TYPE_LABELS = {
  booking: "Bookings", bookings: "Bookings", room: "Rooms", rooms: "Rooms",
  payment: "Payments", payments: "Payments", guest: "Guests", guests: "Guests",
  inventory: "Inventory", system: "System", security: "System"
};

function formatTime(value) {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) :
    new Intl.DateTimeFormat("en-NG", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function Notifications() {
  const { workspaceResponse } = useWorkspace();
  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || "";
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("Notifications");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showUnread, setShowUnread] = useState(false);
  const [selected, setSelected] = useState(null);
  const [busyId, setBusyId] = useState("");

  const loadNotifications = useCallback(async () => {
    if (!hotelId) { setLoading(false); setError("Hotel workspace could not be identified."); return; }
    setLoading(true); setError("");
    try {
      const result = await apiRequest(`/api/notifications?hotel_id=${encodeURIComponent(hotelId)}`);
      setNotifications(Array.isArray(result?.notifications) ? result.notifications : []);
    } catch (err) {
      setError(err.message || "Could not load workspace notifications.");
    } finally { setLoading(false); }
  }, [hotelId]);

  useEffect(() => { loadNotifications(); }, [loadNotifications]);

  const unreadCount = notifications.filter(item => !item.is_read).length;
  const normalized = useMemo(() => notifications.map(item => {
    const rawType = String(item.notification_type || "system").toLowerCase();
    return {
      ...item,
      type: TYPE_LABELS[rawType] || "System",
      title: item.title || "HOSPIQ notification",
      message: item.message || "",
      read: Boolean(item.is_read),
      time: formatTime(item.created_at)
    };
  }), [notifications]);

  const filtered = normalized.filter(item => {
    const typeMatch = filter === "All" || item.type === filter;
    const unreadMatch = !showUnread || !item.read;
    const searchMatch = `${item.title} ${item.message}`.toLowerCase().includes(search.toLowerCase());
    return typeMatch && unreadMatch && searchMatch;
  });

  const markRead = async item => {
    if (item.is_read) return;
    setBusyId(item.id); setError("");
    try {
      const result = await apiRequest(`/api/notifications/${item.id}/read?hotel_id=${encodeURIComponent(hotelId)}`, { method: "PATCH", body: { hotel_id: hotelId } });
      const updated = result?.notification || { ...item, is_read: true };
      setNotifications(current => current.map(row => row.id === item.id ? { ...row, ...updated, is_read: true } : row));
      setSelected(current => current?.id === item.id ? { ...current, is_read: true } : current);
    } catch (err) { setError(err.message || "Could not mark notification as read."); }
    finally { setBusyId(""); }
  };

  const markAllRead = async () => {
    const unread = notifications.filter(item => !item.is_read);
    for (const item of unread) await markRead(item);
  };

  return (
    <div className="notifications-page">
      <div className="notifications-marquee"><span>
        HOSPIQ NOTIFICATION CENTRE • STAY INFORMED • TRACK HOTEL OPERATIONS • NEVER MISS AN IMPORTANT UPDATE •
      </span></div>

      <motion.div className="notifications-header" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
        <div><div className="notifications-eyebrow"><Bell size={15} /> HOTEL COMMUNICATION CENTRE</div>
          <h1>Notifications & Activity</h1><p>Updates sent to your hotel workspace and your account.</p></div>
        <div className="notifications-header-count"><Bell size={18} /><strong>{unreadCount}</strong><span>Unread alerts</span></div>
      </motion.div>

      <div className="notifications-overview">
        <div className="notifications-overview-card"><div className="notifications-overview-icon blue"><Bell size={21} /></div>
          <div><span>Total Notifications</span><h2>{notifications.length}</h2></div></div>
        <div className="notifications-overview-card"><div className="notifications-overview-icon orange"><ShieldAlert size={21} /></div>
          <div><span>Unread Notifications</span><h2>{unreadCount}</h2></div></div>
        <div className="notifications-overview-card"><div className="notifications-overview-icon green"><CheckCheck size={21} /></div>
          <div><span>Read Notifications</span><h2>{notifications.length - unreadCount}</h2></div></div>
      </div>

      <div className="notifications-tabs">
        <button className={activeTab === "Notifications" ? "active" : ""} onClick={() => setActiveTab("Notifications")}>
          <Bell size={16} /> Notifications {unreadCount > 0 && <span>{unreadCount}</span>}
        </button>
        <button className={activeTab === "Activity Log" ? "active" : ""} onClick={() => setActiveTab("Activity Log")}>
          <Activity size={16} /> Activity Log
        </button>
      </div>

      {activeTab === "Notifications" ? <section className="notifications-panel">
        <div className="notifications-panel-heading"><div><h3>All Notifications</h3>
          <p>Review important updates from your hotel workspace.</p></div>
          <div className="notifications-heading-actions">
            <button className="notifications-mark-all" onClick={markAllRead} disabled={!unreadCount || loading}>
              <CheckCheck size={16} /> Mark all as read
            </button>
            <button className="notifications-mark-all" onClick={loadNotifications} disabled={loading}>
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        <div className="notifications-controls">
          <div className="notifications-search"><Search size={17} /><input placeholder="Search notifications..." value={search} onChange={e => setSearch(e.target.value)} /></div>
          <div className="notifications-filter"><Filter size={15} /><select value={filter} onChange={e => setFilter(e.target.value)}>
            {TYPES.map(type => <option key={type}>{type}</option>)}</select></div>
          <button className={`notifications-unread-toggle ${showUnread ? "active" : ""}`} onClick={() => setShowUnread(v => !v)}>Unread only</button>
        </div>

        {error && <div className="notifications-footer-note"><AlertCircle size={15} />{error}</div>}
        {loading ? <div className="notifications-empty"><RefreshCw className="hospiq-notification-spin" size={27} /><h3>Loading notifications...</h3></div> :
          filtered.length === 0 ? <div className="notifications-empty">
            <div className="notifications-empty-icon"><Bell size={30} /></div>
            <h3>{notifications.length ? "No matching notifications" : "No notifications yet"}</h3>
            <p>{notifications.length ? "Try changing your search or filters." : "New workspace notifications will appear here when an event creates one."}</p>
          </div> : <div className="notifications-list">
            {filtered.map(item => {
              const Icon = ICONS[String(item.notification_type || "system").toLowerCase()] || Bell;
              return <motion.div layout key={item.id} className={`notification-item ${item.read ? "read" : "unread"}`}
                onClick={() => { setSelected(item); if (!item.read) markRead(item); }}>
                <div className={`notification-item-icon ${item.type.toLowerCase()}`}><Icon size={19} /></div>
                <div className="notification-item-content"><div className="notification-item-top"><h4>{item.title}</h4>
                  {!item.read && <span className="notification-dot" />}</div>
                  <p>{item.message}</p><small><Clock size={12} /> {item.time}<span>{item.type}</span></small>
                </div>
                <div className="notification-item-actions">
                  {!item.read && <button title="Mark as read" disabled={busyId === item.id}
                    onClick={e => { e.stopPropagation(); markRead(item); }}><Check size={16} /></button>}
                </div>
              </motion.div>;
            })}
          </div>}
      </section> : <section className="notifications-panel">
        <div className="notifications-panel-heading"><div><h3>Hotel Activity Log</h3>
          <p>Audit history is not exposed by the current backend API.</p></div></div>
        <div className="activity-empty"><div className="notifications-empty-icon"><ClipboardList size={30} /></div>
          <h3>Activity audit log not available</h3>
          <p>The current backend provides workspace notifications, but it does not expose a dedicated user-action audit-log endpoint. This tab will remain unavailable rather than showing invented activity.</p>
          <span>BACKEND AUDIT API NOT AVAILABLE</span></div>
      </section>}

      <div className="notifications-bottom-card"><div className="notifications-bottom-icon"><ShieldAlert size={22} /></div>
        <div><h3>Operational alerts & security</h3><p>Notifications shown here are retrieved from the authenticated hotel's notification records. Read status is saved to the backend.</p></div>
        <span>DATABASE CONNECTED</span>
      </div>

      <AnimatePresence>{selected && <motion.div className="notifications-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null); }}>
        <motion.div className="notification-detail-modal" initial={{ opacity: 0, y: 15, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 15 }}>
          <div className="notification-detail-heading"><div><span>NOTIFICATION DETAILS</span><h2>{selected.title}</h2></div>
            <button onClick={() => setSelected(null)}><X size={20} /></button></div>
          <p>{selected.message}</p><div className="notification-detail-meta"><span>{selected.type}</span><span>{formatTime(selected.created_at)}</span><span>{selected.is_read ? "Read" : "Unread"}</span></div>
        </motion.div>
      </motion.div>}</AnimatePresence>
    </div>
  );
}
