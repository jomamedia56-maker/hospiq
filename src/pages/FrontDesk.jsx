
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";

import {
  BedDouble,
  Search,
  RefreshCw,
  Users,
  CheckCircle2,
  AlertTriangle,
  CalendarDays,
  ArrowUpRight,
  Building2,
  X,
  ClipboardList,
  LogIn,
  LogOut,
  Phone,
  Mail,
  UserRound,
  MessageSquareText,
  CalendarCheck,
  CalendarClock,
  Activity
} from "lucide-react";

import { apiRequest, getRooms } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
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

const getRoomList = result =>
  Array.isArray(result)
    ? result
    : Array.isArray(result?.rooms)
      ? result.rooms
      : Array.isArray(result?.data)
        ? result.data
        : [];

const getBookingList = result =>
  Array.isArray(result?.bookings) ? result.bookings : [];

const getGuestList = result =>
  Array.isArray(result?.guests) ? result.guests : [];

const getRoomName = room =>
  room?.room_number || room?.name || "Unassigned room";

const getGuestName = booking =>
  booking?.guest?.full_name || "Guest record";

const statusText = value =>
  String(value || "reserved")
    .replaceAll("_", " ")
    .replace(/\b\w/g, x => x.toUpperCase());

const formatCurrency = value => {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "—";

  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0
  }).format(amount);
};

const formatDateTime = value =>
  value
    ? new Intl.DateTimeFormat("en-NG", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit"
      }).format(new Date(value))
    : "—";

const dayKey = value => {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
};

