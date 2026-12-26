
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, BedDouble, CalendarDays, Users, CreditCard,
  BarChart3, Settings as SettingsIcon, Bell, Menu, X, LogOut,
  ChevronDown, ArrowUpRight, Building2, Wallet, Sparkles,
  ShieldCheck, Hotel, ClipboardList, Wrench, Utensils, Package,
  UserCog, Shield, ConciergeBell, BellRing, AlertTriangle
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useWorkspace } from "../context/WorkspaceContext";
import DashboardLiveStats from "../components/DashboardLiveStats";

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

const PAGE_COMPONENTS = {
  "Front Desk": FrontDesk,
  Rooms,
  Bookings,
  Guests,
  Housekeeping,
  Maintenance,
  "Restaurant & POS": Restaurant,
  Inventory,
  Payments,
  Expenses,
  "Reports & Analytics": Reports,
  "Staff Management": Staff,
  Notifications,
  Security,
  Settings
};

const ROLE_NAVIGATION = {
  owner: [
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
  ],

  manager: [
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
        { label: "Settings", icon: SettingsIcon }
      ]
    }
  ],

  receptionist: [
    {
      title: "FRONT OFFICE",
      items: [
        { label: "Front Desk", icon: ConciergeBell },
        { label: "Bookings", icon: CalendarDays },
        { label: "Guests", icon: Users }
      ]
    },
    {
      title: "DAILY OPERATIONS",
      items: [
        { label: "Housekeeping", icon: ClipboardList },
        { label: "Maintenance", icon: Wrench },
        { label: "Restaurant & POS", icon: Utensils },
        { label: "Payments", icon: CreditCard }
      ]
    },
    {
      title: "WORKSPACE",
      items: [
        { label: "Notifications", icon: BellRing }
      ]
    }
  ]
};

const ROLE_LABELS = {
  owner: "Hotel Owner",
  manager: "Hotel Manager",
  receptionist: "Receptionist"
};

