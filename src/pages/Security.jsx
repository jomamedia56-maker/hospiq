
import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ShieldCheck, Lock, Users, KeyRound, Eye, EyeOff,
  Plus, Search, Settings, CheckCircle2, AlertTriangle,
  X, Save, UserCog, ShieldAlert
} from "lucide-react";
import "./Security.css";

const defaultRoles = [
  {
    name: "Owner",
    description: "Full hotel workspace management.",
    permissions: ["Dashboard", "Bookings", "Rooms", "Guests", "Payments", "Staff", "Reports", "Settings"],
    locked: true
  },
  {
    name: "Manager",
    description: "Manages daily hotel operations.",
    permissions: ["Dashboard", "Bookings", "Rooms", "Guests", "Payments", "Staff", "Reports"],
    locked: false
  },
  {
    name: "Receptionist",
    description: "Handles front desk and guest services.",
    permissions: ["Dashboard", "Bookings", "Rooms", "Guests"],
    locked: false
  },
  {
    name: "Housekeeping",
    description: "Handles room cleaning and housekeeping.",
    permissions: ["Dashboard", "Rooms", "Housekeeping"],
    locked: false
  }
];

const permissionOptions = [
  "Dashboard", "Bookings", "Rooms", "Guests",
  "Payments", "Staff", "Reports", "Inventory",
  "Housekeeping", "Restaurant", "Maintenance", "Settings"
];

