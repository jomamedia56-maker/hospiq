
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Users, UserPlus, Search, BriefcaseBusiness,
  ShieldCheck, Clock3, UserCheck, UserX,
  Filter, Mail, Phone, Building2, X,
  Sparkles, LockKeyhole, RefreshCw, MoreHorizontal,
  Pencil, Ban, CheckCircle2, AlertCircle,
  Send, ChevronDown, CalendarDays
} from "lucide-react";

import {
  getMyWorkspace,
  getHotelStaff,
  inviteHotelStaff,
  updateHotelStaff,
  revokeHotelStaff
} from "../lib/api";

import "./Staff.css";

const DEPARTMENTS = [
  "Front Desk",
  "Housekeeping",
  "Management",
  "Security",
  "Food & Beverage",
  "Maintenance",
  "Accounts",
  "Other"
];

const EMPTY_FORM = {
  full_name: "",
  email: "",
  phone: "",
  department: "Front Desk",
  job_title: "",
  role: "receptionist"
};

function getStaffName(person) {
  return person.staff_name || person.full_name || person.name || "Unnamed employee";
}

function getStaffEmail(person) {
  return person.staff_email || person.email || "";
}

function getStaffRole(person) {
  const role = person.staff_role || person.role || "receptionist";
  return role === "manager" ? "Hotel Manager" : "Receptionist";
}

function getStaffStatus(person) {
  return String(person.staff_status || person.status || "active").toLowerCase();
}

function getInvitationStatus(person) {
  return person.invitation_accepted === true ||
    person.invitation_accepted === "true"
    ? "Accepted"
    : "Pending";
}

function getStaffDepartment(person) {
  return person.staff_department || person.department || "Other";
}

function getStaffPhone(person) {
  return person.staff_phone || person.phone || "";
}

