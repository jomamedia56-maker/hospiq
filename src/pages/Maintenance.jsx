
import React, { useMemo, useState } from "react";
import {
  Wrench,
  Plus,
  Search,
  AlertTriangle,
  Clock,
  CheckCircle2,
  ClipboardList,
  CalendarDays,
  UserRound,
  X,
  Filter,
  Settings,
  Building2,
  Hammer,
  Trash2
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import "./Maintenance.css";

const initialForm = {
  title: "",
  room: "",
  category: "Plumbing",
  priority: "Medium",
  description: "",
  assignedTo: "",
  dueDate: ""
};

const categories = [
  "Plumbing",
  "Electrical",
  "Air Conditioning",
  "Furniture",
  "Appliances",
  "Cleaning",
  "Structural",
  "Other"
];

const priorities = ["Low", "Medium", "High", "Urgent"];

export default function Maintenance() {
  const [tasks, setTasks] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [modal, setModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(initialForm);

  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3000);
  };

  const summary = useMemo(() => ({
    total: tasks.length,
    pending: tasks.filter((t) => t.status === "Pending").length,
    progress: tasks.filter((t) => t.status === "In Progress").length,
    completed: tasks.filter((t) => t.status === "Completed").length,
    urgent: tasks.filter(
      (t) => t.priority === "Urgent" && t.status !== "Completed"
    ).length
  }), [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch =
        task.title.toLowerCase().includes(search.toLowerCase()) ||
        task.room.toLowerCase().includes(search.toLowerCase()) ||
        task.assignedTo.toLowerCase().includes(search.toLowerCase());

      const matchesStatus =
        statusFilter === "All" || task.status === statusFilter;

      const matchesPriority =
        priorityFilter === "All" || task.priority === priorityFilter;

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  const createTask = (event) => {
    event.preventDefault();

    const task = {
      ...form,
      id: crypto.randomUUID(),
      status: "Pending",
      createdAt: new Date().toISOString()
    };

    setTasks((previous) => [task, ...previous]);
    setForm(initialForm);
    setModal(false);
    showNotice("Maintenance task added to this session.");
  };

  const updateStatus = (id, status) => {
    setTasks((previous) =>
      previous.map((task) =>
        task.id === id ? { ...task, status } : task
      )
    );
    showNotice(`Task marked as ${status.toLowerCase()}.`);
  };

  const deleteTask = (id) => {
    if (!window.confirm("Delete this maintenance task?")) return;
    setTasks((previous) => previous.filter((task) => task.id !== id));
    showNotice("Task removed from this session.");
  };

  const formatDate = (date) => {
    if (!date) return "Not scheduled";
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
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

        <button
          className="maintenance-primary-btn"
          onClick={() => setModal(true)}
        >
          <Plus size={18} /> Create Maintenance Request
        </button>
      </motion.div>

      <div className="maintenance-stats">
        <div className="maintenance-stat">
          <div className="maintenance-stat-icon blue">
            <ClipboardList size={21} />
          </div>
          <div>
            <span>Total Requests</span>
            <h2>{summary.total}</h2>
            <small>All recorded jobs</small>
          </div>
        </div>

        <div className="maintenance-stat">
          <div className="maintenance-stat-icon orange">
            <Clock size={21} />
          </div>
          <div>
            <span>Pending</span>
            <h2>{summary.pending}</h2>
            <small>Awaiting attention</small>
          </div>
        </div>

        <div className="maintenance-stat">
          <div className="maintenance-stat-icon purple">
            <Settings size={21} />
          </div>
          <div>
            <span>In Progress</span>
            <h2>{summary.progress}</h2>
            <small>Currently being handled</small>
          </div>
        </div>

        <div className="maintenance-stat">
          <div className="maintenance-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Completed</span>
            <h2>{summary.completed}</h2>
            <small>Jobs completed</small>
          </div>
        </div>
      </div>

      <div className="maintenance-alert">
        <div className="maintenance-alert-icon">
          <AlertTriangle size={21} />
        </div>
        <div>
          <strong>{summary.urgent} Urgent Maintenance Request(s)</strong>
          <p>
            Prioritise urgent repairs to minimise disruption to hotel
            operations.
          </p>
        </div>
        <button onClick={() => setPriorityFilter("Urgent")}>
          View Urgent
        </button>
      </div>

      <section className="maintenance-panel">
        <div className="maintenance-panel-heading">
          <div>
            <h3>Maintenance Requests</h3>
            <p>View and manage all reported facility issues.</p>
          </div>
          <span>{filteredTasks.length} Requests</span>
        </div>

        <div className="maintenance-toolbar">
          <div className="maintenance-search">
            <Search size={17} />
            <input
              placeholder="Search request, room or technician..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="maintenance-filter">
            <Filter size={15} />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          <div className="maintenance-filter">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="All">All Priorities</option>
              {priorities.map((priority) => (
                <option key={priority}>{priority}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="maintenance-list">
          {filteredTasks.length === 0 ? (
            <div className="maintenance-empty">
              <div className="maintenance-empty-icon">
                <Wrench size={30} />
              </div>
              <h3>No maintenance requests found</h3>
              <p>
                Create a maintenance request to start tracking repairs and
                facility issues.
              </p>
              <button onClick={() => setModal(true)}>
                <Plus size={16} /> Create First Request
              </button>
            </div>
          ) : (
            filteredTasks.map((task) => (
              <motion.div
                className="maintenance-task"
                key={task.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="maintenance-task-main">
                  <div className="maintenance-task-icon">
                    {task.category === "Electrical" ? (
                      <Settings size={20} />
                    ) : task.category === "Structural" ? (
                      <Building2 size={20} />
                    ) : (
                      <Hammer size={20} />
                    )}
                  </div>

                  <div className="maintenance-task-details">
                    <div className="maintenance-task-title">
                      <h4>{task.title}</h4>
                      <span className={`maintenance-priority ${task.priority.toLowerCase()}`}>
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
                  <span className={`maintenance-status ${task.status.toLowerCase().replace(" ", "-")}`}>
                    {task.status}
                  </span>

                  <select
                    value={task.status}
                    onChange={(e) => updateStatus(task.id, e.target.value)}
                    aria-label="Update maintenance status"
                  >
                    <option>Pending</option>
                    <option>In Progress</option>
                    <option>Completed</option>
                  </select>

                  <button
                    className="maintenance-delete"
                    title="Delete request"
                    onClick={() => deleteTask(task.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </section>

      <div className="maintenance-bottom-grid">
        <div className="maintenance-info-card">
          <div className="maintenance-info-icon">
            <UserRound size={21} />
          </div>
          <div>
            <h3>Technician Management</h3>
            <p>
              Technician profiles, staff assignment and repair workload
              tracking will be connected during backend integration.
            </p>
          </div>
          <span>UPCOMING</span>
        </div>

        <div className="maintenance-info-card">
          <div className="maintenance-info-icon">
            <ClipboardList size={21} />
          </div>
          <div>
            <h3>Maintenance History</h3>
            <p>
              Keep permanent records of repair costs, previous issues and
              completed maintenance activities.
            </p>
          </div>
          <span>BACKEND REQUIRED</span>
        </div>
      </div>

      <AnimatePresence>
        {modal && (
          <motion.div
            className="maintenance-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModal(false);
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
                <button onClick={() => setModal(false)}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={createTask}>
                <div className="maintenance-form-grid">
                  <label className="full">
                    Request Title *
                    <input
                      required
                      placeholder="e.g. Air conditioner not cooling"
                      value={form.title}
                      onChange={(e) =>
                        setForm({ ...form, title: e.target.value })
                      }
                    />
                  </label>

                  <label>
                    Room / Location
                    <input
                      placeholder="e.g. Room 204 or Reception"
                      value={form.room}
                      onChange={(e) =>
                        setForm({ ...form, room: e.target.value })
                      }
                    />
                  </label>

                  <label>
                    Issue Category *
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value })
                      }
                    >
                      {categories.map((category) => (
                        <option key={category}>{category}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Priority *
                    <select
                      value={form.priority}
                      onChange={(e) =>
                        setForm({ ...form, priority: e.target.value })
                      }
                    >
                      {priorities.map((priority) => (
                        <option key={priority}>{priority}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Assigned Technician
                    <input
                      placeholder="Technician name"
                      value={form.assignedTo}
                      onChange={(e) =>
                        setForm({ ...form, assignedTo: e.target.value })
                      }
                    />
                  </label>

                  <label>
                    Target Completion Date
                    <input
                      type="date"
                      min={new Date().toISOString().slice(0, 10)}
                      value={form.dueDate}
                      onChange={(e) =>
                        setForm({ ...form, dueDate: e.target.value })
                      }
                    />
                  </label>

                  <label className="full">
                    Description
                    <textarea
                      rows="4"
                      placeholder="Describe the problem and required repair..."
                      value={form.description}
                      onChange={(e) =>
                        setForm({ ...form, description: e.target.value })
                      }
                    />
                  </label>
                </div>

                <div className="maintenance-modal-actions">
                  <button type="button" onClick={() => setModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="maintenance-primary-btn">
                    <Plus size={17} /> Create Request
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
            <CheckCircle2 size={17} />
            {notice}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="maintenance-footer-note">
        <Clock size={14} />
        Maintenance records are currently session-only. Database storage,
        staff permissions and permanent repair history will be connected later.
      </div>
    </div>
  );
}
