
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard,
  BedDouble,
  CalendarDays,
  Users,
  CreditCard,
  BarChart3,
  Settings,
  Bell,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Plus,
  ArrowUpRight,
  Clock3,
  Building2,
  Wallet,
  Sparkles
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";

import "./Dashboard.css";

const navigation = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Rooms", icon: BedDouble },
  { label: "Bookings", icon: CalendarDays },
  { label: "Guests", icon: Users },
  { label: "Payments", icon: CreditCard },
  { label: "Reports", icon: BarChart3 },
  { label: "Settings", icon: Settings }
];

const stats = [
  {
    title: "Total Rooms",
    value: "—",
    detail: "Room inventory",
    icon: BedDouble
  },
  {
    title: "Occupied Rooms",
    value: "—",
    detail: "Current occupancy",
    icon: Building2
  },
  {
    title: "Active Bookings",
    value: "—",
    detail: "Current reservations",
    icon: CalendarDays
  },
  {
    title: "Today's Revenue",
    value: "—",
    detail: "Recorded payments",
    icon: Wallet
  }
];

export default function Dashboard() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activePage, setActivePage] = useState("Overview");
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  const { user, signOut } = useAuth();
  const { workspaceResponse, loading, error } = useWorkspace();

  const hotelName =
    workspaceResponse?.hotel?.hotel_name ||
    workspaceResponse?.hotel?.name ||
    "Your Hotel Workspace";

  const fullName =
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Administrator";

  async function handleSignOut() {
    try {
      await signOut();
    } catch (err) {
      console.error("Sign out failed:", err);
    }
  }

  return (
    <div className="hospiq-dashboard">
      <AnimatePresence>
        {sidebarOpen && (
          <motion.div
            className="dashboard-mobile-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      <aside
        className={`dashboard-sidebar ${
          sidebarOpen ? "sidebar-open" : ""
        }`}
      >
        <div className="dashboard-brand">
          <div className="dashboard-brand-icon">H</div>
          <div>
            <h2>HOSPIQ<span>.</span></h2>
            <p>HOTEL OPERATIONS</p>
          </div>

          <button
            className="sidebar-close"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-section-label">
          WORKSPACE
        </div>

        <nav className="dashboard-navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.label;

            return (
              <button
                key={item.label}
                className={`dashboard-nav-item ${
                  active ? "active" : ""
                }`}
                onClick={() => {
                  setActivePage(item.label);
                  setSidebarOpen(false);
                }}
              >
                <Icon size={19} strokeWidth={2} />
                <span>{item.label}</span>

                {active && (
                  <motion.div
                    className="nav-active-indicator"
                    layoutId="nav-indicator"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="dashboard-sidebar-bottom">
          <div className="dashboard-upgrade-card">
            <Sparkles size={19} />
            <h4>Smarter Hospitality</h4>
            <p>Every detail of your hotel, managed in one place.</p>
          </div>

          <div className="dashboard-sidebar-credit">
            <p>Developed by</p>
            <strong>JOMA'S MEDIA</strong>
            <span>Powered by JOMA'S MEDIA</span>
          </div>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="dashboard-topbar-left">
            <button
              className="dashboard-menu-button"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>

            <div>
              <p className="dashboard-breadcrumb">
                WORKSPACE / {activePage.toUpperCase()}
              </p>
              <h1>{activePage}</h1>
            </div>
          </div>

          <div className="dashboard-topbar-right">
            <button
              className="dashboard-notification-button"
              aria-label="Notifications"
            >
              <Bell size={19} />
              <span />
            </button>

            <div className="dashboard-account-wrapper">
              <button
                className="dashboard-account"
                onClick={() =>
                  setShowAccountMenu(!showAccountMenu)
                }
              >
                <div className="dashboard-avatar">
                  {fullName.charAt(0).toUpperCase()}
                </div>

                <div className="dashboard-account-details">
                  <strong>{fullName}</strong>
                  <span>Workspace account</span>
                </div>

                <ChevronDown size={16} />
              </button>

              <AnimatePresence>
                {showAccountMenu && (
                  <motion.div
                    className="dashboard-account-menu"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                  >
                    <p>{user?.email}</p>

                    <button onClick={handleSignOut}>
                      <LogOut size={17} />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          <motion.section
            className="dashboard-welcome"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div>
              <span className="dashboard-welcome-label">
                <Sparkles size={14} />
                YOUR HOSPITALITY CONTROL CENTRE
              </span>

              <h2>
                Welcome back, {fullName.split(" ")[0]}.
              </h2>

              <p>
                Here's what's happening in your hotel today.
              </p>
            </div>

            <motion.div
              className="dashboard-welcome-decoration"
              animate={{
                y: [0, -8, 0],
                rotate: [0, 3, 0]
              }}
              transition={{
                duration: 4,
                repeat: Infinity
              }}
            >
              <Building2 size={65} />
            </motion.div>
          </motion.section>

          <section className="dashboard-hotel-strip">
            <div className="dashboard-hotel-icon">
              <Building2 size={22} />
            </div>

            <div>
              <span>ACTIVE HOTEL WORKSPACE</span>
              <h3>{hotelName}</h3>
            </div>

            <div className="dashboard-workspace-status">
              <span />
              Workspace
            </div>
          </section>

          {error && (
            <div className="dashboard-error">
              Workspace information could not be loaded: {error}
            </div>
          )}

          <section className="dashboard-section-heading">
            <div>
              <h3>Hotel Overview</h3>
              <p>Your operational summary at a glance.</p>
            </div>

            <span className="dashboard-date-label">
              <Clock3 size={15} />
              Live overview
            </span>
          </section>

          <section className="dashboard-stats-grid">
            {stats.map((stat, index) => {
              const Icon = stat.icon;

              return (
                <motion.article
                  key={stat.title}
                  className="dashboard-stat-card"
                  initial={{ opacity: 0, y: 25 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: index * 0.1,
                    duration: 0.5
                  }}
                  whileHover={{ y: -5 }}
                >
                  <div className="dashboard-stat-top">
                    <div className="dashboard-stat-icon">
                      <Icon size={21} />
                    </div>

                    <ArrowUpRight size={17} />
                  </div>

                  <p>{stat.title}</p>

                  <h2>
                    {loading ? "..." : stat.value}
                  </h2>

                  <span>{stat.detail}</span>
                </motion.article>
              );
            })}
          </section>

          <section className="dashboard-lower-grid">
            <div className="dashboard-panel dashboard-activity-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h3>Recent Activity</h3>
                  <p>Keep track of your hotel operations.</p>
                </div>

                <Clock3 size={19} />
              </div>

              <div className="dashboard-empty-state">
                <div>
                  <CalendarDays size={30} />
                </div>
                <h4>Activity will appear here</h4>
                <p>
                  Guest check-ins, bookings and payments
                  will appear once your workspace is connected.
                </p>
              </div>
            </div>

            <div className="dashboard-panel dashboard-quick-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h3>Quick Actions</h3>
                  <p>Access important operations.</p>
                </div>

                <Sparkles size={19} />
              </div>

              <button
                className="dashboard-quick-action"
                onClick={() => setActivePage("Bookings")}
              >
                <span className="quick-action-icon blue">
                  <Plus size={19} />
                </span>
                <span>
                  <strong>New Booking</strong>
                  <small>Register a guest reservation</small>
                </span>
                <ArrowUpRight size={17} />
              </button>

              <button
                className="dashboard-quick-action"
                onClick={() => setActivePage("Rooms")}
              >
                <span className="quick-action-icon gold">
                  <BedDouble size={19} />
                </span>
                <span>
                  <strong>Manage Rooms</strong>
                  <small>View hotel room inventory</small>
                </span>
                <ArrowUpRight size={17} />
              </button>

              <button
                className="dashboard-quick-action"
                onClick={() => setActivePage("Guests")}
              >
                <span className="quick-action-icon green">
                  <Users size={19} />
                </span>
                <span>
                  <strong>Guest Records</strong>
                  <small>View registered hotel guests</small>
                </span>
                <ArrowUpRight size={17} />
              </button>

              <button
                className="dashboard-quick-action"
                onClick={() => setActivePage("Payments")}
              >
                <span className="quick-action-icon purple">
                  <CreditCard size={19} />
                </span>
                <span>
                  <strong>Record Payment</strong>
                  <small>Manage guest payments</small>
                </span>
                <ArrowUpRight size={17} />
              </button>
            </div>
          </section>

          <footer className="dashboard-footer">
            <span>HOSPIQ HOTEL MANAGEMENT SYSTEM</span>
            <span>Powered by JOMA'S MEDIA</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
