
import React, { useMemo, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Search,
  Filter,
  Clock,
  CalendarDays,
  BedDouble,
  CreditCard,
  Users,
  Package,
  Settings,
  Activity,
  ShieldAlert,
  X,
  ClipboardList
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import "./Notifications.css";

const notificationTypes = [
  "All",
  "Bookings",
  "Rooms",
  "Payments",
  "Guests",
  "Inventory",
  "System"
];

const icons = {
  Bookings: CalendarDays,
  Rooms: BedDouble,
  Payments: CreditCard,
  Guests: Users,
  Inventory: Package,
  System: Settings
};

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [activeTab, setActiveTab] = useState("Notifications");
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [showUnread, setShowUnread] = useState(false);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState("");

  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3000);
  };

  const unreadCount = notifications.filter((item) => !item.read).length;

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      const matchesType = filter === "All" || item.type === filter;
      const matchesUnread = !showUnread || !item.read;
      const matchesSearch =
        item.title.toLowerCase().includes(search.toLowerCase()) ||
        item.message.toLowerCase().includes(search.toLowerCase());

      return matchesType && matchesUnread && matchesSearch;
    });
  }, [notifications, filter, showUnread, search]);

  const markRead = (id) => {
    setNotifications((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, read: true } : item
      )
    );
  };

  const markAllRead = () => {
    setNotifications((previous) =>
      previous.map((item) => ({ ...item, read: true }))
    );
    showNotice("All notifications marked as read in this session.");
  };

  const deleteNotification = (id) => {
    setNotifications((previous) =>
      previous.filter((item) => item.id !== id)
    );
    if (selected?.id === id) setSelected(null);
    showNotice("Notification removed from this session.");
  };

  const activity = [];

  return (
    <div className="notifications-page">
      <div className="notifications-marquee">
        <span>
          HOSPIQ NOTIFICATION CENTRE • STAY INFORMED • TRACK HOTEL OPERATIONS
          • NEVER MISS AN IMPORTANT UPDATE •
        </span>
      </div>

      <motion.div
        className="notifications-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <div className="notifications-eyebrow">
            <Bell size={15} /> HOTEL COMMUNICATION CENTRE
          </div>
          <h1>Notifications & Activity</h1>
          <p>Stay updated on hotel operations, alerts and important events.</p>
        </div>

        <div className="notifications-header-count">
          <Bell size={18} />
          <strong>{unreadCount}</strong>
          <span>Unread alerts</span>
        </div>
      </motion.div>

      <div className="notifications-overview">
        <div className="notifications-overview-card">
          <div className="notifications-overview-icon blue">
            <Bell size={21} />
          </div>
          <div>
            <span>Total Notifications</span>
            <h2>{notifications.length}</h2>
          </div>
        </div>

        <div className="notifications-overview-card">
          <div className="notifications-overview-icon orange">
            <ShieldAlert size={21} />
          </div>
          <div>
            <span>Unread Notifications</span>
            <h2>{unreadCount}</h2>
          </div>
        </div>

        <div className="notifications-overview-card">
          <div className="notifications-overview-icon green">
            <CheckCheck size={21} />
          </div>
          <div>
            <span>Read Notifications</span>
            <h2>{notifications.length - unreadCount}</h2>
          </div>
        </div>
      </div>

      <div className="notifications-tabs">
        <button
          className={activeTab === "Notifications" ? "active" : ""}
          onClick={() => setActiveTab("Notifications")}
        >
          <Bell size={16} /> Notifications
          {unreadCount > 0 && <span>{unreadCount}</span>}
        </button>
        <button
          className={activeTab === "Activity Log" ? "active" : ""}
          onClick={() => setActiveTab("Activity Log")}
        >
          <Activity size={16} /> Activity Log
        </button>
      </div>

      {activeTab === "Notifications" ? (
        <section className="notifications-panel">
          <div className="notifications-panel-heading">
            <div>
              <h3>All Notifications</h3>
              <p>Review important updates from your hotel workspace.</p>
            </div>

            <button
              className="notifications-mark-all"
              onClick={markAllRead}
              disabled={unreadCount === 0}
            >
              <CheckCheck size={16} /> Mark all as read
            </button>
          </div>

          <div className="notifications-controls">
            <div className="notifications-search">
              <Search size={17} />
              <input
                placeholder="Search notifications..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="notifications-filter">
              <Filter size={15} />
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {notificationTypes.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </div>

            <button
              className={`notifications-unread-toggle ${showUnread ? "active" : ""}`}
              onClick={() => setShowUnread(!showUnread)}
            >
              Unread only
            </button>
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="notifications-empty">
              <div className="notifications-empty-icon">
                <Bell size={30} />
              </div>
              <h3>No notifications available</h3>
              <p>
                Notifications will appear here when connected hotel modules
                generate operational events.
              </p>
            </div>
          ) : (
            <div className="notifications-list">
              {filteredNotifications.map((item) => {
                const Icon = icons[item.type] || Bell;

                return (
                  <motion.div
                    layout
                    key={item.id}
                    className={`notification-item ${item.read ? "read" : "unread"}`}
                    onClick={() => {
                      setSelected(item);
                      markRead(item.id);
                    }}
                  >
                    <div className={`notification-item-icon ${item.type.toLowerCase()}`}>
                      <Icon size={19} />
                    </div>

                    <div className="notification-item-content">
                      <div className="notification-item-top">
                        <h4>{item.title}</h4>
                        {!item.read && <span className="notification-dot" />}
                      </div>
                      <p>{item.message}</p>
                      <small>
                        <Clock size={12} /> {item.time}
                        <span>{item.type}</span>
                      </small>
                    </div>

                    <div className="notification-item-actions">
                      {!item.read && (
                        <button
                          title="Mark as read"
                          onClick={(e) => {
                            e.stopPropagation();
                            markRead(item.id);
                          }}
                        >
                          <Check size={16} />
                        </button>
                      )}
                      <button
                        title="Delete notification"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNotification(item.id);
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="notifications-panel">
          <div className="notifications-panel-heading">
            <div>
              <h3>Hotel Activity Log</h3>
              <p>Review important actions performed within your workspace.</p>
            </div>
          </div>

          <div className="activity-empty">
            <div className="notifications-empty-icon">
              <ClipboardList size={30} />
            </div>
            <h3>Activity tracking is not connected</h3>
            <p>
              User actions, staff activity, changes to hotel records and
              security events will appear here after the audit-log backend
              is implemented.
            </p>
            <span>BACKEND INTEGRATION PENDING</span>
          </div>
        </section>
      )}

      <div className="notifications-bottom-card">
        <div className="notifications-bottom-icon">
          <ShieldAlert size={22} />
        </div>
        <div>
          <h3>Operational alerts & security</h3>
          <p>
            Automatic low-stock alerts, booking reminders, payment updates,
            staff activity tracking and security notifications will be
            activated as their backend services are connected.
          </p>
        </div>
        <span>SETUP PENDING</span>
      </div>

      <AnimatePresence>
        {selected && (
          <motion.div
            className="notifications-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setSelected(null);
            }}
          >
            <motion.div
              className="notification-detail-modal"
              initial={{ opacity: 0, y: 15, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15 }}
            >
              <div className="notification-detail-heading">
                <div>
                  <span>NOTIFICATION DETAILS</span>
                  <h2>{selected.title}</h2>
                </div>
                <button onClick={() => setSelected(null)}>
                  <X size={20} />
                </button>
              </div>

              <p>{selected.message}</p>

              <div className="notification-detail-meta">
                <span>{selected.type}</span>
                <span>{selected.time}</span>
                <span>{selected.read ? "Read" : "Unread"}</span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {notice && (
          <motion.div
            className="notifications-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            <CheckCircle2Fallback /> {notice}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="notifications-footer-note">
        <Clock size={14} />
        Notification delivery and activity history require backend integration.
        This screen currently displays no fabricated records.
      </div>
    </div>
  );
}

function CheckCircle2Fallback() {
  return <CheckCheck size={17} />;
}
