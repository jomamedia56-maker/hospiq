
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2, MapPin, Phone, Mail, Globe, Clock, Bell, ShieldCheck,
  User, Save, RefreshCw, CheckCircle2, AlertCircle, Settings as SettingsIcon,
  Lock, CalendarDays, X, Hotel, CreditCard, ChevronRight
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Settings.css";

const DEFAULTS = {
  profile: {
    website: "",
    city: "",
    state: "",
    country: "Nigeria",
    description: ""
  },
  preferences: {
    checkIn: "14:00",
    checkOut: "12:00",
    currency: "NGN",
    timezone: "Africa/Lagos",
    dateFormat: "DD/MM/YYYY",
    language: "English"
  },
  notification_preferences: {
    booking: true,
    payments: true,
    housekeeping: true,
    staff: false,
    system: true,
    marketing: false
  },
  security_preferences: {
    loginAlerts: true,
    sessionReminder: true
  }
};

const SECTIONS = [
  { id: "hotel", label: "Hotel Profile", icon: Building2 },
  { id: "operations", label: "Operations", icon: Clock },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "account", label: "Account", icon: User }
];

function Toggle({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      className={`settings-toggle ${checked ? "active" : ""}`}
      onClick={() => onChange(!checked)}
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
  const {
    workspaceResponse,
    loading: workspaceLoading
  } = useWorkspace();

  const workspaces = workspaceResponse?.workspaces || [];

  const workspace =
    workspaces.length === 1 ? workspaces[0] : null;

  const hotel =
    workspace?.hotel || workspaceResponse?.hotel || {};

  const hotelId =
    hotel.id || workspace?.hotel_id || "";

  const role = String(
    workspace?.membership?.role ||
    workspace?.role ||
    workspaceResponse?.membership?.role ||
    ""
  ).toLowerCase();

  const canManage = [
    "owner",
    "manager",
    "hotel_owner"
  ].includes(role);

  const [activeSection, setActiveSection] = useState("hotel");

  const [settings, setSettings] = useState(DEFAULTS);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const hotelName =
    hotel.hotel_name || hotel.name || "Hotel workspace";

  const hotelEmail =
    hotel.email || hotel.contact_email || "";

  const hotelPhone =
    hotel.phone || hotel.contact_phone || "";

  const hotelAddress =
    hotel.address || "";

  const loadSettings = async () => {
    if (!hotelId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    setNotice("");

    try {
      const result = await apiRequest(
        `/api/settings?hotel_id=${encodeURIComponent(hotelId)}`
      );

      const saved = result?.settings || {};

      setSettings({
        profile: {
          ...DEFAULTS.profile,
          ...(saved.profile || {})
        },

        preferences: {
          ...DEFAULTS.preferences,
          ...(saved.preferences || {})
        },

        notification_preferences: {
          ...DEFAULTS.notification_preferences,
          ...(saved.notification_preferences || {})
        },

        security_preferences: {
          ...DEFAULTS.security_preferences,
          ...(saved.security_preferences || {})
        }
      });
    } catch (err) {
      setError(
        err.message || "Could not load saved settings."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, [hotelId]);

  const update = (section, key, value) => {
    setSettings(current => ({
      ...current,
      [section]: {
        ...current[section],
        [key]: value
      }
    }));
  };

  const save = async () => {
    if (!canManage) {
      setError(
        "Only the hotel owner or manager can change workspace settings."
      );
      return;
    }

    if (!hotelId) {
      setError("Hotel workspace could not be identified.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await apiRequest("/api/settings", {
        method: "PATCH",
        body: {
          hotel_id: hotelId,
          ...settings
        }
      });

      setNotice(
        "Your hotel settings have been saved successfully."
      );
    } catch (err) {
      setError(
        err.message || "Settings could not be saved."
      );
    } finally {
      setSaving(false);
    }
  };

  const profileItems = [
    ["website", "Website", "https://yourhotel.com", Globe],
    ["city", "City", "Enter city", MapPin],
    ["state", "State", "Enter state", MapPin],
    ["country", "Country", "Nigeria", Globe]
  ];

  const notificationItems = [
    [
      "booking",
      "Booking Notifications",
      "Updates when booking activity changes."
    ],
    [
      "payments",
      "Payment Notifications",
      "Alerts about payment activity."
    ],
    [
      "housekeeping",
      "Housekeeping Updates",
      "Room cleaning and maintenance updates."
    ],
    [
      "staff",
      "Staff Notifications",
      "Staff and team activity updates."
    ],
    [
      "system",
      "System Notifications",
      "Important HOSPIQ workspace messages."
    ],
    [
      "marketing",
      "Product Updates",
      "HOSPIQ news and product announcements."
    ]
  ];

  const securityItems = [
    [
      "loginAlerts",
      "Login Alerts",
      "Preference for alerts about account login activity."
    ],
    [
      "sessionReminder",
      "Session Reminder",
      "Preference for reminders about active account sessions."
    ]
  ];

  if (workspaceLoading || loading) {
    return (
      <div className="settings-page">
        <div className="settings-loading">
          <RefreshCw
            className="settings-spin"
            size={24}
          />
          <span>Loading saved workspace settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="settings-page">

      {/* PAGE HEADER */}
      <motion.div
        className="settings-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="settings-eyebrow">
            WORKSPACE CONTROL CENTRE
          </span>

          <h2>Settings</h2>

          <p>
            Manage your hotel preferences, workspace and account.
          </p>
        </div>

        <div className="settings-header-icon">
          <SettingsIcon size={24} />
        </div>
      </motion.div>

      {/* MARQUEE */}
      <div className="settings-marquee">
        <div className="settings-marquee-track">
          {Array.from({ length: 2 }).map((_, i) => (
            <div
              className="settings-marquee-group"
              key={i}
            >
              <span>YOUR HOTEL</span>
              <i />

              <span>YOUR PREFERENCES</span>
              <i />

              <span>YOUR WORKSPACE</span>
              <i />

              <span>EVERY DETAIL UNDER CONTROL</span>
              <i />
            </div>
          ))}
        </div>
      </div>

      {/* NOTIFICATIONS */}
      <AnimatePresence>
        {(notice || error) && (
          <motion.div
            className={`settings-notice ${error ? "error" : "success"}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
          >
            {error
              ? <AlertCircle size={18} />
              : <CheckCircle2 size={18} />
            }

            <span>{error || notice}</span>

            <button
              type="button"
              onClick={() => {
                setError("");
                setNotice("");
              }}
              aria-label="Dismiss notification"
            >
              <X size={17} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {workspaces.length > 1 && (
        <div className="settings-inline-alert">
          <AlertCircle size={18} />

          <span>
            Multiple hotel workspaces found. Select one workspace
            before editing settings.
          </span>
        </div>
      )}

      <div className="settings-layout">

        {/* SIDEBAR */}
        <aside className="settings-sidebar">

          <div className="settings-sidebar-heading">
            <span>SETTINGS MENU</span>
          </div>

          {SECTIONS.map(section => {
            const Icon = section.icon;

            return (
              <button
                type="button"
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
        </aside>

        {/* MAIN CONTENT */}
        <main className="settings-main">

          {/* HOTEL PROFILE */}
          {activeSection === "hotel" && (
            <>
              <div className="settings-section-heading">
                <div>
                  <span className="settings-eyebrow">
                    HOTEL INFORMATION
                  </span>

                  <h3>Hotel Profile</h3>

                  <p>
                    Registered identity is shown below.
                    Additional profile details are saved as
                    workspace settings.
                  </p>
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
                      : "Workspace identification unavailable"
                    }
                  </p>
                </div>

                <span className="settings-status-pill">
                  <i />
                  Workspace
                </span>
              </div>

              <div className="settings-form-grid">

                <Field
                  label="Registered Hotel Name"
                  icon={Building2}
                >
                  <input value={hotelName} readOnly />
                </Field>

                <Field
                  label="Registered Hotel Email"
                  icon={Mail}
                >
                  <input
                    value={hotelEmail}
                    readOnly
                    placeholder="Not provided"
                  />
                </Field>

                <Field
                  label="Registered Contact Phone"
                  icon={Phone}
                >
                  <input
                    value={hotelPhone}
                    readOnly
                    placeholder="Not provided"
                  />
                </Field>

                <Field
                  label="Registered Address"
                  icon={MapPin}
                >
                  <input
                    value={hotelAddress}
                    readOnly
                    placeholder="Not provided"
                  />
                </Field>

                {profileItems.map(
                  ([key, label, placeholder, Icon]) => (
                    <Field
                      key={key}
                      label={label}
                      icon={Icon}
                    >
                      <input
                        value={settings.profile[key] || ""}
                        placeholder={placeholder}
                        onChange={e =>
                          update("profile", key, e.target.value)
                        }
                        disabled={!canManage}
                      />
                    </Field>
                  )
                )}
              </div>

              <Field label="About Your Hotel">
                <textarea
                  rows="4"
                  value={settings.profile.description || ""}
                  onChange={e =>
                    update("profile", "description", e.target.value)
                  }
                  placeholder="Write a short description of your hotel..."
                  disabled={!canManage}
                />
              </Field>

              <div className="settings-info-note">
                <ShieldCheck size={17} />

                <span>
                  Registered hotel identity fields are read-only here.
                  Website, location details and description are saved
                  separately as profile preferences.
                </span>
              </div>
            </>
          )}

          {/* OPERATIONS */}
          {activeSection === "operations" && (
            <>
              <div className="settings-section-heading">
                <div>
                  <span className="settings-eyebrow">
                    DAILY MANAGEMENT
                  </span>

                  <h3>Operational Preferences</h3>

                  <p>
                    Set the default operating standards for your hotel.
                  </p>
                </div>

                <div className="settings-heading-icon">
                  <Clock size={22} />
                </div>
              </div>

              <div className="settings-form-grid">

                <Field
                  label="Standard Check-in Time"
                  icon={Clock}
                >
                  <input
                    type="time"
                    value={settings.preferences.checkIn}
                    onChange={e =>
                      update("preferences", "checkIn", e.target.value)
                    }
                    disabled={!canManage}
                  />
                </Field>

                <Field
                  label="Standard Check-out Time"
                  icon={Clock}
                >
                  <input
                    type="time"
                    value={settings.preferences.checkOut}
                    onChange={e =>
                      update("preferences", "checkOut", e.target.value)
                    }
                    disabled={!canManage}
                  />
                </Field>

                <Field
                  label="Default Currency"
                  icon={CreditCard}
                >
                  <select
                    value={settings.preferences.currency}
                    onChange={e =>
                      update("preferences", "currency", e.target.value)
                    }
                    disabled={!canManage}
                  >
                    <option value="NGN">Nigerian Naira (NGN)</option>
                    <option value="USD">US Dollar (USD)</option>
                    <option value="GBP">British Pound (GBP)</option>
                    <option value="EUR">Euro (EUR)</option>
                  </select>
                </Field>

                <Field
                  label="Time Zone"
                  icon={Globe}
                >
                  <select
                    value={settings.preferences.timezone}
                    onChange={e =>
                      update("preferences", "timezone", e.target.value)
                    }
                    disabled={!canManage}
                  >
                    <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
                    <option value="Africa/Accra">Africa/Accra (GMT)</option>
                    <option value="Europe/London">Europe/London</option>
                    <option value="America/New_York">America/New York</option>
                  </select>
                </Field>

                <Field
                  label="Date Format"
                  icon={CalendarDays}
                >
                  <select
                    value={settings.preferences.dateFormat}
                    onChange={e =>
                      update("preferences", "dateFormat", e.target.value)
                    }
                    disabled={!canManage}
                  >
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </Field>

                <Field
                  label="Dashboard Language"
                  icon={Globe}
                >
                  <select
                    value={settings.preferences.language}
                    onChange={e =>
                      update("preferences", "language", e.target.value)
                    }
                    disabled={!canManage}
                  >
                    <option value="English">English</option>
                  </select>
                </Field>

              </div>

              <div className="settings-info-note">
                <AlertCircle size={17} />

                <span>
                  These preferences are stored in the hotel settings
                  record. Existing modules may still need to read
                  these preferences before they affect displayed
                  formats and defaults.
                </span>
              </div>
            </>
          )}

          {/* NOTIFICATIONS */}
          {activeSection === "notifications" && (
            <>
              <div className="settings-section-heading">
                <div>
                  <span className="settings-eyebrow">
                    STAY INFORMED
                  </span>

                  <h3>Notification Preferences</h3>

                  <p>
                    Choose which categories of workspace notifications
                    you prefer.
                  </p>
                </div>

                <div className="settings-heading-icon">
                  <Bell size={22} />
                </div>
              </div>

              <div className="settings-option-list">
                {notificationItems.map(
                  ([key, title, description]) => (
                    <div
                      className="settings-option-row"
                      key={key}
                    >
                      <div className="settings-option-icon">
                        <Bell size={18} />
                      </div>

                      <div className="settings-option-copy">
                        <strong>{title}</strong>
                        <p>{description}</p>
                      </div>

                      <Toggle
                        checked={
                          !!settings.notification_preferences[key]
                        }
                        disabled={!canManage}
                        onChange={value =>
                          update(
                            "notification_preferences",
                            key,
                            value
                          )
                        }
                      />
                    </div>
                  )
                )}
              </div>
            </>
          )}

          {/* SECURITY */}
          {activeSection === "security" && (
            <>
              <div className="settings-section-heading">
                <div>
                  <span className="settings-eyebrow">
                    PROTECT YOUR WORKSPACE
                  </span>

                  <h3>Security Preferences</h3>

                  <p>
                    Saved notification preferences for account
                    security events.
                  </p>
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
                    HOSPIQ uses authenticated sessions and backend
                    access checks for protected operations.
                  </p>
                </div>

                <span className="settings-security-label">
                  Protected
                </span>
              </div>

              <div className="settings-option-list">
                {securityItems.map(
                  ([key, title, description]) => (
                    <div
                      className="settings-option-row"
                      key={key}
                    >
                      <div className="settings-option-icon">
                        <ShieldCheck size={18} />
                      </div>

                      <div className="settings-option-copy">
                        <strong>{title}</strong>
                        <p>{description}</p>
                      </div>

                      <Toggle
                        checked={
                          !!settings.security_preferences[key]
                        }
                        disabled={!canManage}
                        onChange={value =>
                          update(
                            "security_preferences",
                            key,
                            value
                          )
                        }
                      />
                    </div>
                  )
                )}
              </div>

              <div className="settings-info-note">
                <AlertCircle size={17} />

                <span>
                  These saved preferences do not enable two-factor
                  authentication or change session expiry. Those
                  controls require separate authentication-provider
                  implementation.
                </span>
              </div>
            </>
          )}

          {/* ACCOUNT */}
          {activeSection === "account" && (
            <>
              <div className="settings-section-heading">
                <div>
                  <span className="settings-eyebrow">
                    YOUR HOSPIQ ACCOUNT
                  </span>

                  <h3>Account Information</h3>

                  <p>
                    Review workspace identification and access.
                  </p>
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
                  <span>Your workspace role</span>
                  <strong>{role || "Not available"}</strong>
                </div>

                <div>
                  <span>Workspace count</span>
                  <strong>{workspaces.length}</strong>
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
                    <small>
                      Manage your hotel's HOSPIQ licence.
                    </small>
                  </span>

                  <ChevronRight size={18} />
                </div>

                <div>
                  <ShieldCheck size={19} />

                  <span>
                    <strong>Account Protection</strong>
                    <small>
                      Authentication and account security.
                    </small>
                  </span>

                  <ChevronRight size={18} />
                </div>
              </div>
            </>
          )}

          {/* SAVE AND RELOAD ACTIONS */}
          <div className="settings-actions">

            <div className="settings-save-row">

              <div className="settings-save-message">
                <ShieldCheck size={18} />

                <span>
                  {canManage
                    ? "Your changes will be saved to this hotel workspace."
                    : "Only owners and managers can save workspace settings."
                  }
                </span>
              </div>

              <button
                type="button"
                className="settings-save-btn"
                onClick={save}
                disabled={
                  !canManage ||
                  saving ||
                  !hotelId
                }
              >
                {saving
                  ? <RefreshCw size={18} className="settings-spin" />
                  : <Save size={18} />
                }

                <span>
                  {saving ? "Saving changes..." : "Save Settings"}
                </span>
              </button>

            </div>

            <button
              type="button"
              className="settings-refresh-btn"
              onClick={loadSettings}
              disabled={loading || saving || !hotelId}
            >
              <RefreshCw
                size={17}
                className={loading ? "settings-spin" : ""}
              />

              <span>
                {loading
                  ? "Reloading settings..."
                  : "Reload Saved Settings"
                }
              </span>
            </button>

          </div>
        </main>
      </div>

      <footer className="settings-footer">
        HOSPIQ · Developed by JOMA'S MEDIA · Powered by JOMA'S MEDIA
      </footer>

    </div>
  );
}