export default function Dashboard() {
  const navigate = useNavigate();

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
    workspace?.hotel ||
    workspaceResponse?.hotel ||
    {};

  const hotelId =
    hotel.id ||
    workspace?.hotel_id ||
    "";

  const role = String(
    workspace?.membership?.role ||
    workspace?.role ||
    workspaceResponse?.membership?.role ||
    ""
  ).toLowerCase();

  const roleKey = [
    "owner",
    "manager",
    "receptionist"
  ].includes(role)
    ? role
    : "receptionist";

  const navigation = ROLE_NAVIGATION[roleKey];

  const allowedPages = useMemo(
    () =>
      new Set(
        navigation.flatMap(group =>
          group.items.map(item => item.label)
        )
      ),
    [navigation]
  );

  const [activePage, setActivePage] = useState(
    roleKey === "receptionist"
      ? "Front Desk"
      : "Overview"
  );

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    const defaultPage =
      roleKey === "receptionist"
        ? "Front Desk"
        : "Overview";

    if (!allowedPages.has(activePage)) {
      setActivePage(defaultPage);
    }
  }, [roleKey, allowedPages, activePage]);

  const fullName =
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Team Member";

  const hotelName =
    hotel.hotel_name ||
    hotel.name ||
    "Hotel Workspace";

  // Licence state is calculated by the authenticated Worker and included
  // in /api/me. Keep the dashboard banner in sync with that server result.
  const license = workspace?.license || {};
  const trialExpired =
    license.status === "expired" ||
    hotel.license_status === "expired" ||
    license.trial_expired === true ||
    hotel.trial_expired === true;
  const trialing =
    !trialExpired &&
    (license.status === "trialing" || hotel.license_status === "trialing");
  const trialDaysRemaining = Number(
    license.trial_days_remaining ?? hotel.trial_days_remaining ?? 0
  );
  const Page = PAGE_COMPONENTS[activePage];

  function openPage(page) {
    if (!allowedPages.has(page)) return;

    setActivePage(page);
    setSidebarOpen(false);
    setAccountOpen(false);
  }

  async function handleSignOut() {
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (err) {
      console.error("Sign out failed:", err);
    }
  }

  function openSubscription() {
    if (roleKey !== "receptionist") {
      navigate("/subscription");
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
            <h2>
              HOSPIQ<span>.</span>
            </h2>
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
          <span>
            {roleKey === "receptionist"
              ? "FRONT DESK MENU"
              : "WORKSPACE MENU"}
          </span>
        </div>

        <nav className="dashboard-navigation">
          {navigation.map(group => (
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
                    onClick={() => openPage(item.label)}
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

          {roleKey !== "receptionist" && (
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
                Manage your hotel activation and licence details.
              </p>

              <span>
                Manage licence <ArrowUpRight size={15} />
              </span>
            </motion.button>
          )}

          <div className="dashboard-sidebar-credit">
            <span>Developed by</span>
            <strong>JOMA'S MEDIA</strong>
            <small>Powered by JOMA'S MEDIA</small>
          </div>

        </div>
      </aside>

      <main className="dashboard-main">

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
                HOSPIQ /{" "}
                {roleKey === "receptionist"
                  ? "FRONT OFFICE"
                  : "WORKSPACE"}{" "}
                / {activePage.toUpperCase()}
              </p>

              <h1>{activePage}</h1>
            </div>

          </div>

          <div className="dashboard-topbar-right">

            <div className="dashboard-topbar-date">
              <Building2 size={15} />
              <span>{hotelName}</span>
            </div>

            <button
              className="dashboard-notification-button"
              aria-label="Open notifications"
              onClick={() => openPage("Notifications")}
            >
              <Bell size={18} />
            </button>

            <div className="dashboard-account-wrapper">

              <button
                className="dashboard-account"
                onClick={() =>
                  setAccountOpen(value => !value)
                }
              >
                <div className="dashboard-avatar">
                  {fullName.charAt(0).toUpperCase()}
                </div>

                <div className="dashboard-account-details">
                  <strong>{fullName}</strong>
                  <span>{ROLE_LABELS[roleKey]}</span>
                </div>

                <ChevronDown size={16} />
              </button>

              <AnimatePresence>
                {accountOpen && (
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

                    {roleKey !== "receptionist" && (
                      <button onClick={openSubscription}>
                        <ShieldCheck size={16} />
                        Manage Licence
                      </button>
                    )}

                    {allowedPages.has("Settings") && (
                      <button
                        onClick={() => openPage("Settings")}
                      >
                        <SettingsIcon size={16} />
                        Workspace Settings
                      </button>
                    )}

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

        <div className="dashboard-content">

          {activePage === "Overview" &&
          roleKey !== "receptionist" ? (

            <>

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

                  <button onClick={() => openPage("Rooms")}>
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

                  <Hotel
                    size={65}
                    strokeWidth={1.25}
                  />

                  <span>H</span>
                </motion.div>

                <div className="welcome-glow" />

              </motion.section>

              {(trialExpired || trialing) && (
                <section
                  className={`dashboard-trial-alert ${trialExpired ? "is-expired" : "is-trialing"}`}
                  role="status"
                  aria-live="polite"
                >
                  <div className="dashboard-trial-alert-icon">
                    <AlertTriangle size={21} />
                  </div>
                  <div className="dashboard-trial-alert-copy">
                    <strong>
                      {trialExpired
                        ? "Your 7-day free trial has ended"
                        : `Your free trial has ${trialDaysRemaining} ${trialDaysRemaining === 1 ? "day" : "days"} remaining`}
                    </strong>
                    <p>
                      {trialExpired
                        ? "Your hotel records are safe, but operational features are restricted until your licence is activated."
                        : "Activate your HOSPIQ licence before your trial ends to continue using all hotel operations."}
                    </p>
                  </div>
                  {roleKey === "owner" && (
                    <button
                      type="button"
                      className="dashboard-trial-alert-action"
                      onClick={openSubscription}
                    >
                      {trialExpired ? "Activate licence" : "View licence"}
                      <ArrowUpRight size={16} />
                    </button>
                  )}
                </section>
              )}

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
                  <span>{error}</span>

                  <button onClick={refreshWorkspace}>
                    Retry
                  </button>
                </div>
              )}

              <section className="dashboard-section-heading">
                <div>
                  <span>YOUR BUSINESS AT A GLANCE</span>
                  <h3>Hotel Overview</h3>
                  <p>
                    A snapshot of your hotel operations.
                  </p>
                </div>
              </section>

              <DashboardLiveStats
                hotelId={hotelId}
                role={roleKey}
              />

              <section className="dashboard-lower-grid">

                <div className="dashboard-panel dashboard-activity-panel">

                  <div className="dashboard-panel-heading">
                    <div>
                      <span>WORKSPACE UPDATES</span>
                      <h3>Recent Activity</h3>
                      <p>
                        Your hotel activity will be organised here.
                      </p>
                    </div>
                  </div>

                  <div className="dashboard-empty-state">

                    <div className="empty-state-icon">
                      <CalendarDays size={27} />
                    </div>

                    <h4>
                      Your activity feed is getting ready
                    </h4>

                    <p>
                      Guest check-ins, bookings and payment
                      updates will appear here when connected
                      to the activity feed.
                    </p>

                  </div>
                </div>

                <div className="dashboard-panel dashboard-quick-panel">

                  <div className="dashboard-panel-heading">
                    <div>
                      <span>SHORTCUTS</span>
                      <h3>Quick Actions</h3>
                      <p>
                        Get to important tasks faster.
                      </p>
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
                      icon: CalendarDays,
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
                      title: "Staff Management",
                      detail: "Manage hotel employees",
                      icon: UserCog,
                      color: "purple",
                      page: "Staff Management"
                    }
                  ]
                    .filter(item =>
                      allowedPages.has(item.page)
                    )
                    .map(item => {
                      const Icon = item.icon;

                      return (
                        <button
                          className="dashboard-quick-action"
                          key={item.title}
                          onClick={() => openPage(item.page)}
                        >
                          <span
                            className={`quick-action-icon ${item.color}`}
                          >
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

                </div>
              </section>

            </>

          ) : Page ? (

            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <Page />
            </motion.div>

          ) : (

            <section className="dashboard-coming-soon">

              <div>
                <ShieldCheck size={30} />
              </div>

              <span>HOSPIQ WORKSPACE</span>

              <h2>Access unavailable</h2>

              <p>
                This section is not available for your assigned role.
              </p>

              <button
                onClick={() =>
                  openPage(
                    roleKey === "receptionist"
                      ? "Front Desk"
                      : "Overview"
                  )
                }
              >
                Return to your workspace
              </button>

            </section>

          )}

        </div>
      </main>
    </div>
  );
}