function getStaffJobTitle(person) {
  return person.staff_job_title || person.job_title || "";
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function getErrorMessage(error) {
  return error?.message || "Something went wrong. Please try again.";
}

export default function Staff() {
  const [workspace, setWorkspace] = useState(null);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);

  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showInvite, setShowInvite] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [showRevoke, setShowRevoke] = useState(null);
  const [revokeReason, setRevokeReason] = useState("");

  const hotel = workspace?.hotel || null;
  const hotelId = hotel?.id || workspace?.workspaces?.[0]?.hotel?.id || null;

  const membershipRole =
    workspace?.membership?.role || workspace?.role || "";

  const canManageStaff = ["owner", "manager"].includes(
    String(membershipRole).toLowerCase()
  );

  const canCreateManager =
    String(membershipRole).toLowerCase() === "owner";

  const loadStaff = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);

    setError("");

    try {
      let currentWorkspace = workspace;

      if (!currentWorkspace) {
        const workspaceResult = await getMyWorkspace();

        if (!workspaceResult?.success) {
          throw new Error(
            workspaceResult?.error || "Unable to load your hotel workspace."
          );
        }

        currentWorkspace = workspaceResult;
        setWorkspace(workspaceResult);
      }

      const currentHotelId =
        currentWorkspace?.hotel?.id ||
        currentWorkspace?.workspaces?.[0]?.hotel?.id;

      if (!currentHotelId) {
        throw new Error("No active hotel workspace was found.");
      }

      const result = await getHotelStaff(currentHotelId);

      const records = Array.isArray(result)
        ? result
        : result?.staff ||
          result?.employees ||
          result?.data?.staff ||
          result?.data?.employees ||
          result?.data ||
          [];

      setStaff(Array.isArray(records) ? records : []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [workspace]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timeout);
  }, [notice]);

  const filteredStaff = useMemo(() => {
    const query = search.trim().toLowerCase();

    return staff.filter(person => {
      const name = getStaffName(person).toLowerCase();
      const email = getStaffEmail(person).toLowerCase();
      const role = getStaffRole(person).toLowerCase();
      const phone = getStaffPhone(person).toLowerCase();

      const matchesSearch =
        !query ||
        name.includes(query) ||
        email.includes(query) ||
        role.includes(query) ||
        phone.includes(query);

      const matchesDepartment =
        department === "all" ||
        getStaffDepartment(person) === department;

      const currentStatus = getStaffStatus(person);

      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" && currentStatus === "active") ||
        (statusFilter === "suspended" && currentStatus === "suspended") ||
        (statusFilter === "pending" &&
          getInvitationStatus(person) === "Pending");

      return matchesSearch && matchesDepartment && matchesStatus;
    });
  }, [staff, search, department, statusFilter]);

  const activeCount = staff.filter(
    person => getStaffStatus(person) === "active"
  ).length;

  const pendingCount = staff.filter(
    person => getInvitationStatus(person) === "Pending"
  ).length;

  const departmentCount = new Set(
    staff.map(getStaffDepartment).filter(value => value && value !== "Other")
  ).size;

  const stats = [
    {
      label: "Total Staff",
      value: staff.length,
      note: "Registered employees",
      icon: Users,
      color: "blue"
    },
    {
      label: "Active Staff",
      value: activeCount,
      note: "Active memberships",
      icon: UserCheck,
      color: "green"
    },
    {
      label: "Departments",
      value: departmentCount,
      note: "Departments represented",
      icon: Building2,
      color: "purple"
    },
    {
      label: "Pending Invites",
      value: pendingCount,
      note: "Awaiting acceptance",
      icon: Clock3,
      color: "orange"
    }
  ];

  function openInviteModal() {
    setForm({ ...EMPTY_FORM, role: "receptionist" });
    setEditingStaff(null);
    setShowInvite(true);
  }

  function openEditModal(person) {
    setEditingStaff(person);
    setForm({
      full_name: getStaffName(person),
      email: getStaffEmail(person),
      phone: getStaffPhone(person),
      department: getStaffDepartment(person),
      job_title: getStaffJobTitle(person),
      role: person.staff_role || person.role || "receptionist"
    });
    setShowInvite(true);
  }

  function closeModal(force = false) {
    if (saving && !force) return;
    setShowInvite(false);
    setEditingStaff(null);
    setForm(EMPTY_FORM);
  }

  function updateForm(field, value) {
    setForm(previous => ({ ...previous, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!hotelId) {
      setNotice({
        type: "error",
        message: "Your hotel workspace could not be identified."
      });
      return;
    }

    if (!editingStaff && (!form.full_name.trim() || !form.email.trim())) {
      setNotice({
        type: "error",
        message: "Employee name and email are required."
      });
      return;
    }

    if (form.role === "manager" && !canCreateManager) {
      setNotice({
        type: "error",
        message: "Only the hotel owner can assign manager access."
      });
      return;
    }

    setSaving(true);

    try {
      if (editingStaff) {
        const membershipId =
          editingStaff.membership_id || editingStaff.id;

        if (!membershipId) {
          throw new Error("Staff membership ID could not be identified.");
        }

        await updateHotelStaff(membershipId, {
          role: form.role,
          status: editingStaff.staff_status || editingStaff.status || "active"
        }, hotelId);

        setNotice({
          type: "success",
          message: "Staff access role updated successfully."
        });
      } else {
        await inviteHotelStaff({
          hotel_id: hotelId,
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim(),
          department: form.department,
          job_title: form.job_title.trim(),
          role: form.role
        });

        setNotice({
          type: "success",
          message: "Employee invitation sent successfully."
        });
      }

      closeModal(true);
      await loadStaff(true);
    } catch (err) {
      setNotice({
        type: "error",
        message: getErrorMessage(err)
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(person, nextStatus) {
    const membershipId = person.membership_id || person.id;

    if (!hotelId) {
      setNotice({
        type: "error",
        message: "Your hotel workspace could not be identified."
      });
      return;
    }

    if (!membershipId) {
      setNotice({
        type: "error",
        message: "Staff membership ID could not be identified."
      });
      return;
    }

    setSaving(true);

    try {
      await updateHotelStaff(membershipId, {
        role: person.staff_role || person.role || "receptionist",
        status: nextStatus
      }, hotelId);

      setNotice({
        type: "success",
        message: nextStatus === "active"
          ? "Staff account reactivated."
          : "Staff account suspended."
      });

      setSelectedStaff(null);
      await loadStaff(true);
    } catch (err) {
      setNotice({
        type: "error",
        message: getErrorMessage(err)
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleRevoke() {
    if (!showRevoke) return;

    const membershipId =
      showRevoke.membership_id || showRevoke.id;

    if (!hotelId) {
      setNotice({
        type: "error",
        message: "Your hotel workspace could not be identified."
      });
      return;
    }

    if (!membershipId) {
      setNotice({
        type: "error",
        message: "Staff membership ID could not be identified."
      });
      return;
    }

    if (!revokeReason.trim() || revokeReason.trim().length < 5) {
      setNotice({
        type: "error",
        message: "Enter a reason of at least 5 characters."
      });
      return;
    }

    setSaving(true);

    try {
      await revokeHotelStaff(membershipId, revokeReason, hotelId);

      setNotice({
        type: "success",
        message: "Staff access has been revoked."
      });

      setShowRevoke(null);
      setRevokeReason("");
      setSelectedStaff(null);
      await loadStaff(true);
    } catch (err) {
      setNotice({
        type: "error",
        message: getErrorMessage(err)
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="staff-page">
      <AnimatePresence>
        {notice && (
          <motion.div
            className={`staff-toast ${notice.type}`}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
          >
            {notice.type === "success"
              ? <CheckCircle2 size={18} />
              : <AlertCircle size={18} />}
            <span>{notice.message}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.header
        className="staff-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="staff-eyebrow">
            HOTEL OPERATIONS / HUMAN RESOURCES
          </span>
          <h1>Staff Management</h1>
          <p>Organise your hotel team, responsibilities and workforce.</p>
        </div>

        <div className="staff-header-actions">
          <button
            className="staff-refresh-button"
            onClick={() => loadStaff(true)}
            disabled={refreshing || loading}
            title="Refresh staff"
          >
            <RefreshCw
              size={17}
              className={refreshing ? "staff-spinning" : ""}
            />
          </button>

          {canManageStaff && (
            <button className="staff-add-button" onClick={openInviteModal}>
              <UserPlus size={17} />
              Add Employee
            </button>
          )}
        </div>
      </motion.header>

      <section className="staff-banner">
        <div className="staff-banner-content">
          <span>YOUR TEAM. YOUR OPERATIONS.</span>
          <h2>
            Great hospitality starts with <strong>great people.</strong>
          </h2>
          <p>Keep your workforce organised and every department connected.</p>
          <div className="staff-banner-tag">
            <Sparkles size={15} />
            PEOPLE POWERING HOSPITALITY
          </div>
        </div>

        <div className="staff-banner-art">
          <div className="staff-art-circle">
            <Users size={57} strokeWidth={1.2} />
          </div>
          <div className="staff-art-orbit orbit-one" />
          <div className="staff-art-orbit orbit-two" />
        </div>
      </section>

      <section className="staff-stats">
        {stats.map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.article
              key={item.label}
              className="staff-stat-card"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
              whileHover={{ y: -4 }}
            >
              <div className={`staff-stat-icon ${item.color}`}>
                <Icon size={21} />
              </div>
              <span>{item.label}</span>
              <strong>{loading ? "—" : item.value}</strong>
              <small>{item.note}</small>
            </motion.article>
          );
        })}
      </section>

      <section className="staff-directory">
        <div className="staff-section-heading">
          <div>
            <span className="staff-section-label">WORKFORCE DIRECTORY</span>
            <h2>Hotel Team</h2>
            <p>View and organise your registered hotel employees.</p>
          </div>

          <span className="staff-count">
            {loading ? "Loading..." : `${filteredStaff.length} members`}
          </span>
        </div>

        <div className="staff-toolbar">
          <div className="staff-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search by name, email, phone or role..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="staff-filter">
            <Filter size={16} />
            <select
              value={department}
              onChange={event => setDepartment(event.target.value)}
            >
              <option value="all">All Departments</option>
              {DEPARTMENTS.map(item => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>

          <div className="staff-filter">
            <UserCheck size={16} />
            <select
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="pending">Pending invitation</option>
            </select>
            <ChevronDown size={15} />
          </div>
        </div>

        {error && (
          <div className="staff-error">
            <AlertCircle size={18} />
            <div>
              <strong>Unable to load staff records</strong>
              <p>{error}</p>
              <button onClick={() => loadStaff()}>Try again</button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="staff-loading">
            <RefreshCw size={24} className="staff-spinning" />
            <span>Loading your hotel team...</span>
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="staff-empty">
            <div className="staff-empty-icon">
              <Users size={34} />
            </div>
            <h3>
              {search || department !== "all" || statusFilter !== "all"
                ? "No matching staff members"
                : "Your team directory is waiting"}
            </h3>
            <p>
              {search || department !== "all" || statusFilter !== "all"
                ? "Try changing your search or filters."
                : "Invite your first employee to start building your hotel team."}
            </p>

            {!search && department === "all" &&
              statusFilter === "all" && canManageStaff && (
                <button
                  className="staff-empty-button"
                  onClick={openInviteModal}
                >
                  <UserPlus size={16} />
                  Add your first employee
                </button>
              )}
          </div>
        ) : (
          <div className="staff-table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>EMPLOYEE</th>
                  <th>ACCESS ROLE</th>
                  <th>DEPARTMENT</th>
                  <th>CONTACT</th>
                  <th>INVITATION</th>
                  <th>STATUS</th>
                  {canManageStaff && <th>ACTIONS</th>}
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((person, index) => {
                  const status = getStaffStatus(person);
                  const invitation = getInvitationStatus(person);

                  return (
                    <motion.tr
                      key={person.membership_id || person.id || index}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: index * 0.025 }}
                    >
                      <td>
                        <div className="staff-person">
                          <div className="staff-avatar">
                            {getStaffName(person).charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <strong>{getStaffName(person)}</strong>
                            <small>
                              {getStaffJobTitle(person) || "Hotel employee"}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="staff-role-pill">
                          <ShieldCheck size={13} />
                          {getStaffRole(person)}
                        </span>
                      </td>
                      <td>{getStaffDepartment(person)}</td>
                      <td>
                        <div className="staff-contact-cell">
                          <span>
                            <Mail size={13} /> {getStaffEmail(person) || "—"}
                          </span>
                          {getStaffPhone(person) && (
                            <span>
                              <Phone size={13} /> {getStaffPhone(person)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`staff-invite-status ${invitation.toLowerCase()}`}>
                          {invitation === "Accepted"
                            ? <CheckCircle2 size={13} />
                            : <Clock3 size={13} />}
                          {invitation}
                        </span>
                      </td>
                      <td>
                        <span className={`staff-status ${status}`}>
                          <i />
                          {status}
                        </span>
                      </td>
                      {canManageStaff && (
                        <td>
                          <button
                            className="staff-row-action"
                            onClick={() => setSelectedStaff(person)}
                            aria-label={`Manage ${getStaffName(person)}`}
                          >
                            <MoreHorizontal size={19} />
                          </button>
                        </td>
                      )}
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="staff-departments">
        <div className="staff-section-heading">
          <div>
            <span className="staff-section-label">TEAM STRUCTURE</span>
            <h2>Hotel Departments</h2>
            <p>See how your workforce is distributed.</p>
          </div>
        </div>

        <div className="staff-department-grid">
          {[
            { name: "Front Desk", description: "Guest reception and enquiries", icon: BriefcaseBusiness },
            { name: "Housekeeping", description: "Room cleaning and preparation", icon: ShieldCheck },
            { name: "Management", description: "Hotel administration and supervision", icon: Building2 },
            { name: "Security", description: "Safety and property protection", icon: LockKeyhole },
            { name: "Food & Beverage", description: "Restaurant and hospitality service", icon: Users },
            { name: "Maintenance", description: "Facilities and technical support", icon: BriefcaseBusiness },
            { name: "Accounts", description: "Financial records and reporting", icon: UserCheck },
            { name: "Other", description: "Additional hotel responsibilities", icon: Users }
          ].map((item, index) => {
            const Icon = item.icon;
            const count = staff.filter(
              person => getStaffDepartment(person) === item.name
            ).length;

            return (
              <motion.article
                className="staff-department-card"
                key={item.name}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                whileHover={{ y: -3 }}
              >
                <div className="staff-department-icon">
                  <Icon size={20} />
                </div>
                <div>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  <small>
                    {count} {count === 1 ? "employee" : "employees"}
                  </small>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section className="staff-security-note">
        <div className="staff-security-icon">
          <LockKeyhole size={22} />
        </div>
        <div>
          <h3>Staff access and permissions</h3>
          <p>
            Employee access is controlled by assigned roles. Hotel owners
            can appoint managers and receptionists. Managers can manage
            receptionist access only.
          </p>
        </div>
      </section>

      <footer className="staff-footer">
        <span>HOSPIQ HUMAN RESOURCE MANAGEMENT</span>
        <span>Powered by JOMA’S MEDIA</span>
      </footer>

      {/* ADD / EDIT EMPLOYEE */}
      <AnimatePresence>
        {showInvite && (
          <motion.div
            className="staff-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget) closeModal();
            }}
          >
            <motion.div
              className="staff-modal staff-form-modal"
              initial={{ opacity: 0, y: 20, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: .97 }}
            >
              <button
                className="staff-modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
              >
                <X size={19} />
              </button>

              <div className="staff-modal-icon">
                {editingStaff ? <Pencil size={23} /> : <UserPlus size={25} />}
              </div>

              <span className="staff-section-label">
                {editingStaff ? "EMPLOYEE SETTINGS" : "TEAM ONBOARDING"}
              </span>

              <h2>
                {editingStaff ? "Update staff access" : "Invite a new employee"}
              </h2>
              <p>
                {editingStaff
                  ? "Update this employee's hotel access role."
                  : "Enter employee details. HOSPIQ will send an invitation email so they can set their own password."}
              </p>

              <form onSubmit={handleSubmit}>
                {!editingStaff && (
                  <>
                    <label className="staff-field">
                      <span>Full name *</span>
                      <input
                        value={form.full_name}
                        onChange={event => updateForm("full_name", event.target.value)}
                        placeholder="Enter employee's full name"
                        required
                        maxLength={120}
                      />
                    </label>

                    <label className="staff-field">
                      <span>Email address *</span>
                      <input
                        type="email"
                        value={form.email}
                        onChange={event => updateForm("email", event.target.value)}
                        placeholder="employee@example.com"
                        required
                        maxLength={254}
                      />
                    </label>

                    <label className="staff-field">
                      <span>Phone number</span>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={event => updateForm("phone", event.target.value)}
                        placeholder="Employee phone number"
                        maxLength={30}
                      />
                    </label>

                    <div className="staff-form-row">
                      <label className="staff-field">
                        <span>Department</span>
                        <select
                          value={form.department}
                          onChange={event => updateForm("department", event.target.value)}
                        >
                          {DEPARTMENTS.map(item => (
                            <option key={item} value={item}>{item}</option>
                          ))}
                        </select>
                      </label>

                      <label className="staff-field">
                        <span>Job title</span>
                        <input
                          value={form.job_title}
                          onChange={event => updateForm("job_title", event.target.value)}
                          placeholder="e.g. Front Desk Officer"
                          required
                          minLength={2}
                          maxLength={100}
                        />
                      </label>
                    </div>
                  </>
                )}

                <label className="staff-field">
                  <span>System access role *</span>
                  <select
                    value={form.role}
                    onChange={event => updateForm("role", event.target.value)}
                  >
                    <option value="receptionist">Receptionist</option>
                    {canCreateManager && (
                      <option value="manager">Hotel Manager</option>
                    )}
                  </select>
                  <small>
                    Access permissions are determined by this role, not the job title.
                  </small>
                </label>

                <div className="staff-invite-notice">
                  <Mail size={18} />
                  <p>
                    {editingStaff
                      ? "Changing the access role updates the employee's permissions."
                      : "The employee receives an email invitation and creates their own secure password. You will never need to share a password."}
                  </p>
                </div>

                <div className="staff-modal-buttons">
                  <button
                    type="button"
                    className="staff-cancel-button"
                    onClick={closeModal}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="staff-modal-action"
                    disabled={saving}
                  >
                    {saving
                      ? "Please wait..."
                      : editingStaff
                        ? "Save changes"
                        : <><Send size={16} /> Send invitation</>}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* STAFF ACTIONS */}
      <AnimatePresence>
        {selectedStaff && (
          <motion.div
            className="staff-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget) setSelectedStaff(null);
            }}
          >
            <motion.div
              className="staff-modal staff-action-modal"
              initial={{ opacity: 0, y: 20, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: .97 }}
            >
              <button
                className="staff-modal-close"
                onClick={() => setSelectedStaff(null)}
                aria-label="Close"
              >
                <X size={19} />
              </button>

              <div className="staff-profile-heading">
                <div className="staff-avatar large">
                  {getStaffName(selectedStaff).charAt(0).toUpperCase()}
                </div>
                <div>
                  <h2>{getStaffName(selectedStaff)}</h2>
                  <p>{getStaffEmail(selectedStaff)}</p>
                  <span className={`staff-status ${getStaffStatus(selectedStaff)}`}>
                    <i />
                    {getStaffStatus(selectedStaff)}
                  </span>
                </div>
              </div>

              <div className="staff-profile-details">
                <div><BriefcaseBusiness size={16} /><span>{getStaffRole(selectedStaff)}</span></div>
                <div><Building2 size={16} /><span>{getStaffDepartment(selectedStaff)}</span></div>
                <div><Phone size={16} /><span>{getStaffPhone(selectedStaff) || "No phone number"}</span></div>
                <div><CalendarDays size={16} /><span>Joined {formatDate(selectedStaff.joined_at)}</span></div>
                <div><Mail size={16} /><span>Invitation: {getInvitationStatus(selectedStaff)}</span></div>
              </div>

              {canManageStaff && (
                <div className="staff-action-list">
                  <button
                    onClick={() => {
                      const person = selectedStaff;
                      setSelectedStaff(null);
                      openEditModal(person);
                    }}
                  >
                    <Pencil size={17} />
                    <span>Edit access role</span>
                  </button>

                  {getStaffStatus(selectedStaff) === "active" ? (
                    <button
                      onClick={() => handleStatusChange(selectedStaff, "suspended")}
                      disabled={saving}
                    >
                      <Ban size={17} />
                      <span>Suspend employee access</span>
                    </button>
                  ) : getStaffStatus(selectedStaff) === "suspended" ? (
                    <button
                      onClick={() => handleStatusChange(selectedStaff, "active")}
                      disabled={saving}
                    >
                      <CheckCircle2 size={17} />
                      <span>Reactivate employee access</span>
                    </button>
                  ) : null}

                  {getStaffStatus(selectedStaff) !== "revoked" && (
                    <button
                      className="danger"
                      onClick={() => {
                        setShowRevoke(selectedStaff);
                        setSelectedStaff(null);
                      }}
                    >
                      <UserX size={17} />
                      <span>Revoke staff access</span>
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* REVOKE CONFIRMATION */}
      <AnimatePresence>
        {showRevoke && (
          <motion.div
            className="staff-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="staff-modal staff-revoke-modal"
              initial={{ opacity: 0, y: 20, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: .97 }}
            >
              <button
                className="staff-modal-close"
                onClick={() => {
                  if (!saving) {
                    setShowRevoke(null);
                    setRevokeReason("");
                  }
                }}
                aria-label="Close"
              >
                <X size={19} />
              </button>

              <div className="staff-danger-icon">
                <UserX size={25} />
              </div>

              <span className="staff-section-label">ACCESS CONTROL</span>
              <h2>Revoke employee access?</h2>
              <p>
                This will revoke {getStaffName(showRevoke)}'s access to this
                hotel workspace. This action should only be used when access
                must be permanently removed.
              </p>

              <label className="staff-field">
                <span>Reason for revocation *</span>
                <textarea
                  value={revokeReason}
                  onChange={event => setRevokeReason(event.target.value)}
                  placeholder="Enter the reason for removing access..."
                  rows={3}
                  maxLength={500}
                />
              </label>

              <div className="staff-modal-buttons">
                <button
                  className="staff-cancel-button"
                  onClick={() => {
                    setShowRevoke(null);
                    setRevokeReason("");
                  }}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  className="staff-revoke-button"
                  onClick={handleRevoke}
                  disabled={saving}
                >
                  {saving ? "Please wait..." : "Revoke access"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
