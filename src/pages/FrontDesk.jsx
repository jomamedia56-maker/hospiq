
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BedDouble, Search, RefreshCw, Users, Clock3,
  CheckCircle2, AlertTriangle, CalendarDays,
  ArrowUpRight, Building2, X, ClipboardList
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";
import { getRooms } from "../lib/api";

import "./FrontDesk.css";

const ROOM_STATUS = {
  available: "Available",
  occupied: "Occupied",
  reserved: "Reserved",
  checkout_pending: "Checkout Pending",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  deactivated: "Deactivated"
};

const getRoomList = result => {
  if (Array.isArray(result)) return result;
  return result?.rooms || result?.data || [];
};

const getRoomName = room =>
  room.room_number || room.name || "Unnamed Room";

const formatCurrency = value => {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "Price unavailable";

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0
  }).format(amount);
};

export default function FrontDesk() {
  const { workspaceResponse } = useWorkspace();

  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId =
    hotel.id || workspace?.hotel_id || workspace?.id || "";

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const loadRooms = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      setError(
        workspaces.length > 1
          ? "Select a hotel workspace before viewing the front desk."
          : "No active hotel workspace was found."
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await getRooms(hotelId);
      setRooms(getRoomList(result));
    } catch (err) {
      setError(err.message || "Unable to load hotel rooms.");
    } finally {
      setLoading(false);
    }
  }, [hotelId, workspaces.length]);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const counts = useMemo(() => ({
    total: rooms.length,
    available: rooms.filter(r => r.status === "available").length,
    occupied: rooms.filter(r => r.status === "occupied").length,
    reserved: rooms.filter(r => r.status === "reserved").length,
    attention: rooms.filter(r =>
      ["cleaning", "checkout_pending", "maintenance"].includes(r.status)
    ).length
  }), [rooms]);

  const occupancy = counts.total
    ? Math.round((counts.occupied / counts.total) * 100)
    : 0;

  const filteredRooms = useMemo(() => {
    const query = search.trim().toLowerCase();

    return rooms.filter(room => {
      const name = getRoomName(room).toLowerCase();
      const floor = String(room.floor || "").toLowerCase();

      const matchesSearch =
        !query || name.includes(query) || floor.includes(query);

      const matchesFilter =
        filter === "all" || room.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [rooms, search, filter]);

  const today = new Intl.DateTimeFormat("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(new Date());

  return (
    <div className="fd-page">

      <motion.header
        className="fd-header"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="fd-eyebrow">HOTEL OPERATIONS / FRONT OFFICE</span>
          <h1>Front Desk</h1>
          <p>
            Your central view of room availability and daily hotel operations.
          </p>
        </div>

        <button
          className="fd-refresh"
          onClick={loadRooms}
          disabled={loading}
        >
          <RefreshCw size={17} className={loading ? "fd-spin" : ""} />
          Refresh
        </button>
      </motion.header>

      <div className="fd-welcome">
        <div className="fd-welcome-content">
          <span className="fd-welcome-label">WELCOME TO YOUR FRONT OFFICE</span>
          <h2>Every guest. Every room. <span>One view.</span></h2>
          <p>
            Stay informed about your hotel's room inventory and availability.
          </p>
          <div className="fd-date">
            <CalendarDays size={16} />
            {today}
          </div>
        </div>

        <div className="fd-welcome-art">
          <div className="fd-art-circle">
            <Building2 size={66} strokeWidth={1.1} />
          </div>
          <span>HOSPIQ</span>
        </div>
      </div>

      {error && (
        <div className="fd-alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}

      <section className="fd-stats">
        {[
          {
            label: "Total Rooms",
            value: counts.total,
            note: "Registered inventory",
            icon: BedDouble,
            color: "blue"
          },
          {
            label: "Available",
            value: counts.available,
            note: "Ready for guests",
            icon: CheckCircle2,
            color: "green"
          },
          {
            label: "Occupied",
            value: counts.occupied,
            note: "Currently occupied",
            icon: Users,
            color: "purple"
          },
          {
            label: "Needs Attention",
            value: counts.attention,
            note: "Cleaning or maintenance",
            icon: AlertTriangle,
            color: "orange"
          }
        ].map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.article
              className="fd-stat-card"
              key={item.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
              whileHover={{ y: -4 }}
            >
              <div className={`fd-stat-icon ${item.color}`}>
                <Icon size={21} />
              </div>
              <span>{item.label}</span>
              <strong>{loading ? "—" : item.value}</strong>
              <small>{item.note}</small>
            </motion.article>
          );
        })}
      </section>

      <section className="fd-overview">
        <div className="fd-overview-heading">
          <div>
            <span className="fd-section-label">LIVE ROOM OVERVIEW</span>
            <h2>Occupancy Overview</h2>
          </div>
          <span className="fd-live-indicator">
            <i /> Room inventory
          </span>
        </div>

        <div className="fd-occupancy-layout">
          <div className="fd-occupancy-main">
            <div className="fd-occupancy-number">
              <strong>{loading ? "—" : `${occupancy}%`}</strong>
              <span>Occupied rooms</span>
            </div>

            <div className="fd-progress-track">
              <motion.div
                className="fd-progress-fill"
                initial={{ width: 0 }}
                animate={{ width: `${loading ? 0 : occupancy}%` }}
                transition={{ duration: 1, ease: "easeOut" }}
              />
            </div>

            <p>
              {loading
                ? "Calculating room occupancy..."
                : `${counts.occupied} of ${counts.total} registered rooms are marked occupied.`}
            </p>
          </div>

          <div className="fd-occupancy-breakdown">
            <div>
              <i className="fd-dot available" />
              <span>Available</span>
              <strong>{loading ? "—" : counts.available}</strong>
            </div>
            <div>
              <i className="fd-dot occupied" />
              <span>Occupied</span>
              <strong>{loading ? "—" : counts.occupied}</strong>
            </div>
            <div>
              <i className="fd-dot reserved" />
              <span>Reserved</span>
              <strong>{loading ? "—" : counts.reserved}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="fd-room-section">
        <div className="fd-section-heading">
          <div>
            <span className="fd-section-label">ROOM MANAGEMENT</span>
            <h2>Room Directory</h2>
            <p>View the current status of every registered room.</p>
          </div>

          <span className="fd-room-total">
            {loading ? "Loading..." : `${filteredRooms.length} rooms`}
          </span>
        </div>

        <div className="fd-toolbar">
          <div className="fd-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search room or floor..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <select
            className="fd-filter"
            value={filter}
            onChange={e => setFilter(e.target.value)}
          >
            <option value="all">All room statuses</option>
            <option value="available">Available</option>
            <option value="occupied">Occupied</option>
            <option value="reserved">Reserved</option>
            <option value="checkout_pending">Checkout Pending</option>
            <option value="cleaning">Cleaning</option>
            <option value="maintenance">Maintenance</option>
            <option value="deactivated">Deactivated</option>
          </select>
        </div>

        {loading ? (
          <div className="fd-empty">
            <div className="fd-loader" />
            <p>Loading room directory...</p>
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="fd-empty">
            <div className="fd-empty-icon">
              <BedDouble size={32} />
            </div>
            <h3>{rooms.length ? "No matching rooms" : "No rooms registered yet"}</h3>
            <p>
              {rooms.length
                ? "Try changing your search or room status filter."
                : "Your registered hotel rooms will appear here once added."}
            </p>
            <button onClick={loadRooms}>
              <RefreshCw size={16} /> Refresh
            </button>
          </div>
        ) : (
          <div className="fd-room-grid">
            <AnimatePresence>
              {filteredRooms.map((room, index) => (
                <motion.article
                  className="fd-room-card"
                  key={room.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ delay: index * 0.025 }}
                  whileHover={{ y: -4 }}
                >
                  <div className="fd-room-card-top">
                    <div className="fd-room-icon">
                      <BedDouble size={21} />
                    </div>
                    <span className={`fd-status ${room.status || "unknown"}`}>
                      {ROOM_STATUS[room.status] || "Unknown"}
                    </span>
                  </div>

                  <h3>{getRoomName(room)}</h3>

                  <div className="fd-room-meta">
                    <span>
                      <Building2 size={14} />
                      {room.floor || "Floor not specified"}
                    </span>
                  </div>

                  <div className="fd-room-bottom">
                    <div>
                      <small>Room rate</small>
                      <strong>
                        {formatCurrency(
                          room.price_override ?? room.price
                        )}
                      </strong>
                    </div>
                    <ArrowUpRight size={17} />
                  </div>
                </motion.article>
              ))}
            </AnimatePresence>
          </div>
        )}
      </section>

      <section className="fd-pending-grid">
        <article className="fd-pending-card">
          <div className="fd-pending-icon">
            <Clock3 size={22} />
          </div>
          <div>
            <span>UPCOMING INTEGRATION</span>
            <h3>Guest Check-in & Check-out</h3>
            <p>
              Booking-linked guest arrivals, departures and room assignment
              will be enabled when the booking backend is connected.
            </p>
            <small>Booking integration pending</small>
          </div>
        </article>

        <article className="fd-pending-card">
          <div className="fd-pending-icon gold">
            <ClipboardList size={22} />
          </div>
          <div>
            <span>UPCOMING INTEGRATION</span>
            <h3>Guest Activity & Front Desk Log</h3>
            <p>
              Guest records, special requests and front-desk activity history
              will be connected to the guest management system.
            </p>
            <small>Guest records integration pending</small>
          </div>
        </article>
      </section>

      <footer className="fd-footer">
        <span>HOSPIQ HOTEL MANAGEMENT</span>
        <span>Powered by JOMA’S MEDIA</span>
      </footer>
    </div>
  );
}