export default function Security() {
  const [roles, setRoles] = useState(defaultRoles);
  const [selectedRole, setSelectedRole] = useState(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [permissions, setPermissions] = useState([]);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [settings, setSettings] = useState({
    loginAlerts: true,
    sessionTimeout: true,
    strongPasswords: true,
    twoFactor: false
  });

  const notify = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3000);
  };

  const filteredRoles = roles.filter(role =>
    role.name.toLowerCase().includes(search.toLowerCase())
  );

  const togglePermission = (permission) => {
    setPermissions(prev =>
      prev.includes(permission)
        ? prev.filter(item => item !== permission)
        : [...prev, permission]
    );
  };

  const openNewRole = () => {
    setSelectedRole(null);
    setRoleName("");
    setRoleDescription("");
    setPermissions([]);
    setShowRoleModal(true);
  };

  const openEditRole = (role) => {
    if (role.locked) {
      notify("The Owner role is protected.");
      return;
    }

    setSelectedRole(role);
    setRoleName(role.name);
    setRoleDescription(role.description);
    setPermissions([...role.permissions]);
    setShowRoleModal(true);
  };

  const saveRole = (e) => {
    e.preventDefault();

    if (!roleName.trim()) {
      notify("Enter a role name.");
      return;
    }

    const duplicate = roles.some(role =>
      role.name.toLowerCase() === roleName.trim().toLowerCase() &&
      role.name !== selectedRole?.name
    );

    if (duplicate) {
      notify("A role with this name already exists.");
      return;
    }

    if (selectedRole) {
      setRoles(prev => prev.map(role =>
        role.name === selectedRole.name
          ? {
              ...role,
              name: roleName.trim(),
              description: roleDescription,
              permissions
            }
          : role
      ));
      notify("Role updated in this session.");
    } else {
      setRoles(prev => [
        ...prev,
        {
          name: roleName.trim(),
          description: roleDescription,
          permissions,
          locked: false
        }
      ]);
      notify("Role created in this session.");
    }

    setShowRoleModal(false);
  };

  const deleteRole = (role) => {
    if (role.locked) return;

    setRoles(prev => prev.filter(item => item.name !== role.name));
    notify("Role removed from this session.");
  };

  const toggleSetting = (key) => {
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const saveSettings = () => {
    notify("Security preferences saved for this session only.");
  };

  return (
    <div className="security-page">
      <div className="security-marquee">
        <span>
          HOSPIQ SECURITY CENTRE • PROTECT YOUR HOTEL WORKSPACE • MANAGE
          STAFF ACCESS • SAFEGUARD HOTEL OPERATIONS •
        </span>
      </div>

      <motion.div
        className="security-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="security-eyebrow">
            <ShieldCheck size={15} /> WORKSPACE PROTECTION
          </span>
          <h1>Security & Access Control</h1>
          <p>Manage role permissions and review workspace security settings.</p>
        </div>

        <div className="security-header-status">
          <ShieldCheck size={19} />
          <div>
            <strong>Security Centre</strong>
            <span>Configuration interface</span>
          </div>
        </div>
      </motion.div>

      <div className="security-stats">
        <div className="security-stat-card">
          <div className="security-stat-icon blue"><Users /></div>
          <div><span>Configured Roles</span><h2>{roles.length}</h2></div>
        </div>
        <div className="security-stat-card">
          <div className="security-stat-icon green"><ShieldCheck /></div>
          <div><span>Active Preferences</span><h2>{Object.values(settings).filter(Boolean).length}</h2></div>
        </div>
        <div className="security-stat-card">
          <div className="security-stat-icon orange"><Lock /></div>
          <div><span>Protected Roles</span><h2>{roles.filter(r => r.locked).length}</h2></div>
        </div>
      </div>

      <div className="security-warning">
        <AlertTriangle size={21} />
        <div>
          <strong>Backend enforcement is not connected yet.</strong>
          <p>
            Changes made on this page are temporary. Actual staff permissions,
            login security and access restrictions must be enforced by the
            HOSPIQ backend before they can protect hotel data.
          </p>
        </div>
      </div>

      <section className="security-section">
        <div className="security-section-heading">
          <div>
            <h3><UserCog size={18} /> Roles & Permissions</h3>
            <p>Configure the access levels available to hotel staff.</p>
          </div>
          <button className="security-primary-btn" onClick={openNewRole}>
            <Plus size={16} /> Create Role
          </button>
        </div>

        <div className="security-search">
          <Search size={17} />
          <input
            placeholder="Search roles..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="security-role-list">
          {filteredRoles.map((role, index) => (
            <motion.div
              key={role.name}
              className="security-role-card"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04 }}
            >
              <div className="security-role-top">
                <div className="security-role-icon">
                  <KeyRound size={20} />
                </div>
                <div className="security-role-info">
                  <h4>{role.name}</h4>
                  <p>{role.description}</p>
                </div>
                {role.locked && <span className="security-protected">PROTECTED</span>}
              </div>

              <div className="security-permission-tags">
                {role.permissions.map(permission => (
                  <span key={permission}>{permission}</span>
                ))}
                {role.permissions.length === 0 && <small>No permissions selected</small>}
              </div>

              <div className="security-role-actions">
                <span>{role.permissions.length} permissions</span>
                <div>
                  <button onClick={() => openEditRole(role)} disabled={role.locked}>
                    <Settings size={14} /> Edit
                  </button>
                  {!role.locked && (
                    <button
                      className="security-delete-role"
                      onClick={() => deleteRole(role)}
                    >
                      <X size={14} /> Remove
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ))}

          {filteredRoles.length === 0 && (
            <div className="security-empty">
              <Users size={27} />
              <h3>No roles found</h3>
              <p>Try another search or create a new role.</p>
            </div>
          )}
        </div>
      </section>

      <section className="security-section security-preferences">
        <div className="security-section-heading">
          <div>
            <h3><Lock size={18} /> Security Preferences</h3>
            <p>Review the security features planned for your workspace.</p>
          </div>
        </div>

        {[
          {
            key: "loginAlerts",
            title: "Login Alerts",
            description: "Notify administrators about new account logins.",
            icon: Eye
          },
          {
            key: "sessionTimeout",
            title: "Automatic Session Timeout",
            description: "End inactive sessions after a defined period.",
            icon: ClockIcon
          },
          {
            key: "strongPasswords",
            title: "Strong Password Policy",
            description: "Require stronger passwords for staff accounts.",
            icon: KeyRound
          },
          {
            key: "twoFactor",
            title: "Two-Factor Authentication",
            description: "Add an extra verification step during login.",
            icon: ShieldCheck
          }
        ].map(item => {
          const Icon = item.icon;

          return (
            <div className="security-preference-row" key={item.key}>
              <div className="security-preference-icon"><Icon size={19} /></div>
              <div className="security-preference-copy">
                <strong>{item.title}</strong>
                <p>{item.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings[item.key]}
                className={`security-switch ${settings[item.key] ? "on" : ""}`}
                onClick={() => toggleSetting(item.key)}
              >
                <span />
              </button>
            </div>
          );
        })}

        <button className="security-save-btn" onClick={saveSettings}>
          <Save size={16} /> Save Preferences
        </button>
      </section>

      <section className="security-audit-panel">
        <div className="security-audit-icon"><ShieldAlert size={22} /></div>
        <div>
          <h3>Security Monitoring & Audit History</h3>
          <p>
            Login history, failed login attempts, account changes, permission
            changes and administrator actions will appear here when audit
            logging is connected to the backend.
          </p>
          <span>BACKEND INTEGRATION PENDING</span>
        </div>
      </section>

      <div className="security-footer-note">
        <Lock size={14} />
        This page currently manages interface settings only. It does not
        independently grant or restrict real account access.
      </div>

      <AnimatePresence>
        {showRoleModal && (
          <motion.div
            className="security-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={e => {
              if (e.target === e.currentTarget) setShowRoleModal(false);
            }}
          >
            <motion.form
              className="security-modal"
              onSubmit={saveRole}
              initial={{ opacity: 0, y: 20, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20 }}
            >
              <div className="security-modal-heading">
                <div>
                  <span>STAFF ACCESS CONFIGURATION</span>
                  <h2>{selectedRole ? "Edit Role" : "Create New Role"}</h2>
                </div>
                <button type="button" onClick={() => setShowRoleModal(false)}>
                  <X size={20} />
                </button>
              </div>

              <label className="security-field">
                Role Name *
                <input
                  required
                  placeholder="e.g. Accountant"
                  value={roleName}
                  onChange={e => setRoleName(e.target.value)}
                />
              </label>

              <label className="security-field">
                Description
                <textarea
                  rows="2"
                  placeholder="Describe this role's responsibilities..."
                  value={roleDescription}
                  onChange={e => setRoleDescription(e.target.value)}
                />
              </label>

              <div className="security-permission-heading">
                <strong>Module Permissions</strong>
                <span>{permissions.length} selected</span>
              </div>

              <div className="security-permission-grid">
                {permissionOptions.map(permission => (
                  <label key={permission} className="security-permission-option">
                    <input
                      type="checkbox"
                      checked={permissions.includes(permission)}
                      onChange={() => togglePermission(permission)}
                    />
                    <span>{permission}</span>
                  </label>
                ))}
              </div>

              <div className="security-modal-actions">
                <button type="button" onClick={() => setShowRoleModal(false)}>
                  Cancel
                </button>
                <button type="submit">
                  <Save size={15} /> Save Role
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {notice && (
          <motion.div
            className="security-toast"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
          >
            <CheckCircle2 size={17} /> {notice}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ClockIcon(props) {
  return <EyeOff {...props} />;
}