export default function FrontDesk() {
  const {
    workspaceResponse,
    loading: workspaceLoading,
    error: workspaceError,
    refreshWorkspace
  } = useWorkspace();

  const workspaces = Array.isArray(workspaceResponse?.workspaces)
    ? workspaceResponse.workspaces
    : [];

  const workspace =
    workspaces.length === 1 ? workspaces[0] : null;

  const hotel =
    workspace?.hotel || workspaceResponse?.hotel || {};

  const hotelId =
    hotel?.id ||
    workspace?.hotel_id ||
    workspace?.id ||
    "";

  const [rooms, setRooms] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [guests, setGuests] = useState([]);

  const [loading, setLoading] = useState(true);
  const [busyBooking, setBusyBooking] = useState("");

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [roomDiagnostic, setRoomDiagnostic] = useState(null);

  const [search, setSearch] = useState("");
  const [arrivalFilter, setArrivalFilter] = useState("all");

  const loadData = useCallback(async () => {
    if (workspaceLoading) {
      setLoading(true);
      return;
    }

    if (workspaceError) {
      setLoading(false);
      setError(workspaceError);
      return;
    }

    if (!hotelId) {
      setLoading(false);

      setError(
        workspaces.length > 1
          ? "Select a hotel workspace before using the front desk."
          : "Your hotel workspace could not be resolved. Please refresh."
      );

      setRooms([]);
      setBookings([]);
      setGuests([]);

      return;
    }

    setLoading(true);
    setError("");
    setRoomDiagnostic(null);

    // Fetch each resource independently.
    // A bookings or guests failure must not hide the room inventory.
    const results = await Promise.allSettled([
      getRooms(hotelId),
      apiRequest(
        `/api/bookings?hotel_id=${encodeURIComponent(hotelId)}`
      ),
      apiRequest(
        `/api/guests?hotel_id=${encodeURIComponent(hotelId)}`
      )
    ]);

    // ROOMS
    const roomRequest = results[0];

    if (roomRequest.status === "fulfilled") {
      const roomResult = roomRequest.value;
      const roomList = getRoomList(roomResult);

      console.log("HOSPIQ ROOM SYNC DIAGNOSTIC", {
        hotelId,
        roomResult,
        roomList,
        roomCount: roomList.length
      });

      setRooms(roomList);

      if (roomList.length === 0) {
        setRoomDiagnostic({
          hotelId,
          count: roomResult?.count ?? "Not provided",
          response: JSON.stringify(roomResult)
        });
      }
    } else {
      setRooms([]);

      setRoomDiagnostic({
        hotelId,
        error: roomRequest.reason?.message ||
          "Room request failed.",
        status: roomRequest.reason?.status || "Unknown",
        response: JSON.stringify(roomRequest.reason?.data || null)
      });
    }

    // BOOKINGS
    const bookingRequest = results[1];

    if (bookingRequest.status === "fulfilled") {
      setBookings(getBookingList(bookingRequest.value));
    } else {
      setBookings([]);
      console.error(
        "HOSPIQ BOOKINGS ERROR:",
        bookingRequest.reason
      );
    }

    // GUESTS
    const guestRequest = results[2];

    if (guestRequest.status === "fulfilled") {
      setGuests(getGuestList(guestRequest.value));
    } else {
      setGuests([]);
      console.error(
        "HOSPIQ GUESTS ERROR:",
        guestRequest.reason
      );
    }

    if (
      bookingRequest.status === "rejected" ||
      guestRequest.status === "rejected"
    ) {
      setError(
        "Some front-desk records could not load. Room inventory was requested separately."
      );
    }

    setLoading(false);
  }, [
    hotelId,
    workspaceLoading,
    workspaceError,
    workspaces.length
  ]);

  useEffect(() => {
    if (!workspaceLoading) {
      loadData();
    }
  }, [workspaceLoading, loadData]);

  const handleRefresh = async () => {
    setError("");
    setNotice("");

    try {
      await refreshWorkspace();
    } catch (err) {
      setError(
        err.message || "Unable to refresh hotel workspace."
      );
    }
  };

  const today = dayKey(new Date());

  const counts = useMemo(() => ({
    totalRooms: rooms.length,

    availableRooms: rooms.filter(
      room => room.status === "available"
    ).length,

    occupiedRooms: rooms.filter(
      room => room.status === "occupied"
    ).length,

    arrivals: bookings.filter(booking =>
      ["reserved", "confirmed"].includes(
        String(booking.status).toLowerCase()
      ) && dayKey(booking.check_in) === today
    ).length,

    departures: bookings.filter(booking =>
      String(booking.status).toLowerCase() === "checked_in" &&
      dayKey(booking.expected_check_out) === today
    ).length,

    inHouse: bookings.filter(
      booking =>
        String(booking.status).toLowerCase() === "checked_in"
    ).length
  }), [rooms, bookings, today]);

  const arrivals = useMemo(() =>
    bookings
      .filter(booking =>
        ["reserved", "confirmed"].includes(
          String(booking.status).toLowerCase()
        )
      )
      .filter(booking =>
        arrivalFilter === "all"
          ? dayKey(booking.check_in) === today
          : arrivalFilter === "upcoming"
            ? dayKey(booking.check_in) > today
            : dayKey(booking.check_in) < today
      )
      .filter(booking => {
        const q = search.trim().toLowerCase();

        return !q || [
          getGuestName(booking),
          booking.guest?.phone,
          booking.guest?.email,
          getRoomName(booking.room),
          booking.booking_reference
        ].some(value =>
          String(value || "").toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          new Date(a.check_in) - new Date(b.check_in)
      ),
    [bookings, arrivalFilter, today, search]
  );

  const departures = useMemo(() =>
    bookings
      .filter(
        booking =>
          String(booking.status).toLowerCase() === "checked_in"
      )
      .sort(
        (a, b) =>
          new Date(a.expected_check_out) -
          new Date(b.expected_check_out)
      ),
    [bookings]
  );

  const specialRequests = useMemo(() =>
    bookings
      .filter(booking =>
        String(booking.special_requests || "").trim()
      )
      .sort(
        (a, b) =>
          new Date(b.updated_at || b.created_at) -
          new Date(a.updated_at || a.created_at)
      )
      .slice(0, 6),
    [bookings]
  );

  const activity = useMemo(() =>
    bookings
      .map(booking => ({
        id: booking.id,
        guest: getGuestName(booking),
        room: getRoomName(booking.room),
        reference: booking.booking_reference,
        status: String(
          booking.status || "reserved"
        ).toLowerCase(),
        created: booking.created_at,
        updated: booking.updated_at,
        checkout: booking.actual_check_out
      }))
      .sort(
        (a, b) =>
          new Date(b.updated || b.created || 0) -
          new Date(a.updated || a.created || 0)
      )
      .slice(0, 8),
    [bookings]
  );

  async function transitionBooking(booking, action) {
    setBusyBooking(booking.id);
    setError("");
    setNotice("");

    try {
      const result = await apiRequest(
        `/api/bookings/${encodeURIComponent(booking.id)}/${action}`,
        {
          method: "POST",
          body: {
            hotel_id: hotelId
          }
        }
      );

      setNotice(
        result?.message ||
        (
          action === "check-in"
            ? "Guest checked in successfully."
            : "Guest checked out successfully."
        )
      );

      await loadData();

    } catch (err) {
      setError(
        err.message || `Unable to ${action} guest.`
      );
    } finally {
      setBusyBooking("");
    }
  }

  const pageDate = new Intl.DateTimeFormat("en-NG", {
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
          <span className="fd-eyebrow">
            HOTEL OPERATIONS / FRONT OFFICE
          </span>

          <h1>Front Desk</h1>

          <p>
            Manage guest arrivals, departures and daily
            front-office activity.
          </p>
        </div>

        <button
          className="fd-refresh"
          onClick={handleRefresh}
          disabled={workspaceLoading || loading}
        >
          <RefreshCw
            size={17}
            className={
              workspaceLoading || loading ? "fd-spin" : ""
            }
          />
          Refresh
        </button>
      </motion.header>

      <div className="fd-welcome">
        <div className="fd-welcome-content">
          <span className="fd-welcome-label">
            WELCOME TO YOUR FRONT OFFICE
          </span>

          <h2>
            Every guest. Every room. <span>One view.</span>
          </h2>

          <p>
            Your daily arrivals, departures and guest requests,
            together in one place.
          </p>

          <div className="fd-date">
            <CalendarDays size={16} />
            {pageDate}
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
        <div className="fd-alert error">
          <AlertTriangle size={18} />
          <span>{error}</span>
          <button
            onClick={() => setError("")}
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {notice && (
        <div className="fd-alert success">
          <CheckCircle2 size={18} />
          <span>{notice}</span>
          <button
            onClick={() => setNotice("")}
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {roomDiagnostic && (
        <div className="fd-alert error">
          <AlertTriangle size={18} />

          <div>
            <strong>Room synchronization diagnostic</strong>

            <p>Hotel ID: {roomDiagnostic.hotelId}</p>

            {roomDiagnostic.count !== undefined && (
              <p>API room count: {String(roomDiagnostic.count)}</p>
            )}

            {roomDiagnostic.error && (
              <p>API error: {roomDiagnostic.error}</p>
            )}

            {roomDiagnostic.status && (
              <p>HTTP status: {String(roomDiagnostic.status)}</p>
            )}

            <p>
              Response:{" "}
              {String(
                roomDiagnostic.response || "No response available."
              ).slice(0, 1500)}
            </p>
          </div>
        </div>
      )}

      <section className="fd-stats">
        {[
          {
            label: "Today's Arrivals",
            value: counts.arrivals,
            note: "Guests expected today",
            icon: LogIn,
            color: "blue"
          },
          {
            label: "Today's Departures",
            value: counts.departures,
            note: "Guests due to check out",
            icon: LogOut,
            color: "orange"
          },
          {
            label: "Guests In-House",
            value: counts.inHouse,
            note: "Currently checked in",
            icon: Users,
            color: "purple"
          },
          {
            label: "Available Rooms",
            value: counts.availableRooms,
            note: `${counts.totalRooms} rooms in inventory`,
            icon: BedDouble,
            color: "green"
          }
        ].map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.article
              className="fd-stat-card"
              key={item.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.06 }}
              whileHover={{ y: -4 }}
            >
              <div className={`fd-stat-icon ${item.color}`}>
                <Icon size={21} />
              </div>

              <span>{item.label}</span>

              <strong>
                {loading || workspaceLoading ? "—" : item.value}
              </strong>

              <small>{item.note}</small>
            </motion.article>
          );
        })}
      </section>

      <section className="fd-section-card">
        <div className="fd-section-heading">
          <div>
            <span className="fd-section-label">
              ARRIVAL MANAGEMENT
            </span>
            <h2>Guest Check-in</h2>
            <p>
              Confirm arrivals and check guests into their assigned rooms.
            </p>
          </div>

          <span className="fd-count-pill">
            {arrivals.length} awaiting check-in
          </span>
        </div>

        <div className="fd-toolbar">
          <div className="fd-search">
            <Search size={17} />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search guest, room or booking reference..."
            />
          </div>

          <select
            className="fd-filter"
            value={arrivalFilter}
            onChange={event => setArrivalFilter(event.target.value)}
          >
            <option value="all">Today's arrivals</option>
            <option value="upcoming">Upcoming arrivals</option>
            <option value="overdue">Past-due arrivals</option>
          </select>
        </div>

        {loading ? (
          <div className="fd-empty">
            <span className="fd-loader" />
            <p>Loading arrival records...</p>
          </div>
        ) : arrivals.length === 0 ? (
          <div className="fd-empty">
            <div className="fd-empty-icon">
              <CalendarCheck size={28} />
            </div>
            <h3>No guests awaiting check-in</h3>
            <p>
              Bookings matching this arrival filter will appear here.
            </p>
          </div>
        ) : (
          <div className="fd-record-list">
            {arrivals.map(booking => (
              <article className="fd-record" key={booking.id}>
                <div className="fd-record-avatar">
                  <UserRound size={20} />
                </div>

                <div className="fd-record-main">
                  <strong>{getGuestName(booking)}</strong>

                  <span>
                    Room {getRoomName(booking.room)} ·{" "}
                    {booking.booking_reference ||
                      String(booking.id).slice(0, 8)}
                  </span>

                  <small>
                    <CalendarDays size={13} />
                    Arrival: {formatDateTime(booking.check_in)} ·{" "}
                    {Number(booking.number_of_guests || 1)} guest(s)
                  </small>
                </div>

                <div className="fd-record-side">
                  <strong>
                    {formatCurrency(
                      Number(booking.total_amount || 0) -
                      Number(booking.discount_amount || 0)
                    )}
                  </strong>

                  <span className={`fd-status ${booking.status}`}>
                    {statusText(booking.status)}
                  </span>
                </div>

                <button
                  className="fd-action-button primary"
                  disabled={busyBooking === booking.id}
                  onClick={() => transitionBooking(booking, "check-in")}
                >
                  <LogIn size={15} />
                  {busyBooking === booking.id
                    ? "Processing..."
                    : "Check in"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="fd-section-card">
        <div className="fd-section-heading">
          <div>
            <span className="fd-section-label">
              DEPARTURE MANAGEMENT
            </span>
            <h2>Guest Check-out</h2>
            <p>
              Review in-house guests and process their departures.
            </p>
          </div>

          <span className="fd-count-pill">
            {departures.length} in-house
          </span>
        </div>

        {loading ? (
          <div className="fd-empty">
            <span className="fd-loader" />
            <p>Loading departure records...</p>
          </div>
        ) : departures.length === 0 ? (
          <div className="fd-empty">
            <div className="fd-empty-icon">
              <LogOut size={28} />
            </div>
            <h3>No guests currently checked in</h3>
            <p>
              Guests who have checked in will appear here until checkout is completed.
            </p>
          </div>
        ) : (
          <div className="fd-record-list">
            {departures.map(booking => (
              <article className="fd-record" key={booking.id}>
                <div className="fd-record-avatar purple">
                  <UserRound size={20} />
                </div>

                <div className="fd-record-main">
                  <strong>{getGuestName(booking)}</strong>

                  <span>
                    Room {getRoomName(booking.room)} ·{" "}
                    {booking.booking_reference ||
                      String(booking.id).slice(0, 8)}
                  </span>

                  <small>
                    <CalendarClock size={13} />
                    Expected departure:{" "}
                    {formatDateTime(booking.expected_check_out)}
                  </small>
                </div>

                <div className="fd-record-side">
                  <strong>
                    {formatCurrency(
                      Number(booking.outstanding_balance || 0)
                    )}
                  </strong>
                  <span className="fd-balance-label">
                    Outstanding balance
                  </span>
                </div>

                <button
                  className="fd-action-button secondary"
                  disabled={busyBooking === booking.id}
                  onClick={() => transitionBooking(booking, "check-out")}
                >
                  <LogOut size={15} />
                  {busyBooking === booking.id
                    ? "Processing..."
                    : "Check out"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="fd-two-column">
        <section className="fd-section-card compact">
          <div className="fd-section-heading">
            <div>
              <span className="fd-section-label">
                GUEST COMMUNICATION
              </span>
              <h2>Special Requests</h2>
              <p>Notes attached to guest bookings.</p>
            </div>
            <MessageSquareText size={21} className="fd-heading-icon" />
          </div>

          {specialRequests.length === 0 ? (
            <div className="fd-mini-empty">
              No special requests have been recorded.
            </div>
          ) : (
            <div className="fd-request-list">
              {specialRequests.map(item => (
                <article key={item.id} className="fd-request">
                  <div>
                    <strong>{getGuestName(item)}</strong>
                    <span>
                      Room {getRoomName(item.room)} ·{" "}
                      {item.booking_reference || "Booking"}
                    </span>
                  </div>
                  <p>{item.special_requests}</p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="fd-section-card compact">
          <div className="fd-section-heading">
            <div>
              <span className="fd-section-label">
                GUEST DIRECTORY
              </span>
              <h2>Recent Guest Profiles</h2>
              <p>
                {guests.length} registered guest profiles.
              </p>
            </div>
            <Users size={21} className="fd-heading-icon" />
          </div>

          {guests.length === 0 ? (
            <div className="fd-mini-empty">
              No guest profiles have been registered yet.
            </div>
          ) : (
            <div className="fd-guest-list">
              {guests.slice(0, 6).map(guest => (
                <article key={guest.id} className="fd-guest-row">
                  <div className="fd-record-avatar">
                    <UserRound size={17} />
                  </div>

                  <div>
                    <strong>{guest.full_name}</strong>
                    <span>
                      {guest.phone || guest.email || "No contact details"}
                    </span>
                  </div>

                  {guest.phone ? (
                    <a
                      href={`tel:${guest.phone}`}
                      aria-label={`Call ${guest.full_name}`}
                    >
                      <Phone size={16} />
                    </a>
                  ) : guest.email ? (
                    <a
                      href={`mailto:${guest.email}`}
                      aria-label={`Email ${guest.full_name}`}
                    >
                      <Mail size={16} />
                    </a>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="fd-section-card">
        <div className="fd-section-heading">
          <div>
            <span className="fd-section-label">
              WORKSPACE RECORDS
            </span>
            <h2>Recent Guest Activity</h2>
            <p>
              Latest booking records and their current statuses.
            </p>
          </div>
          <Activity size={21} className="fd-heading-icon" />
        </div>

        {activity.length === 0 ? (
          <div className="fd-empty">
            <div className="fd-empty-icon">
              <ClipboardList size={28} />
            </div>
            <h3>No guest activity yet</h3>
            <p>
              Booking activity will appear here once reservations are created.
            </p>
          </div>
        ) : (
          <div className="fd-activity-list">
            {activity.map(item => (
              <article className="fd-activity-row" key={item.id}>
                <div className={`fd-activity-icon ${item.status}`}>
                  <Activity size={17} />
                </div>

                <div className="fd-activity-copy">
                  <strong>{item.guest}</strong>
                  <span>
                    Room {item.room} · {item.reference || "Booking"}
                  </span>
                  <small>
                    {item.status === "checked_out"
                      ? `Checked out · ${formatDateTime(
                          item.checkout || item.updated
                        )}`
                      : item.status === "checked_in"
                        ? `Currently checked in · Updated ${formatDateTime(
                            item.updated || item.created
                          )}`
                        : `Booking recorded · ${formatDateTime(
                            item.created
                          )}`}
                  </small>
                </div>

                <span className={`fd-status ${item.status}`}>
                  {statusText(item.status)}
                </span>
              </article>
            ))}
          </div>
        )}

        <p className="fd-activity-note">
          Activity is summarised from live booking records.
          A separate timestamped audit trail for every staff action
          is not enabled yet.
        </p>
      </section>

      <section className="fd-section-card fd-room-section">
        <div className="fd-section-heading">
          <div>
            <span className="fd-section-label">
              LIVE ROOM OVERVIEW
            </span>
            <h2>Room Availability</h2>
            <p>
              Read-only room status for front-desk staff.
            </p>
          </div>

          <span className="fd-count-pill">
            {rooms.length} rooms
          </span>
        </div>

        {loading ? (
          <div className="fd-empty">
            <span className="fd-loader" />
            <p>Loading room directory...</p>
          </div>
        ) : rooms.length === 0 ? (
          <div className="fd-mini-empty">
            No rooms have been registered by the hotel manager.
          </div>
        ) : (
          <div className="fd-room-grid">
            {rooms.map(room => (
              <article className="fd-room-card" key={room.id}>
                <div className="fd-room-card-top">
                  <div className="fd-room-icon">
                    <BedDouble size={20} />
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
                        room.effective_price ??
                        room.price_override ??
                        room.price
                      )}
                    </strong>
                  </div>
                  <ArrowUpRight size={17} />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <footer className="fd-footer">
        <span>HOSPIQ HOTEL MANAGEMENT</span>
        <span>Powered by JOMA’S MEDIA</span>
      </footer>

    </div>
  );
}
