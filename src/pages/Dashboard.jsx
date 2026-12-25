import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, BedDouble, CalendarDays, Users, CreditCard,
  BarChart3, Settings as SettingsIcon, Bell, Menu, X, LogOut,
  ChevronDown, Plus, ArrowUpRight, Clock3, Building2, Wallet,
  Sparkles, ShieldCheck, AlertTriangle, RefreshCw, Hotel, Activity,
  CircleHelp, ClipboardList, Wrench, Utensils, Package,
  UserCog, Shield, ConciergeBell, BellRing
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";

import Bookings from "./Bookings";
import Guests from "./Guests";
import FrontDesk from "./FrontDesk";
import Housekeeping from "./Housekeeping";
import Inventory from "./Inventory";
import Maintenance from "./Maintenance";
import Notifications from "./Notifications";
import Payments from "./Payments";
import Reports from "./Reports";
import Restaurant from "./Restaurant";
import Rooms from "./Rooms";
import Security from "./Security";
import Settings from "./Settings";
import Staff from "./Staff";
import Expenses from "./Expenses";

import "./Dashboard.css";

const navigationGroups = [
  {
    title: "OVERVIEW",
    items: [
      { label: "Overview", icon: LayoutDashboard }
    ]
  },
  {
    title: "HOTEL OPERATIONS",
    items: [
      { label: "Front Desk", icon: ConciergeBell },
      { label: "Rooms", icon: BedDouble },
      { label: "Bookings", icon: CalendarDays },
      { label: "Guests", icon: Users },
      { label: "Housekeeping", icon: ClipboardList },
      { label: "Maintenance", icon: Wrench }
    ]
  },
  {
    title: "BUSINESS MANAGEMENT",
    items: [
      { label: "Restaurant & POS", icon: Utensils },
      { label: "Inventory", icon: Package },
      { label: "Payments", icon: CreditCard },
      { label: "Expenses", icon: Wallet },
      { label: "Reports & Analytics", icon: BarChart3 },
      { label: "Staff Management", icon: UserCog }
    ]
  },
  {
    title: "WORKSPACE",
    items: [
      { label: "Notifications", icon: BellRing },
      { label: "Security", icon: Shield },
      { label: "Settings", icon: SettingsIcon }
    ]
  }
];

const pageComponents = {
  "Front Desk": FrontDesk,
  "Rooms": Rooms,
  "Bookings": Bookings,
  "Guests": Guests,
  "Housekeeping": Housekeeping,
  "Maintenance": Maintenance,
  "Restaurant & POS": Restaurant,
  "Inventory": Inventory,
  "Payments": Payments,
  "Expenses": Expenses,
  "Reports & Analytics": Reports,
  "Staff Management": Staff,
  "Notifications": Notifications,
  "Security": Security,
  "Settings": Settings
};

