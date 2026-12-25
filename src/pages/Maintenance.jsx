
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Wrench, Plus, Search, AlertTriangle, Clock, CheckCircle2,
  ClipboardList, CalendarDays, UserRound, X, Filter, Settings,
  Building2, Hammer, Trash2, RefreshCw
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Maintenance.css";

const categories = [
  "Plumbing", "Electrical", "Air Conditioning", "Furniture",
  "Appliances", "Cleaning", "Structural", "Other"
];

const priorities = ["Low", "Medium", "High", "Urgent"];

const emptyForm = {
  title: "",
  room: "",
  category: "Plumbing",
  priority: "Medium",
  description: "",
  assignedTo: "",
  dueDate: ""
};

const formatDate = value => {
  if (!value) return "Not scheduled";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
};

export default function Maintenance() {
  const { workspaceResponse } = useWorkspace();

  const workspace = workspaceResponse?.workspaces?.length === 1
    ? workspaceResponse.workspaces[0]
    : null;

  const hotelId = (workspace?.hotel || workspaceResponse?.hotel)?.id;

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [modal, setModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(emptyForm);

  const showNotice = message => {
    setNotice(message);
    window.clearTimeout(window.__maintenanceNotice);
    window.__maintenanceNotice = window.setTimeout(
      () => setNotice(""), 3500
    );
  };

  const loadTasks = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const result = await apiRequest(
        `/api/maintenance?hotel_id=${encodeURIComponent(hotelId)}`
      );

      setTasks((result.tasks || []).map(task => ({
        ...task,
        room: task.location || "",
        assignedTo: task.technician || "",
        dueDate: task.due_date || "",
        status: task.status || "Pending"
      })));
    } catch (error) {
      showNotice(error.message || "Unable to load maintenance records.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const summary = useMemo(() => ({
    total: tasks.length,
    pending: tasks.filter(t => t.status === "Pending").length,
    progress: tasks.filter(t => t.status === "In Progress").length,
    completed: tasks.filter(t => t.status === "Completed").length,
    urgent: tasks.filter(
      t => t.priority === "Urgent" && t.status !== "Completed"
    ).length
  }), [tasks]);

  const filteredTasks = useMemo(() => {
    const term = search.toLowerCase();

    return tasks.filter(task => {
      const matchesSearch =
        task.title?.toLowerCase().includes(term) ||
        task.room?.toLowerCase().includes(term) ||
        task.assignedTo?.toLowerCase().includes(term);

      return matchesSearch &&
        (statusFilter === "All" || task.status === statusFilter) &&
        (priorityFilter === "All" || task.priority === priorityFilter);
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  const createTask = async event => {
    event.preventDefault();
    if (!hotelId || saving) return;

    setSaving(true);

    try {
      await apiRequest("/api/maintenance", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          title: form.title.trim(),
          location: form.room.trim() || null,
          category: form.category,
          priority: form.priority,
          description: form.description.trim() || null,
          technician: form.assignedTo.trim() || null,
          due_date: form.dueDate || null
        }
      });

      setForm(emptyForm);
      setModal(false);
      await loadTasks();
      showNotice("Maintenance request saved successfully.");
    } catch (error) {
      showNotice(error.message || "Unable to create request.");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (task, status) => {
    if (saving || task.status === status) return;

    setSaving(true);

    try {
      await apiRequest(
        `/api/maintenance/${encodeURIComponent(task.id)}`,
        {
          method: "PATCH",
          body: { hotel_id: hotelId, status }
        }
      );

      await loadTasks();
      showNotice(`Request marked ${status.toLowerCase()}.`);
    } catch (error) {
      showNotice(error.message || "Unable to update request.");
    } finally {
      setSaving(false);
    }
  };

  const deleteTask = async task => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    if (saving) return;

    setSaving(true);

    try {
      await apiRequest(
        `/api/maintenance/${encodeURIComponent(task.id)}?hotel_id=${encodeURIComponent(hotelId)}`,
        { method: "DELETE" }
      );

      await loadTasks();
      showNotice("Maintenance request deleted.");
    } catch (error) {
      showNotice(error.message || "Unable to delete request.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="maintenance-page">
      <div className="maintenance-marquee">
        <span>
          HOSPIQ MAINTENANCE CONTROL • KEEP EVERY ROOM IN PERFECT CONDITION •
          TRACK REPAIRS • MANAGE SERVICE REQUESTS •
        </span>
      </div>

      <motion.div
        className="maintenance-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <div className="maintenance-eyebrow">
            <Wrench size={15} /> HOTEL FACILITY MANAGEMENT
          </div>
          <h1>Maintenance & Repairs</h1>
          <p>Manage repair requests, maintenance jobs and facility issues.</p>
        </div>

        <div className="maintenance-header-actions">
          <button
            className="maintenance-refresh"
            onClick={loadTasks}
            disabled={loading}
          >
            <RefreshCw size={16} /> Refresh
          </button>
          <button
            className="maintenance-primary-btn"
            onClick={() => setModal(true)}
          >
            <Plus size={18} /> Create Maintenance Request
          </button>
        </div>
      </motion.div>

      {!hotelId && (
        <div className="maintenance-alert">
          <AlertTriangle size={20} />
          Select a hotel workspace to view maintenance records.
        </div>
      )}

      <div className="maintenance-stats">
        {[
          ["Total Requests", summary.total, ClipboardList, "blue"],
          ["Pending", summary.pending, Clock, "orange"],
          ["In Progress", summary.progress, Settings, "purple"],
          ["Completed", summary.completed, CheckCircle2, "green"]
        ].map(([label, value, Icon, color]) => (
          <div className="maintenance-stat" key={label}>
            <div className={`maintenance-stat-icon ${color}`}>
              <Icon size={21} />
            </div>
            <div>
              <span>{label}</span>
              <h2>{value}</h2>
              <small>Saved hotel records</small>
            </div>
          </div>
        ))}
      </div>

      <div className="maintenance-alert">
        <div className="maintenance-alert-icon">
          <AlertTriangle size={21} />
        </div>
        <div>
          <strong>{summary.urgent} Urgent Maintenance Request(s)</strong>
          <p>Prioritise urgent repairs to minimise disruption.</p>
        </div>
        <button onClick={() => setPriorityFilter("Urgent")}>
          View Urgent
        </button>
      </div>

      <section className="maintenance-panel">
        <div className="maintenance-panel-heading">
          <div>
            <h3>Maintenance Requests</h3>
            <p>Manage all recorded facility issues.</p>
          </div>
          <span>{filteredTasks.length} Requests</span>
        </div>

        <div className="maintenance-toolbar">
          <div className="maintenance-search">
            <Search size={17} />
            <input
              placeholder="Search request, room or technician..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="maintenance-filter">
            <Filter size={15} />
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
            >
              <option value="All">All Statuses</option>
              <option>Pending</option>
              <option>In Progress</option>
              <option>Completed</option>
              <option>Cancelled</option>
            </select>
          </div>

          <div className="maintenance-filter">
            <select
              value={priorityFilter}
              onChange={e => setPriorityFilter(e.target.value)}
            >
              <option value="All">All Priorities</option>
              {priorities.map(priority => (
                <option key={priority}>{priority}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="maintenance-list">
          {loading ? (
            <div className="maintenance-empty">
              <RefreshCw className="maintenance-spin" size={28} />
              <h3>Loading maintenance records</h3>
              <p>Please wait while HOSPIQ retrieves your hotel records.</p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="maintenance-empty">
              <div className="maintenance-empty-icon">
                <Wrench size={30} />
              </div>
              <h3>No maintenance requests found</h3>
              <p>Create a request to start tracking repairs and facility issues.</p>
              <button onClick={() => setModal(true)}>
                <Plus size={16} /> Create First Request
              </button>
            </div>
          ) : (
            filteredTasks.map(task => (
              <motion.div
                className="maintenance-task"
                key={task.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="maintenance-task-main">
                  <div className="maintenance-task-icon">
                    {task.category === "Electrical"
                      ? <Settings size={20} />
                      : task.category === "Structural"
                        ? <Building2 size={20} />
                        : <Hammer size={20} />}
                  </div>

                  <div className="maintenance-task-details">
                    <div className="maintenance-task-title">
                      <h4>{task.title}</h4>
                      <span className={`maintenance-priority ${(task.priority || "medium").toLowerCase()}`}>
                        {task.priority}
                      </span>
                    </div>

                    <p>{task.description || "No additional description."}</p>

                    <div className="maintenance-task-meta">
                      <span><Building2 size={13} /> {task.room || "General Area"}</span>
                      <span><Wrench size={13} /> {task.category}</span>
                      <span><UserRound size={13} /> {task.assignedTo || "Unassigned"}</span>
                      <span><CalendarDays size={13} /> {formatDate(task.dueDate)}</span>
                    </div>
                  </div>
                </div>

                <div className="maintenance-task-controls">
                  <span className={`maintenance-status ${(task.status || "pending").toLowerCase().replace(" ", "-")}`}>
                    {task.status}
                  </span>

                  <select
                    value={task.status}
                    onChange={e => updateStatus(task, e.target.value)}
                    disabled={saving}
                    aria-label="Update maintenance status"
                  >
                    <option>Pending</option>
                    <option>In Progress</option>
                    <option>Completed</option>
                    <option>Cancelled</option>
                  </select>

                  <button
                    className="maintenance-delete"
                    title="Delete request"
                    onClick={() => deleteTask(task)}
                    disabled={saving}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </section>

      <AnimatePresence>
        {modal && (
          <motion.div
            className="maintenance-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={e => {
              if (e.target === e.currentTarget && !saving) setModal(false);
            }}
          >
            <motion.div
              className="maintenance-modal"
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15 }}
            >
              <div className="maintenance-modal-heading">
                <div>
                  <span>HOSPIQ FACILITY MANAGEMENT</span>
                  <h2>New Maintenance Request</h2>
                </div>
                <button onClick={() => !saving && setModal(false)}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={createTask}>
                <div className="maintenance-form-grid">
                  <label className="full">
                    Request Title *
                    <input
                      required
                      minLength={3}
                      maxLength={180}
                      placeholder="e.g. Air conditioner not cooling"
                      value={form.title}
                      onChange={e => setForm({ ...form, title: e.target.value })}
                    />
                  </label>

                  <label>
                    Room / Location
                    <input
                      maxLength={150}
                      placeholder="e.g. Room 204 or Reception"
                      value={form.room}
                      onChange={e => setForm({ ...form, room: e.target.value })}
                    />
                  </label>

                  <label>
                    Issue Category *
                    <select
                      value={form.category}
                      onChange={e => setForm({ ...form, category: e.target.value })}
                    >
                      {categories.map(category => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Priority *
                    <select
                      value={form.priority}
                      onChange={e => setForm({ ...form, priority: e.target.value })}
                    >
                      {priorities.map(priority => (
                        <option key={priority}>{priority}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Assigned Technician
                    <input
                      maxLength={120}
                      placeholder="Technician name"
                      value={form.assignedTo}
                      onChange={e => setForm({ ...form, assignedTo: e.target.value })}
                    />
                  </label>

                  <label>
                    Target Completion Date
                    <input
                      type="date"
                      min={new Date().toISOString().slice(0, 10)}
                      value={form.dueDate}
                      onChange={e => setForm({ ...form, dueDate: e.target.value })}
                    />
                  </label>

                  <label className="full">
                    Description
                    <textarea
                      rows="4"
                      maxLength={2000}
                      placeholder="Describe the problem and required repair..."
                      value={form.description}
                      onChange={e => setForm({ ...form, description: e.target.value })}
                    />
                  </label>
                </div>

                <div className="maintenance-modal-actions">
                  <button
                    type="button"
                    onClick={() => setModal(false)}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="maintenance-primary-btn"
                    disabled={saving}
                  >
                    <Plus size={17} />
                    {saving ? "Saving..." : "Save Request"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {notice && (
          <motion.div
            className="maintenance-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            <CheckCircle2 size={17} /> {notice}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="maintenance-footer-note">
        <CheckCircle2 size={14} />
        Maintenance records are saved to your hotel's database.
        Changes remain available after signing out.
      </div>
    </div>
  );
}
