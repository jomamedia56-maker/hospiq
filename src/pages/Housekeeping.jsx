
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ClipboardCheck, Search, RefreshCw, Sparkles, CheckCircle2,
  Clock3, AlertTriangle, BedDouble, Wrench, Brush, X,
  ChevronDown, ArrowRight, Building2
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";
import { getRooms, updateRoom } from "../lib/api";

import "./Housekeeping.css";

const STATUS = {
  available: "Ready",
  occupied: "Occupied",
  reserved: "Reserved",
  checkout_pending: "Checkout pending",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  deactivated: "Deactivated"
};

const formatDate = () =>
  new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());

const getRoomsList = result => {
  if (Array.isArray(result)) return result;
  return result?.rooms || result?.data || [];
};

const getRoomName = room =>
  room.room_number || room.name || "Unnamed room";

export default function Housekeeping() {
  const { workspaceResponse } = useWorkspace();

  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || workspace?.id || "";

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadRooms = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      setError("No active hotel workspace was found.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getRooms(hotelId);
      setRooms(getRoomsList(result));
    } catch (err) {
      setError(err.message || "Unable to load room information.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const counts = useMemo(() => ({
    total: rooms.length,
    cleaning: rooms.filter(r => r.status === "cleaning").length,
    checkout: rooms.filter(r => r.status === "checkout_pending").length,
    maintenance: rooms.filter(r => r.status === "maintenance").length,
    ready: rooms.filter(r => r.status === "available").length
  }), [rooms]);

  const tasks = useMemo(() => {
    return rooms
      .filter(room =>
        ["cleaning", "checkout_pending", "maintenance"].includes(room.status)
      )
      .filter(room => {
        const name = getRoomName(room).toLowerCase();
        const query = search.toLowerCase();

        const matchesSearch = name.includes(query);
        const matchesFilter =
          filter === "all" || room.status === filter;

        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => {
        const priority = {
          checkout_pending: 1,
          cleaning: 2,
          maintenance: 3
        };

        return priority[a.status] - priority[b.status];
      });
  }, [rooms, search, filter]);

  function notify(message) {
    setSuccess(message);
    setError("");
    window.setTimeout(() => setSuccess(""), 3500);
  }

  async function changeRoomStatus(room, status) {
    if (!room?.id || savingId) return;

    setSavingId(room.id);
    setError("");

    try {
      await updateRoom(room.id, { status });

      setRooms(current =>
        current.map(item =>
          item.id === room.id
            ? { ...item, status }
            : item
        )
      );

      notify(`${getRoomName(room)} updated successfully.`);
    } catch (err) {
      setError(err.message || "Unable to update room status.");
    } finally {
      setSavingId("");
    }
  }

  function getTaskTitle(status) {
    if (status === "checkout_pending") return "Checkout inspection";
    if (status === "cleaning") return "Room cleaning";
    if (status === "maintenance") return "Maintenance required";
    return "Room task";
  }

  function getTaskDescription(status) {
    if (status === "checkout_pending") {
      return "Guest checkout requires attention before the room can be prepared.";
    }

    if (status === "cleaning") {
      return "This room is currently marked for housekeeping.";
    }

    return "This room requires maintenance attention.";
  }

  function getTaskIcon(status) {
    if (status === "maintenance") return Wrench;
    if (status === "checkout_pending") return ClipboardCheck;
    return Brush;
  }

  return (
    <div className="housekeeping-page">

      <motion.header
        className="hk-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="hk-eyebrow">HOTEL OPERATIONS</span>
          <h1>Housekeeping</h1>
          <p>Keep every room clean, prepared and guest-ready.</p>
        </div>

        <button
          className="hk-refresh-button"
          onClick={loadRooms}
          disabled={loading}
        >
          <RefreshCw
            size={17}
            className={loading ? "hk-spin" : ""}
          />
          Refresh
        </button>
      </motion.header>

      <div className="hk-date-banner">
        <div className="hk-date-icon">
          <Sparkles size={20} />
        </div>
        <div>
          <strong>Every detail matters.</strong>
          <p>{formatDate()}</p>
        </div>
        <div className="hk-banner-decoration">
          HOSPIQ OPERATIONS
        </div>
      </div>

      {error && (
        <div className="hk-alert hk-alert-error">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}

      {success && (
        <div className="hk-alert hk-alert-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <section className="hk-stats">
        {[
          {
            label: "Total Rooms",
            value: counts.total,
            note: "Hotel inventory",
            icon: BedDouble,
            color: "blue"
          },
          {
            label: "Awaiting Cleaning",
            value: counts.cleaning,
            note: "Cleaning in progress",
            icon: Brush,
            color: "orange"
          },
          {
            label: "Checkout Pending",
            value: counts.checkout,
            note: "Requires inspection",
            icon: Clock3,
            color: "purple"
          },
          {
            label: "Ready Rooms",
            value: counts.ready,
            note: "Available for guests",
            icon: CheckCircle2,
            color: "green"
          }
        ].map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.div
              className="hk-stat-card"
              key={item.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
              whileHover={{ y: -4 }}
            >
              <div className={`hk-stat-icon ${item.color}`}>
                <Icon size={21} />
              </div>
              <span>{item.label}</span>
              <strong>{loading ? "—" : item.value}</strong>
              <small>{item.note}</small>
            </motion.div>
          );
        })}
      </section>

      <section className="hk-workspace">
        <div className="hk-section-heading">
          <div>
            <span className="hk-section-label">DAILY WORKFLOW</span>
            <h2>Room Attention Board</h2>
            <p>Rooms requiring cleaning, inspection or maintenance.</p>
          </div>

          <span className="hk-task-count">
            {tasks.length} tasks
          </span>
        </div>

        <div className="hk-toolbar">
          <div className="hk-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search room..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="hk-filter">
            <select
              value={filter}
              onChange={e => setFilter(e.target.value)}
            >
              <option value="all">All attention items</option>
              <option value="checkout_pending">Checkout pending</option>
              <option value="cleaning">Cleaning</option>
              <option value="maintenance">Maintenance</option>
            </select>
            <ChevronDown size={15} />
          </div>
        </div>

        {loading ? (
          <div className="hk-loading">
            <div className="hk-loader" />
            <p>Loading housekeeping information...</p>
          </div>
        ) : tasks.length === 0 ? (
          <div className="hk-empty">
            <div className="hk-empty-icon">
              <ClipboardCheck size={32} />
            </div>
            <h3>
              {rooms.length === 0
                ? "No room inventory found"
                : "All clear for now"}
            </h3>
            <p>
              {rooms.length === 0
                ? "Add rooms to your hotel inventory to begin."
                : "There are no rooms currently marked for cleaning, checkout or maintenance."}
            </p>
            <button
              className="hk-outline-button"
              onClick={loadRooms}
            >
              <RefreshCw size={16} /> Refresh rooms
            </button>
          </div>
        ) : (
          <div className="hk-task-list">
            <AnimatePresence>
              {tasks.map((room, index) => {
                const Icon = getTaskIcon(room.status);

                return (
                  <motion.article
                    className="hk-task-card"
                    key={room.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ delay: index * 0.04 }}
                  >
                    <div className={`hk-task-icon ${room.status}`}>
                      <Icon size={21} />
                    </div>

                    <div className="hk-task-content">
                      <div className="hk-task-topline">
                        <strong>{getRoomName(room)}</strong>
                        <span className={`hk-status ${room.status}`}>
                          {STATUS[room.status]}
                        </span>
                      </div>

                      <h3>{getTaskTitle(room.status)}</h3>
                      <p>{getTaskDescription(room.status)}</p>

                      <div className="hk-task-meta">
                        <span>
                          <Building2 size={14} />
                          {room.floor || "Floor not specified"}
                        </span>
                      </div>
                    </div>

                    <div className="hk-task-action">
                      {room.status === "checkout_pending" && (
                        <button
                          className="hk-action-button"
                          disabled={savingId === room.id}
                          onClick={() => changeRoomStatus(room, "cleaning")}
                        >
                          {savingId === room.id ? "Updating..." : "Start Cleaning"}
                          <ArrowRight size={15} />
                        </button>
                      )}

                      {room.status === "cleaning" && (
                        <button
                          className="hk-action-button hk-complete-button"
                          disabled={savingId === room.id}
                          onClick={() => changeRoomStatus(room, "available")}
                        >
                          {savingId === room.id ? "Updating..." : "Mark Ready"}
                          <CheckCircle2 size={15} />
                        </button>
                      )}

                      {room.status === "maintenance" && (
                        <span className="hk-maintenance-note">
                          Maintenance attention required
                        </span>
                      )}
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>

      <section className="hk-bottom-grid">
        <div className="hk-info-card">
          <div className="hk-info-icon">
            <ClipboardCheck size={21} />
          </div>
          <div>
            <h3>Housekeeping workflow</h3>
            <p>
              Checkout pending → Cleaning → Ready for the next guest.
            </p>
          </div>
        </div>

        <div className="hk-info-card">
          <div className="hk-info-icon gold">
            <Wrench size={21} />
          </div>
          <div>
            <h3>Maintenance monitoring</h3>
            <p>
              Rooms marked for maintenance remain visible until resolved.
            </p>
          </div>
        </div>
      </section>

      <footer className="hk-footer">
        <span>HOSPIQ HOTEL OPERATIONS</span>
        <span>Powered by JOMA’S MEDIA</span>
      </footer>
    </div>
  );
}