const stats = [
  {
    title: "Total Rooms",
    value: "—",
    detail: "Registered room inventory",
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
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activePage, setActivePage] = useState("Overview");
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  const { user, signOut } = useAuth();

  const {
    workspaceResponse,
    loading,
    error,
    refreshWorkspace
  } = useWorkspace();

  const workspaces = workspaceResponse?.workspaces || [];

  const workspace =
    workspaces.length === 1 ? workspaces[0] : null;

  const hotel =
    workspace?.hotel || workspaceResponse?.hotel || {};

  const license =
    workspace?.license || workspaceResponse?.license || {};

  const hotelName =
    hotel.hotel_name ||
    hotel.name ||
    "Your Hotel Workspace";

  const fullName =
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Administrator";

  const licenseStatus =
    license.status ||
    hotel.license_status ||
    "unknown";

  const trialDays = Number(
    license.trial_days_remaining ??
    hotel.trial_days_remaining ??
    0
  );

  const licenseActive = licenseStatus === "active";

  const trialActive =
    licenseStatus === "trialing" &&
    !license.trial_expired &&
    !hotel.trial_expired;

  const licenseExpired =
    licenseStatus === "expired" ||
    license.trial_expired === true ||
    hotel.trial_expired === true;

  const licenseLabel = licenseActive
    ? "Licensed"
    : licenseExpired
      ? "Trial expired"
      : trialActive
        ? "Free trial"
        : "Licence status unavailable";

  async function handleSignOut() {
    try {
      await signOut();
    } catch (err) {
      console.error("Sign out failed:", err);
    }
  }

  function openSubscription() {
    navigate("/subscription");
  }

  function navigateToPage(page) {
    setActivePage(page);
    setSidebarOpen(false);
    setShowAccountMenu(false);
  }

  const ActivePageComponent = pageComponents[activePage];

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

      {/* SIDEBAR */}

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
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>

        </div>

        <div className="sidebar-workspace-label">
          <span>WORKSPACE MENU</span>
        </div>

        <nav className="dashboard-navigation">

          {navigationGroups.map(group => (
            <div
              className="dashboard-nav-group"
              key={group.title}
            >

              <p className="dashboard-nav-group-title">
                {group.title}
              </p>

              {group.items.map(item => {
                const Icon = item.icon;
                const active = activePage === item.label;

                return (
                  <button
                    key={item.label}
                    className={`dashboard-nav-item ${
                      active ? "active" : ""
                    }`}
                    onClick={() => navigateToPage(item.label)}
                  >

                    <Icon size={18} />

                    <span>{item.label}</span>

                    {active && (
                      <motion.div
                        className="nav-active-indicator"
                        layoutId="nav-indicator"
                        transition={{
                          type: "spring",
                          stiffness: 380,
                          damping: 30
                        }}
                      />
                    )}

                  </button>
                );
              })}

            </div>
          ))}

        </nav>

        <div className="dashboard-sidebar-bottom">

          <motion.button
            className="dashboard-upgrade-card"
            onClick={openSubscription}
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.98 }}
          >

            <div className="upgrade-card-icon">
              <Sparkles size={19} />
            </div>

            <h4>Hotel Licence</h4>

            <p>
              Manage your free trial, activation and licence details.
            </p>

            <span>
              Manage licence <ArrowUpRight size={15} />
            </span>

          </motion.button>

          <div className="dashboard-sidebar-credit">
            <span>Developed by</span>
            <strong>JOMA'S MEDIA</strong>
            <small>Powered by JOMA'S MEDIA</small>
          </div>

        </div>

      </aside>

      {/* MAIN AREA */}

      <main className="dashboard-main">

        {/* TOPBAR */}

        <header className="dashboard-topbar">

          <div className="dashboard-topbar-left">

            <button
              className="dashboard-menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>

            <div>
              <p className="dashboard-breadcrumb">
                HOSPIQ / WORKSPACE / {activePage.toUpperCase()}
              </p>

              <h1>{activePage}</h1>
            </div>

          </div>

          <div className="dashboard-topbar-right">

            <div className="dashboard-topbar-date">
              <Activity size={15} />
              <span>Hotel workspace</span>
            </div>

            <button
              className="dashboard-notification-button"
              aria-label="Open notifications"
              onClick={() => navigateToPage("Notifications")}
            >
              <Bell size={18} />
              <i />
            </button>

            <div className="dashboard-account-wrapper">

              <button
                className="dashboard-account"
                onClick={() =>
                  setShowAccountMenu(value => !value)
                }
              >

                <div className="dashboard-avatar">
                  {fullName.charAt(0).toUpperCase()}
                </div>

                <div className="dashboard-account-details">
                  <strong>{fullName}</strong>
                  <span>Administrator</span>
                </div>

                <ChevronDown size={16} />

              </button>

              <AnimatePresence>
                {showAccountMenu && (
                  <motion.div
                    className="dashboard-account-menu"
                    initial={{
                      opacity: 0,
                      y: 10,
                      scale: 0.98
                    }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: 1
                    }}
                    exit={{
                      opacity: 0,
                      y: 8
                    }}
                  >

                    <p>{user?.email}</p>

                    <button
                      onClick={openSubscription}
                    >
                      <ShieldCheck size={16} />
                      Manage Licence
                    </button>

                    <button
                      onClick={() => navigateToPage("Settings")}
                    >
                      <SettingsIcon size={16} />
                      Workspace Settings
                    </button>

                    <button
                      className="account-logout"
                      onClick={handleSignOut}
                    >
                      <LogOut size={16} />
                      Sign Out
                    </button>

                  </motion.div>
                )}
              </AnimatePresence>

            </div>

          </div>

        </header>

        {/* PAGE CONTENT */}

        <div className="dashboard-content">

          {activePage === "Overview" ? (

            <>

              {/* WELCOME */}

              <motion.section
                className="dashboard-welcome"
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55 }}
              >

                <div className="welcome-copy">

                  <span className="dashboard-welcome-label">
                    <Sparkles size={14} />
                    YOUR HOSPITALITY CONTROL CENTRE
                  </span>

                  <h2>
                    Welcome back, {fullName.split(" ")[0]}.
                  </h2>

                  <p>
                    Everything you need to manage your hotel,
                    in one place.
                  </p>

                  <button
                    onClick={() => navigateToPage("Rooms")}
                  >
                    Manage your rooms
                    <ArrowUpRight size={16} />
                  </button>

                </div>

                <motion.div
                  className="dashboard-welcome-art"
                  animate={{
                    y: [0, -9, 0],
                    rotate: [0, 2, 0]
                  }}
                  transition={{
                    duration: 5,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >

                  <div className="welcome-art-orbit orbit-one" />
                  <div className="welcome-art-orbit orbit-two" />

                  <Hotel size={65} strokeWidth={1.25} />

                  <span>H</span>

                </motion.div>

                <div className="welcome-glow" />

              </motion.section>

              {/* MARQUEE */}

              <div
                className="dashboard-marquee"
                aria-label="HOSPIQ features"
              >

                <div className="dashboard-marquee-track">

                  {Array.from({ length: 2 }).map((_, index) => (
                    <div
                      className="dashboard-marquee-group"
                      key={index}
                    >
                      <span>SMART HOTEL MANAGEMENT</span><i />
                      <span>ROOMS & RESERVATIONS</span><i />
                      <span>GUEST EXPERIENCE</span><i />
                      <span>PAYMENT TRACKING</span><i />
                      <span>EVERY STAY. EVERY DETAIL. UNDER CONTROL.</span><i />
                    </div>
                  ))}

                </div>

              </div>

              {/* HOTEL WORKSPACE */}

              <section className="dashboard-hotel-strip">

                <div className="dashboard-hotel-icon">
                  <Building2 size={22} />
                </div>

                <div className="hotel-strip-copy">
                  <span>ACTIVE HOTEL WORKSPACE</span>
                  <h3>{hotelName}</h3>
                </div>

                <div className="dashboard-workspace-status">
                  <i />
                  Workspace connected
                </div>

              </section>

              {error && (
                <div className="dashboard-error">
                  <AlertTriangle size={17} />

                  <span>
                    Workspace information could not be loaded: {error}
                  </span>

                  <button onClick={refreshWorkspace}>
                    <RefreshCw size={15} />
                    Retry
                  </button>
                </div>
              )}

              {!loading && !error && workspaces.length > 1 && (
                <div className="dashboard-error">
                  <AlertTriangle size={17} />

                  <span>
                    You have multiple hotel workspaces.
                    Workspace selection is not yet available.
                  </span>

                  <button onClick={openSubscription}>
                    View licence
                  </button>
                </div>
              )}

              {!loading && !error && workspaces.length === 0 && (
                <div className="dashboard-error">
                  <AlertTriangle size={17} />

                  <span>
                    Your hotel workspace has not been found.
                    Refresh your workspace information.
                  </span>

                  <button onClick={refreshWorkspace}>
                    <RefreshCw size={15} />
                    Refresh
                  </button>
                </div>
              )}

              {/* LICENCE */}

              {!loading && !error && workspaces.length === 1 && (
                <motion.section
                  className={`dashboard-license-banner ${
                    licenseExpired ? "expired" : ""
                  }`}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                >

                  <div className="dashboard-license-icon">
                    {licenseActive
                      ? <ShieldCheck size={22} />
                      : licenseExpired
                        ? <AlertTriangle size={22} />
                        : <Clock3 size={22} />}
                  </div>

                  <div className="dashboard-license-info">

                    <span>HOTEL LICENCE STATUS</span>

                    <h3>{licenseLabel}</h3>

                    <p>
                      {licenseActive
                        ? "Your hotel workspace licence is active."
                        : licenseExpired
                          ? "Your free trial has ended. Activate your licence to restore operational access."
                          : trialActive
                            ? `${trialDays} ${
                                trialDays === 1 ? "day" : "days"
                              } remaining in your free trial.`
                            : "Your licence information is currently unavailable."}
                    </p>

                  </div>

                  <button onClick={openSubscription}>
                    {licenseActive ? "View licence" : "Manage licence"}
                    <ArrowUpRight size={16} />
                  </button>

                </motion.section>
              )}

              {/* STATISTICS */}

              <section className="dashboard-section-heading">

                <div>
                  <span>YOUR BUSINESS AT A GLANCE</span>
                  <h3>Hotel Overview</h3>
                  <p>A snapshot of your hotel operations.</p>
                </div>

                <div className="dashboard-live-label">
                  <i />
                  Workspace overview
                </div>

              </section>

              <section className="dashboard-stats-grid">

                {stats.map((stat, index) => {
                  const Icon = stat.icon;

                  return (
                    <motion.article
                      key={stat.title}
                      className="dashboard-stat-card"
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.09 }}
                      whileHover={{ y: -5 }}
                    >

                      <div className="dashboard-stat-top">
                        <div className={`dashboard-stat-icon stat-icon-${index}`}>
                          <Icon size={21} />
                        </div>

                        <ArrowUpRight size={17} />
                      </div>

                      <p>{stat.title}</p>

                      <h2>{loading ? "..." : stat.value}</h2>

                      <span>{stat.detail}</span>

                    </motion.article>
                  );
                })}

              </section>

              {/* LOWER PANELS */}

              <section className="dashboard-lower-grid">

                <motion.div
                  className="dashboard-panel dashboard-activity-panel"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                >

                  <div className="dashboard-panel-heading">

                    <div>
                      <span>WORKSPACE UPDATES</span>
                      <h3>Recent Activity</h3>
                      <p>Your hotel activity will be organised here.</p>
                    </div>

                    <div className="panel-heading-icon">
                      <Activity size={19} />
                    </div>

                  </div>

                  <div className="dashboard-empty-state">

                    <div className="empty-state-icon">
                      <CalendarDays size={27} />
                    </div>

                    <h4>Your activity feed is getting ready</h4>

                    <p>
                      Guest check-ins, bookings and payment
                      updates will appear here as those
                      features are connected to the backend.
                    </p>

                  </div>

                </motion.div>

                <motion.div
                  className="dashboard-panel dashboard-quick-panel"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                >

                  <div className="dashboard-panel-heading">

                    <div>
                      <span>SHORTCUTS</span>
                      <h3>Quick Actions</h3>
                      <p>Get to important tasks faster.</p>
                    </div>

                    <div className="panel-heading-icon">
                      <Sparkles size={19} />
                    </div>

                  </div>

                  {[
                    {
                      title: "Manage Rooms",
                      detail: "Update room inventory",
                      icon: BedDouble,
                      color: "blue",
                      page: "Rooms"
                    },
                    {
                      title: "New Booking",
                      detail: "Open reservation management",
                      icon: Plus,
                      color: "gold",
                      page: "Bookings"
                    },
                    {
                      title: "Guest Records",
                      detail: "Open guest management",
                      icon: Users,
                      color: "green",
                      page: "Guests"
                    },
                    {
                      title: "Front Desk",
                      detail: "Manage front desk operations",
                      icon: ConciergeBell,
                      color: "purple",
                      page: "Front Desk"
                    }
                  ].map(item => {
                    const Icon = item.icon;

                    return (
                      <button
                        className="dashboard-quick-action"
                        key={item.title}
                        onClick={() => navigateToPage(item.page)}
                      >

                        <span className={`quick-action-icon ${item.color}`}>
                          <Icon size={18} />
                        </span>

                        <span className="quick-action-copy">
                          <strong>{item.title}</strong>
                          <small>{item.detail}</small>
                        </span>

                        <ArrowUpRight size={17} />

                      </button>
                    );
                  })}

                  <button
                    className="dashboard-licence-shortcut"
                    onClick={openSubscription}
                  >
                    <ShieldCheck size={18} />
                    <span>Manage hotel licence</span>
                    <ArrowUpRight size={16} />
                  </button>

                </motion.div>

              </section>

              {/* BOTTOM MESSAGE */}

              <section className="dashboard-bottom-message">

                <div>
                  <span>THE HOSPIQ STANDARD</span>

                  <h3>
                    Every Stay. Every Detail. Under Control.
                  </h3>

                  <p>
                    Designed to bring clarity, structure and
                    confidence to hotel operations.
                  </p>
                </div>

                <motion.div
                  animate={{
                    rotate: [0, 8, -8, 0],
                    scale: [1, 1.05, 1]
                  }}
                  transition={{
                    duration: 5,
                    repeat: Infinity
                  }}
                >
                  <Sparkles size={34} />
                </motion.div>

              </section>

              <footer className="dashboard-footer">
                <span>HOSPIQ HOTEL MANAGEMENT SYSTEM</span>
                <span>
                  Developed by JOMA'S MEDIA · Powered by JOMA'S MEDIA
                </span>
              </footer>

            </>

          ) : ActivePageComponent ? (

            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <ActivePageComponent />
            </motion.div>

          ) : (

            <section className="dashboard-coming-soon">
              <div>
                <CircleHelp size={30} />
              </div>

              <span>HOSPIQ WORKSPACE</span>

              <h2>Page not found</h2>

              <p>
                This workspace section could not be loaded.
              </p>

              <button onClick={() => navigateToPage("Overview")}>
                Return to overview
              </button>
            </section>

          )}

        </div>

      </main>

    </div>
  );
}
