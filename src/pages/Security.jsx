import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ShieldCheck, Lock, Users, KeyRound, Plus, Search, Settings,
  CheckCircle2, AlertTriangle, X, Save, UserCog, ShieldAlert, RefreshCw
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Security.css";

const permissionOptions = [
  "Dashboard", "Bookings", "Rooms", "Guests", "Payments", "Staff",
  "Reports", "Inventory", "Housekeeping", "Restaurant", "Maintenance", "Settings"
];

const systemRoles = [
  { name: "Owner", description: "Full hotel workspace management.", permissions: ["All modules"], locked: true },
  { name: "Manager", description: "Manages hotel operations and administration.", permissions: ["Dashboard", "Bookings", "Rooms", "Guests", "Payments", "Staff", "Reports", "Inventory", "Housekeeping", "Restaurant", "Maintenance", "Settings"], locked: true },
  { name: "Receptionist", description: "Handles front desk, bookings and guest services.", permissions: ["Dashboard", "Bookings", "Rooms", "Guests"], locked: true },
  { name: "Housekeeping", description: "Handles room cleaning and housekeeping.", permissions: ["Dashboard", "Rooms", "Housekeeping"], locked: true }
];

export default function Security() {
  const { workspaceResponse } = useWorkspace();
  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || "";
  const role = String(workspace?.membership?.role || workspace?.role ||
    workspaceResponse?.membership?.role || "").toLowerCase();
  const canManage = ["owner", "manager", "hotel_owner"].includes(role);

  const [roles, setRoles] = useState(systemRoles);
  const [settings, setSettings] = useState({ loginAlerts: true, sessionReminder: true });
  const [selectedRole, setSelectedRole] = useState(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [permissions, setPermissions] = useState([]);
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const notify = message => { setNotice(message); window.setTimeout(() => setNotice(""), 3500); };

  const load = useCallback(async () => {
    if (!hotelId) { setLoading(false); setError("Hotel workspace could not be identified."); return; }
    setLoading(true); setError("");
    try {
      const settingsResult = await apiRequest(`/api/settings?hotel_id=${encodeURIComponent(hotelId)}`);
      const savedSecurity = settingsResult?.settings?.security_preferences || {};
      setSettings({ loginAlerts: savedSecurity.loginAlerts ?? true, sessionReminder: savedSecurity.sessionReminder ?? true });

      if (canManage) {
        const roleResult = await apiRequest(`/api/custom-roles?hotel_id=${encodeURIComponent(hotelId)}`);
        const custom = (roleResult?.roles || []).map(item => ({
          id: item.id, name: item.role_name, description: item.description || "",
          permissions: Array.isArray(item.permissions) ? item.permissions : [], locked: false, custom: true
        }));
        setRoles([...systemRoles, ...custom]);
      } else {
        setRoles(systemRoles);
      }
    } catch (err) {
      setError(err.message || "Unable to load security settings.");
    } finally { setLoading(false); }
  }, [hotelId, canManage]);

  useEffect(() => { load(); }, [load]);

  const filteredRoles = useMemo(() => roles.filter(item =>
    item.name.toLowerCase().includes(search.toLowerCase())), [roles, search]);

  const openNewRole = () => {
    if (!canManage) return;
    setSelectedRole(null); setRoleName(""); setRoleDescription(""); setPermissions([]);
    setShowRoleModal(true);
  };

  const togglePermission = permission => setPermissions(current =>
    current.includes(permission) ? current.filter(item => item !== permission) : [...current, permission]);

  const saveRole = async event => {
    event.preventDefault();
    if (!canManage || !hotelId) return;
    if (roleName.trim().length < 2) { setError("Enter a role name with at least two characters."); return; }
    if (roles.some(item => item.name.toLowerCase() === roleName.trim().toLowerCase())) {
      setError("A role with this name already exists."); return;
    }
    setSaving(true); setError("");
    try {
      const result = await apiRequest("/api/custom-roles", {
        method: "POST",
        body: { hotel_id: hotelId, role_name: roleName.trim(), description: roleDescription.trim(), permissions }
      });
      const item = result?.role;
      if (item) setRoles(current => [...current, {
        id: item.id, name: item.role_name, description: item.description || "",
        permissions: item.permissions || [], locked: false, custom: true
      }]);
      setShowRoleModal(false);
      notify("Custom role saved to the hotel workspace.");
    } catch (err) { setError(err.message || "Could not save custom role."); }
    finally { setSaving(false); }
  };

  const savePreferences = async () => {
    if (!canManage || !hotelId) return;
    setSaving(true); setError("");
    try {
      await apiRequest("/api/settings", {
        method: "PATCH",
        body: { hotel_id: hotelId, security_preferences: settings }
      });
      notify("Security preferences saved.");
    } catch (err) { setError(err.message || "Could not save security preferences."); }
    finally { setSaving(false); }
  };

  return (
    <div className="security-page">
      <div className="security-marquee"><span>HOSPIQ SECURITY CENTRE • PROTECT YOUR HOTEL WORKSPACE • MANAGE STAFF ACCESS • SAFEGUARD HOTEL OPERATIONS •</span></div>
      <motion.div className="security-header" initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }}>
        <div><span className="security-eyebrow"><ShieldCheck size={15} /> WORKSPACE PROTECTION</span>
          <h1>Security & Access Control</h1><p>Review built-in access levels, create custom roles and save security preferences.</p></div>
        <div className="security-header-status"><ShieldCheck size={19} /><div><strong>Security Centre</strong><span>{canManage ? "Manager controls" : "Read-only access"}</span></div></div>
      </motion.div>

      <div className="security-stats">
        <div className="security-stat-card"><div className="security-stat-icon blue"><Users /></div><div><span>Configured Roles</span><h2>{roles.length}</h2></div></div>
        <div className="security-stat-card"><div className="security-stat-icon green"><ShieldCheck /></div><div><span>Active Preferences</span><h2>{Object.values(settings).filter(Boolean).length}</h2></div></div>
        <div className="security-stat-card"><div className="security-stat-icon orange"><Lock /></div><div><span>Built-in Roles</span><h2>{systemRoles.length}</h2></div></div>
      </div>

      {error && <div className="security-warning"><AlertTriangle size={21} /><div><strong>Request could not be completed.</strong><p>{error}</p></div></div>}
      {!canManage && <div className="security-warning"><Lock size={20} /><div><strong>Read-only security access.</strong><p>Only hotel owners and managers can manage custom roles or security preferences. Actual access restrictions are enforced by the HOSPIQ backend.</p></div></div>}

      <section className="security-section">
        <div className="security-section-heading"><div><h3><UserCog size={18} /> Roles & Permissions</h3>
          <p>Built-in role descriptions and custom roles saved for this hotel.</p></div>
          {canManage && <button className="security-primary-btn" onClick={openNewRole}><Plus size={16} /> Create Role</button>}
        </div>
        <div className="security-search"><Search size={17} /><input placeholder="Search roles..." value={search} onChange={e => setSearch(e.target.value)} /></div>
        {loading ? <div className="security-empty"><RefreshCw size={25} /><p>Loading saved security configuration...</p></div> :
          <div className="security-role-list">{filteredRoles.map((item, index) => <motion.div key={item.id || item.name}
            className="security-role-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .03 }}>
            <div className="security-role-top"><div className="security-role-icon"><KeyRound size={20} /></div>
              <div className="security-role-info"><h4>{item.name}</h4><p>{item.description}</p></div>
              {item.locked && <span className="security-protected">SYSTEM ROLE</span>}
              {item.custom && <span className="security-protected">CUSTOM</span>}</div>
            <div className="security-permission-tags">{item.permissions.map(permission => <span key={permission}>{permission}</span>)}</div>
            <div className="security-role-actions"><span>{item.permissions.length} permissions</span>
              <div>{item.locked && <small>Built-in access level</small>}{item.custom && <small>Saved role · editing/removal not available yet</small>}</div></div>
          </motion.div>)}</div>}
      </section>

      <section className="security-section security-preferences">
        <div className="security-section-heading"><div><h3><Lock size={18} /> Security Preferences</h3>
          <p>Save account alert preferences for this hotel workspace.</p></div></div>
        {[
          { key: "loginAlerts", title: "Login Alerts", description: "Preference for alerts about account login activity." },
          { key: "sessionReminder", title: "Session Reminder", description: "Preference for reminders about active account sessions." }
        ].map(item => <div className="security-preference-row" key={item.key}>
          <div className="security-preference-icon"><ShieldCheck size={19} /></div>
          <div className="security-preference-copy"><strong>{item.title}</strong><p>{item.description}</p></div>
          <button type="button" role="switch" aria-checked={settings[item.key]}
            className={`security-switch ${settings[item.key] ? "on" : ""}`}
            disabled={!canManage} onClick={() => setSettings(current => ({ ...current, [item.key]: !current[item.key] }))}><span /></button>
        </div>)}
        {canManage && <button className="security-save-btn" onClick={savePreferences} disabled={saving}>
          {saving ? <RefreshCw size={16} /> : <Save size={16} />} Save Preferences
        </button>}
      </section>

      <section className="security-audit-panel"><div className="security-audit-icon"><ShieldAlert size={22} /></div>
        <div><h3>Security Monitoring & Audit History</h3><p>The current backend does not expose login history or a dedicated user-action audit-log endpoint. This panel does not display fabricated audit records.</p><span>AUDIT API NOT AVAILABLE</span></div>
      </section>
      <div className="security-footer-note"><Lock size={14} />Backend authorization remains the security boundary. Custom roles created here are stored as role definitions; they do not automatically change an existing staff member's assigned role or permissions.</div>

      <AnimatePresence>{showRoleModal && <motion.div className="security-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onMouseDown={e => { if (e.target === e.currentTarget) setShowRoleModal(false); }}>
        <motion.form className="security-modal" onSubmit={saveRole} initial={{ opacity: 0, y: 20, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20 }}>
          <div className="security-modal-heading"><div><span>STAFF ACCESS CONFIGURATION</span><h2>Create New Role</h2></div>
            <button type="button" onClick={() => setShowRoleModal(false)}><X size={20} /></button></div>
          <label className="security-field">Role Name *<input required minLength={2} maxLength={80} value={roleName} onChange={e => setRoleName(e.target.value)} placeholder="e.g. Accountant" /></label>
          <label className="security-field">Description<textarea rows="2" maxLength={500} value={roleDescription} onChange={e => setRoleDescription(e.target.value)} placeholder="Describe this role's responsibilities..." /></label>
          <div className="security-permission-heading"><strong>Module Permissions</strong><span>{permissions.length} selected</span></div>
          <div className="security-permission-grid">{permissionOptions.map(permission => <label key={permission} className="security-permission-option">
            <input type="checkbox" checked={permissions.includes(permission)} onChange={() => togglePermission(permission)} /><span>{permission}</span>
          </label>)}</div>
          <div className="security-modal-actions"><button type="button" onClick={() => setShowRoleModal(false)}>Cancel</button>
            <button type="submit" disabled={saving}>{saving ? "Saving..." : <><Save size={15} /> Save Role</>}</button></div>
        </motion.form>
      </motion.div>}</AnimatePresence>

      <AnimatePresence>{notice && <motion.div className="security-toast" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 18 }}>
        <CheckCircle2 size={17} /> {notice}</motion.div>}</AnimatePresence>
    </div>
  );
}
