
import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  MapPin,
  Phone,
  Mail,
  Globe,
  Clock,
  Bell,
  ShieldCheck,
  User,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Settings as SettingsIcon,
  Lock,
  CalendarDays,
  X,
  Hotel,
  CreditCard,
  ChevronRight
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";
import "./Settings.css";

const SECTIONS = [
  { id: "hotel", label: "Hotel Profile", icon: Building2 },
  { id: "operations", label: "Operations", icon: Clock },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "account", label: "Account", icon: User }
];

function getHotelDetails(workspaceResponse) {
  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};

  return { workspace, hotel, workspaces };
}

function Toggle({ checked, onChange, disabled = false }) {
  return (
    <button
      type="button"
      className={`settings-toggle ${checked ? "active" : ""}`}
      onClick={() => !disabled && onChange(!checked)}
      aria-pressed={checked}
      disabled={disabled}
    >
      <span />
    </button>
  );
}

function Field({ label, icon: Icon, children, hint }) {
  return (
    <label className="settings-field">
      <span className="settings-field-label">{label}</span>
      <div className="settings-input-wrap">
        {Icon && <Icon size={17} />}
        {children}
      </div>
      {hint && <small>{hint}</small>}
    </label>
  );
}

export default function Settings() {
  const { workspaceResponse, loading: workspaceLoading } = useWorkspace();

  const { hotel, workspace, workspaces } = useMemo(
    () => getHotelDetails(workspaceResponse),
    [workspaceResponse]
  );

  const [activeSection, setActiveSection] = useState("hotel");
  const [showNotice, setShowNotice] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState(() => ({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    country: "Nigeria",
    website: "",
    description: ""
  }));

  const [preferences, setPreferences] = useState({
    checkIn: "14:00",
    checkOut: "12:00",
    currency: "NGN",
    timezone: "Africa/Lagos",
    dateFormat: "DD/MM/YYYY",
    language: "English"
  });

  const [notifications, setNotifications] = useState({
    booking: true,
    payments: true,
    housekeeping: true,
    staff: false,
    system: true,
    marketing: false
  });

  const [security, setSecurity] = useState({
    loginAlerts: true,
    sessionReminder: true
  });

  const hotelName =
    hotel?.name ||
    hotel?.hotel_name ||
    workspace?.name ||
    "Hotel workspace";

  const hotelEmail =
    hotel?.email ||
    hotel?.contact_email ||
    "";

  const hotelPhone =
    hotel?.phone ||
    hotel?.contact_phone ||
    "";

  const hotelAddress =
    hotel?.address ||
    "";

  const hotelId =
    hotel?.id ||
    workspace?.hotel_id ||
    workspace?.id ||
    "";

  function updateProfile(key, value) {
    setProfile(current => ({ ...current, [key]: value }));
  }

  function updatePreference(key, value) {
    setPreferences(current => ({ ...current, [key]: value }));
  }

  function updateNotification(key, value) {
    setNotifications(current => ({ ...current, [key]: value }));
  }

  function showMessage(message) {
    setNotice(message);
    setShowNotice(true);
    window.setTimeout(() => setShowNotice(false), 4500);
  }

  function handleSave() {
    showMessage(
      "Settings interface is ready. Database saving will be enabled after the Settings API is connected."
    );
  }

  function renderHotelSection() {
    return (
      <>
        <div className="settings-section-heading">
          <div>
            <span className="settings-eyebrow">HOTEL INFORMATION</span>
            <h3>Hotel Profile</h3>
            <p>View and prepare your hotel's business information.</p>
          </div>
          <div className="settings-heading-icon">
            <Building2 size={22} />
          </div>
        </div>

        <div className="settings-profile-banner">
          <div className="settings-hotel-avatar">
            <Hotel size={30} />
          </div>
          <div>
            <span>ACTIVE HOTEL WORKSPACE</span>
            <h4>{hotelName}</h4>
            <p>
              {hotelId
                ? `Workspace ID: ${hotelId}`
                : "Workspace identification unavailable"}
            </p>
          </div>
          <span className="settings-status-pill">
            <i /> Workspace
          </span>
        </div>

        {workspaces.length > 1 && (
          <div className="settings-inline-alert">
            <AlertCircle size={18} />
            <span>
              Multiple hotel workspaces were found. Select the correct
              workspace in your workspace switcher before editing hotel
              information.
            </span>
          </div>
        )}

        <div className="settings-form-grid">
          <Field label="Hotel Name" icon={Building2}>
            <input value={hotelName} readOnly />
          </Field>

          <Field label="Hotel Email" icon={Mail}>
            <input value={hotelEmail || profile.email} readOnly={!profile.email} onChange={e => updateProfile("email", e.target.value)} placeholder="Hotel email address" />
          </Field>

          <Field label="Contact Phone" icon={Phone}>
            <input value={hotelPhone || profile.phone} readOnly={!profile.phone} onChange={e => updateProfile("phone", e.target.value)} placeholder="Hotel phone number" />
          </Field>

          <Field label="Website" icon={Globe}>
            <input value={profile.website} onChange={e => updateProfile("website", e.target.value)} placeholder="https://yourhotel.com" />
          </Field>

          <Field label="Street Address" icon={MapPin}>
            <input value={hotelAddress || profile.address} readOnly={!profile.address} onChange={e => updateProfile("address", e.target.value)} placeholder="Hotel street address" />
          </Field>

          <Field label="City">
            <input value={profile.city} onChange={e => updateProfile("city", e.target.value)} placeholder="Enter city" />
          </Field>

          <Field label="State">
            <input value={profile.state} onChange={e => updateProfile("state", e.target.value)} placeholder="Enter state" />
          </Field>

          <Field label="Country">
            <input value={profile.country} onChange={e => updateProfile("country", e.target.value)} />
          </Field>
        </div>

        <Field label="About Your Hotel">
          <textarea
            rows="4"
            value={profile.description}
            onChange={e => updateProfile("description", e.target.value)}
            placeholder="Write a short description of your hotel..."
          />
        </Field>

        <div className="settings-info-note">
          <ShieldCheck size={17} />
          <span>
            Your registered hotel identity is displayed from your workspace.
            Editing and saving profile changes will be enabled after backend
            integration.
          </span>
        </div>
      </>
    );
  }

  function renderOperationsSection() {
    return (
      <>
        <div className="settings-section-heading">
          <div>
            <span className="settings-eyebrow">DAILY MANAGEMENT</span>
            <h3>Operational Preferences</h3>
            <p>Configure the preferred operating standards for your hotel.</p>
          </div>
          <div className="settings-heading-icon">
            <Clock size={22} />
          </div>
        </div>

        <div className="settings-form-grid">
          <Field label="Standard Check-in Time" icon={Clock}>
            <input
              type="time"
              value={preferences.checkIn}
              onChange={e => updatePreference("checkIn", e.target.value)}
            />
          </Field>

          <Field label="Standard Check-out Time" icon={Clock}>
            <input
              type="time"
              value={preferences.checkOut}
              onChange={e => updatePreference("checkOut", e.target.value)}
            />
          </Field>

          <Field label="Default Currency" icon={CreditCard}>
            <select
              value={preferences.currency}
              onChange={e => updatePreference("currency", e.target.value)}
            >
              <option value="NGN">Nigerian Naira (NGN)</option>
              <option value="USD">US Dollar (USD)</option>
              <option value="GBP">British Pound (GBP)</option>
              <option value="EUR">Euro (EUR)</option>
            </select>
          </Field>

          <Field label="Time Zone" icon={Globe}>
            <select
              value={preferences.timezone}
              onChange={e => updatePreference("timezone", e.target.value)}
            >
              <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
              <option value="Africa/Accra">Africa/Accra (GMT)</option>
              <option value="Europe/London">Europe/London</option>
              <option value="America/New_York">America/New York</option>
            </select>
          </Field>

          <Field label="Date Format" icon={CalendarDays}>
            <select
              value={preferences.dateFormat}
              onChange={e => updatePreference("dateFormat", e.target.value)}
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </Field>

          <Field label="Dashboard Language" icon={Globe}>
            <select
              value={preferences.language}
              onChange={e => updatePreference("language", e.target.value)}
            >
              <option value="English">English</option>
            </select>
          </Field>
        </div>

        <div className="settings-info-note">
          <AlertCircle size={17} />
          <span>
            These preferences currently remain in this page's state and are
            not yet applied to hotel operations.
          </span>
        </div>
      </>
    );
  }

  function renderNotificationsSection() {
    const items = [
      {
        id: "booking",
        title: "Booking Notifications",
        description: "Receive updates when booking activity changes."
      },
      {
        id: "payments",
        title: "Payment Notifications",
        description: "Receive alerts about payment activity."
      },
      {
        id: "housekeeping",
        title: "Housekeeping Updates",
        description: "Receive room cleaning and maintenance updates."
      },
      {
        id: "staff",
        title: "Staff Notifications",
        description: "Receive staff and team activity updates."
      },
      {
        id: "system",
        title: "System Notifications",
        description: "Important HOSPIQ system and workspace messages."
      },
      {
        id: "marketing",
        title: "Product Updates",
        description: "Receive HOSPIQ news and product announcements."
      }
    ];

    return (
      <>
        <div className="settings-section-heading">
          <div>
            <span className="settings-eyebrow">STAY INFORMED</span>
            <h3>Notifications</h3>
            <p>Choose the types of alerts you would like to receive.</p>
          </div>
          <div className="settings-heading-icon">
            <Bell size={22} />
          </div>
        </div>

        <div className="settings-option-list">
          {items.map(item => (
            <div className="settings-option-row" key={item.id}>
              <div className="settings-option-icon">
                <Bell size={18} />
              </div>
              <div className="settings-option-copy">
                <strong>{item.title}</strong>
                <p>{item.description}</p>
              </div>
              <Toggle
                checked={notifications[item.id]}
                onChange={value => updateNotification(item.id, value)}
              />
            </div>
          ))}
        </div>

        <div className="settings-info-note">
          <Bell size={17} />
          <span>
            Notification preferences are currently interactive previews.
            Email and in-app delivery will be connected separately.
          </span>
        </div>
      </>
    );
  }

  function renderSecuritySection() {
    return (
      <>
        <div className="settings-section-heading">
          <div>
            <span className="settings-eyebrow">PROTECT YOUR WORKSPACE</span>
            <h3>Security</h3>
            <p>Review account security preferences and access information.</p>
          </div>
          <div className="settings-heading-icon">
            <ShieldCheck size={22} />
          </div>
        </div>

        <div className="settings-security-card">
          <div className="settings-security-icon">
            <Lock size={23} />
          </div>
          <div>
            <strong>Account authentication</strong>
            <p>
              HOSPIQ uses your authenticated account session to access
              protected workspace features.
            </p>
          </div>
          <span className="settings-security-label">Protected</span>
        </div>

        <div className="settings-option-list">
          <div className="settings-option-row">
            <div className="settings-option-icon">
              <Bell size={18} />
            </div>
            <div className="settings-option-copy">
              <strong>Login Alerts</strong>
              <p>Preference for alerts about account login activity.</p>
            </div>
            <Toggle
              checked={security.loginAlerts}
              onChange={value =>
                setSecurity(current => ({ ...current, loginAlerts: value }))
              }
            />
          </div>

          <div className="settings-option-row">
            <div className="settings-option-icon">
              <Clock size={18} />
            </div>
            <div className="settings-option-copy">
              <strong>Session Reminder</strong>
              <p>Preference for reminders about active account sessions.</p>
            </div>
            <Toggle
              checked={security.sessionReminder}
              onChange={value =>
                setSecurity(current => ({
                  ...current,
                  sessionReminder: value
                }))
              }
            />
          </div>
        </div>

        <div className="settings-info-note">
          <AlertCircle size={17} />
          <span>
            These switches do not change authentication behaviour yet.
            Password changes, two-factor authentication and active session
            management must be implemented through the authentication system.
          </span>
        </div>
      </>
    );
  }

  function renderAccountSection() {
    return (
      <>
        <div className="settings-section-heading">
          <div>
            <span className="settings-eyebrow">YOUR HOSPIQ ACCOUNT</span>
            <h3>Account Information</h3>
            <p>Review your workspace and account access information.</p>
          </div>
          <div className="settings-heading-icon">
            <User size={22} />
          </div>
        </div>

        <div className="settings-account-card">
          <div className="settings-account-avatar">
            <User size={27} />
          </div>
          <div>
            <strong>{hotelName}</strong>
            <p>Hotel workspace</p>
          </div>
        </div>

        <div className="settings-detail-list">
          <div>
            <span>Workspace ID</span>
            <strong>{hotelId || "Not available"}</strong>
          </div>
          <div>
            <span>Registered Workspace</span>
            <strong>{workspace ? "Available" : "Not resolved"}</strong>
          </div>
          <div>
            <span>Workspace Count</span>
            <strong>{workspaces.length || 0}</strong>
          </div>
          <div>
            <span>Platform</span>
            <strong>HOSPIQ</strong>
          </div>
        </div>

        <div className="settings-account-links">
          <div>
            <CreditCard size={19} />
            <span>
              <strong>Subscription & Licence</strong>
              <small>Manage your hotel's HOSPIQ licence.</small>
            </span>
            <ChevronRight size={18} />
          </div>
          <div>
            <ShieldCheck size={19} />
            <span>
              <strong>Account Protection</strong>
              <small>Authentication and account security.</small>
            </span>
            <ChevronRight size={18} />
          </div>
        </div>
      </>
    );
  }

  const sectionContent = {
    hotel: renderHotelSection,
    operations: renderOperationsSection,
    notifications: renderNotificationsSection,
    security: renderSecuritySection,
    account: renderAccountSection
  };

  if (workspaceLoading) {
    return (
      <div className="settings-page">
        <div className="settings-loading">
          <RefreshCw className="settings-spin" size={24} />
          <span>Loading workspace settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <motion.div
        className="settings-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="settings-eyebrow">WORKSPACE CONTROL CENTRE</span>
          <h2>Settings</h2>
          <p>Manage your hotel preferences, workspace and account.</p>
        </div>
        <div className="settings-header-icon">
          <SettingsIcon size={24} />
        </div>
      </motion.div>

      <div className="settings-marquee">
        <div className="settings-marquee-track">
          {Array.from({ length: 2 }).map((_, index) => (
            <div className="settings-marquee-group" key={index}>
              <span>YOUR HOTEL</span><i />
              <span>YOUR PREFERENCES</span><i />
              <span>YOUR WORKSPACE</span><i />
              <span>EVERY DETAIL UNDER CONTROL</span><i />
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {showNotice && (
          <motion.div
            className="settings-notice"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            <AlertCircle size={18} />
            <span>{notice}</span>
            <button onClick={() => setShowNotice(false)}>
              <X size={17} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="settings-layout">
        <aside className="settings-sidebar">
          <div className="settings-sidebar-heading">
            <span>SETTINGS MENU</span>
          </div>

          {SECTIONS.map(section => {
            const Icon = section.icon;

            return (
              <button
                key={section.id}
                className={`settings-nav-item ${
                  activeSection === section.id ? "active" : ""
                }`}
                onClick={() => setActiveSection(section.id)}
              >
                <Icon size={18} />
                <span>{section.label}</span>
                <ChevronRight size={15} />
              </button>
            );
          })}

          <div className="settings-sidebar-footer">
            <div className="settings-sidebar-footer-icon">
              <ShieldCheck size={19} />
            </div>
            <strong>HOSPIQ Workspace</strong>
            <p>Every Stay. Every Detail. Under Control.</p>
          </div>
        </aside>

        <motion.section
          className="settings-content"
          key={activeSection}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
        >
          {sectionContent[activeSection]()}

          <div className="settings-content-footer">
            <span>
              <ShieldCheck size={15} />
              Changes are not yet connected to database storage.
            </span>
            <button
              className="settings-save-button"
              onClick={handleSave}
              disabled={saving}
            >
              <Save size={17} />
              Save Settings
            </button>
          </div>
        </motion.section>
      </div>

      <footer className="settings-footer">
        <span>HOSPIQ MANAGEMENT SYSTEM</span>
        <span>Developed by JOMA'S MEDIA</span>
      </footer>
    </div>
  );
}
