
import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarDays, Plus, Search, RefreshCw, X, BedDouble,
  UserRound, CheckCircle2, LogIn, LogOut, AlertCircle,
  Calculator, Clock3
} from "lucide-react";
import { apiRequest, getRooms } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Bookings.css";

const EMPTY = {
  guest_id: "",
  room_id: "",
  check_in: "",
  expected_check_out: "",
  number_of_guests: "1",
  special_requests: ""
};

const money = value =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2
  }).format(Number(value || 0));

const dateTime = value =>
  value
    ? new Date(value).toLocaleString("en-NG", {
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "—";

const statusLabel = value =>
  String(value || "reserved")
    .replaceAll("_", " ")
    .replace(/\b\w/g, x => x.toUpperCase());

function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function calculateNights(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;

  const start = new Date(`${checkIn}T00:00:00`);
  const end = new Date(`${checkOut}T00:00:00`);

  if (!Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start) return 0;

  return Math.round((end - start) / 86400000);
}

function getRoomRate(room) {
  const value =
    room?.effective_price ??
    room?.price_override ??
    room?.category?.default_price;

  return value === null || value === undefined || value === ""
    ? 0
    : Number(value);
}

export default function Bookings() {
  const { workspaceResponse } = useWorkspace();

  const workspace =
    workspaceResponse?.workspaces?.length === 1
      ? workspaceResponse.workspaces[0]
      : null;

  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || "";

  const [bookings, setBookings] = useState([]);
  const [guests, setGuests] = useState([]);
  const [rooms, setRooms] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All Bookings");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY);

  const selectedRoom = useMemo(
    () => rooms.find(room => room.id === form.room_id),
    [rooms, form.room_id]
  );

  const nightlyRate = getRoomRate(selectedRoom);
  const nights = calculateNights(
    form.check_in,
    form.expected_check_out
  );
  const bookingTotal = nightlyRate * nights;

  const loadData = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      setError("Your hotel workspace could not be identified.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [bookingResult, guestResult, roomResult] =
        await Promise.all([
          apiRequest(`/api/bookings?hotel_id=${encodeURIComponent(hotelId)}`),
          apiRequest(`/api/guests?hotel_id=${encodeURIComponent(hotelId)}`),
          getRooms(hotelId)
        ]);

      setBookings(
        Array.isArray(bookingResult?.bookings)
          ? bookingResult.bookings
          : []
      );

      setGuests(
        Array.isArray(guestResult?.guests)
          ? guestResult.guests
          : []
      );

      setRooms(
        Array.isArray(roomResult?.rooms)
          ? roomResult.rooms
          : []
      );
    } catch (err) {
      setError(err.message || "Unable to load booking records.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() =>
    bookings.filter(booking => {
      const q = search.trim().toLowerCase();
      const guestName = booking.guest?.full_name || "";
      const roomNumber = booking.room?.room_number || "";

      const matches =
        !q ||
        [
          booking.booking_reference,
          guestName,
          roomNumber,
          booking.status
        ].some(value =>
          String(value || "").toLowerCase().includes(q)
        );

      const status = String(
        booking.status || "reserved"
      ).toLowerCase();

      const statusMatch =
        filter === "All Bookings" ||
        (filter === "Confirmed" &&
          ["reserved", "confirmed"].includes(status)) ||
        (filter === "Pending" && status === "pending") ||
        (filter === "Checked In" && status === "checked_in") ||
        (filter === "Checked Out" && status === "checked_out") ||
        (filter === "Cancelled" && status === "cancelled");

      return matches && statusMatch;
    }),
    [bookings, search, filter]
  );

  const stats = [
    ["Total Bookings", bookings.length, CalendarDays, "blue"],
    [
      "Confirmed",
      bookings.filter(b =>
        ["reserved", "confirmed"].includes(
          String(b.status).toLowerCase()
        )
      ).length,
      CheckCircle2,
      "green"
    ],
    [
      "Currently Checked In",
      bookings.filter(
        b => String(b.status).toLowerCase() === "checked_in"
      ).length,
      LogIn,
      "orange"
    ],
    [
      "Guests on Bookings",
      bookings.reduce(
        (n, b) => n + Number(b.number_of_guests || 0),
        0
      ),
      UserRound,
      "purple"
    ]
  ];

  function openCreate() {
    const available = rooms.find(
      room => room.status === "available"
    );

    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    setForm({
      ...EMPTY,
      room_id: available?.id || "",
      check_in: localDate(today),
      expected_check_out: localDate(tomorrow)
    });

    setError("");
    setModal(true);
  }

  function updateForm(key, value) {
    setForm(current => ({
      ...current,
      [key]: value
    }));
  }

  async function submitBooking(event) {
    event.preventDefault();

    if (!hotelId) return;

    if (!selectedRoom) {
      setError("Please select an available room.");
      return;
    }

    if (!Number.isFinite(nightlyRate) || nightlyRate < 0) {
      setError("The selected room has an invalid configured price.");
      return;
    }

    if (nights < 1) {
      setError("Check-out must be after check-in.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");

    try {
      await apiRequest("/api/bookings", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          guest_id: form.guest_id,
          room_id: form.room_id,
          number_of_guests: Number(form.number_of_guests),
          nightly_rate: nightlyRate,
          discount_amount: 0,
          special_requests: form.special_requests,
          check_in: new Date(
            `${form.check_in}T14:00:00`
          ).toISOString(),
          expected_check_out: new Date(
            `${form.expected_check_out}T12:00:00`
          ).toISOString()
        }
      });

      setModal(false);
      setForm(EMPTY);
      setNotice("Booking created successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create booking.");
    } finally {
      setSaving(false);
    }
  }

  async function transition(booking, action) {
    setError("");
    setNotice("");

    try {
      await apiRequest(
        `/api/bookings/${encodeURIComponent(booking.id)}/${action}`,
        {
          method: "POST",
          body: { hotel_id: hotelId }
        }
      );

      setNotice(
        action === "check-in"
          ? "Guest checked in successfully."
          : "Guest checked out successfully."
      );

      await loadData();
    } catch (err) {
      setError(err.message || `Unable to ${action} guest.`);
    }
  }

  return (
    <div className="bookings-page">
      <header className="bookings-heading">
        <div>
          <div className="bookings-eyebrow">HOTEL OPERATIONS</div>
          <h1>Bookings & Reservations</h1>
          <p>
            Create reservations, monitor arrivals and manage guest
            check-in/check-out.
          </p>
        </div>

        <button className="booking-create-button" onClick={openCreate}>
          <Plus size={17} /> New Booking
        </button>
      </header>

      {error && (
        <div className="booking-alert error">
          <AlertCircle size={16} />
          {error}
          <button onClick={() => setError("")}><X size={14} /></button>
        </div>
      )}

      {notice && (
        <div className="booking-alert success">
          {notice}
          <button onClick={() => setNotice("")}><X size={14} /></button>
        </div>
      )}

      <div className="booking-stats-grid">
        {stats.map(([label, value, Icon, color], index) => (
          <motion.article
            key={label}
            className="booking-stat-card"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <div className="booking-stat-top">
              <span>{label}</span>
              <div className={`booking-stat-icon ${color}`}>
                <Icon size={18} />
              </div>
            </div>
            <h2>{value}</h2>
            <p>Live workspace records</p>
          </motion.article>
        ))}
      </div>

      <section className="booking-list-card">
        <div className="booking-section-heading">
          <div>
            <h2>All Reservations</h2>
            <p>
              {filtered.length} booking record
              {filtered.length === 1 ? "" : "s"}
            </p>
          </div>

          <button
            className="booking-refresh"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        <div className="booking-toolbar">
          <div className="booking-search">
            <Search size={17} />
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search guest, room or booking reference..."
            />
          </div>

          <div className="booking-filter-scroll">
            {[
              "All Bookings",
              "Confirmed",
              "Pending",
              "Checked In",
              "Checked Out",
              "Cancelled"
            ].map(value => (
              <button
                key={value}
                className={`booking-filter-chip ${
                  filter === value ? "active" : ""
                }`}
                onClick={() => setFilter(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="booking-empty-state">
            <span className="booking-spinner" />
            Loading reservations...
          </div>
        ) : filtered.length === 0 ? (
          <div className="booking-empty-state">
            <div className="booking-empty-icon">
              <CalendarDays size={30} />
            </div>
            <h3>
              {bookings.length
                ? "No matching reservations"
                : "No bookings yet"}
            </h3>
            <p>
              {bookings.length
                ? "Try another search or filter."
                : "Create a reservation to start managing guest arrivals and room occupancy."}
            </p>
            {!bookings.length && (
              <button
                className="booking-create-button"
                onClick={openCreate}
              >
                <Plus size={16} /> Create First Booking
              </button>
            )}
          </div>
        ) : (
          <div className="booking-table-wrap">
            <table className="booking-table">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Guest</th>
                  <th>Room</th>
                  <th>Stay</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(booking => {
                  const status = String(
                    booking.status || "reserved"
                  ).toLowerCase();

                  return (
                    <tr key={booking.id}>
                      <td>
                        <strong>
                          {booking.booking_reference ||
                            String(booking.id).slice(0, 8)}
                        </strong>
                        <small>{dateTime(booking.created_at)}</small>
                      </td>
                      <td>
                        <strong>
                          {booking.guest?.full_name || "Guest record"}
                        </strong>
                        <small>
                          {booking.guest?.phone ||
                            booking.guest?.email || "—"}
                        </small>
                      </td>
                      <td>
                        {booking.room?.room_number || "—"}
                        <small>
                          {booking.room?.category?.name ||
                            booking.room?.category?.room_categories?.name ||
                            ""}
                        </small>
                      </td>
                      <td>
                        <span>{dateTime(booking.check_in)}</span>
                        <small>
                          to {dateTime(booking.expected_check_out)}
                        </small>
                      </td>
                      <td>
                        <strong>
                          {money(
                            Number(booking.total_amount || 0) -
                            Number(booking.discount_amount || 0)
                          )}
                        </strong>
                        <small>Paid: {money(booking.paid_amount)}</small>
                      </td>
                      <td>
                        <span className={`booking-status ${status}`}>
                          {statusLabel(status)}
                        </span>
                      </td>
                      <td>
                        <div className="booking-row-actions">
                          {["reserved", "confirmed"].includes(status) ? (
                            <button
                              onClick={() => transition(booking, "check-in")}
                              title="Check in"
                            >
                              <LogIn size={15} /> Check in
                            </button>
                          ) : status === "checked_in" ? (
                            <button
                              onClick={() => transition(booking, "check-out")}
                              title="Check out"
                            >
                              <LogOut size={15} /> Check out
                            </button>
                          ) : (
                            <span>—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modal && (
        <div
          className="booking-modal-backdrop"
          onMouseDown={event => {
            if (
              event.target === event.currentTarget &&
              !saving
            ) setModal(false);
          }}
        >
          <form className="booking-modal" onSubmit={submitBooking}>
            <div className="booking-modal-head">
              <div>
                <span>RESERVATION DETAILS</span>
                <h2>Create New Booking</h2>
              </div>
              <button
                type="button"
                onClick={() => setModal(false)}
                disabled={saving}
              >
                <X size={19} />
              </button>
            </div>

            <div className="booking-form-grid">
              <label className="wide">
                Guest *
                <select
                  required
                  value={form.guest_id}
                  onChange={event =>
                    updateForm("guest_id", event.target.value)
                  }
                >
                  <option value="">Select a registered guest</option>
                  {guests.map(guest => (
                    <option key={guest.id} value={guest.id}>
                      {guest.full_name}
                      {guest.phone ? ` — ${guest.phone}` : ""}
                    </option>
                  ))}
                </select>
                <small>
                  Register a guest in Guests Management before
                  creating their booking.
                </small>
              </label>

              <label className="wide">
                Available Room *
                <select
                  required
                  value={form.room_id}
                  onChange={event =>
                    updateForm("room_id", event.target.value)
                  }
                >
                  <option value="">Select an available room</option>
                  {rooms
                    .filter(room => room.status === "available")
                    .map(room => (
                      <option key={room.id} value={room.id}>
                        Room {room.room_number} —{" "}
                        {room.category?.name || "Room"} (
                        {money(getRoomRate(room))}/night)
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Check-in Date *
                <input
                  required
                  type="date"
                  value={form.check_in}
                  onChange={event =>
                    updateForm("check_in", event.target.value)
                  }
                />
              </label>

              <label>
                Expected Check-out *
                <input
                  required
                  type="date"
                  min={form.check_in}
                  value={form.expected_check_out}
                  onChange={event =>
                    updateForm("expected_check_out", event.target.value)
                  }
                />
              </label>

              <label>
                Number of Guests *
                <input
                  required
                  type="number"
                  min="1"
                  max="100"
                  value={form.number_of_guests}
                  onChange={event =>
                    updateForm("number_of_guests", event.target.value)
                  }
                />
              </label>

              <div className="booking-price-summary wide">
                <div className="booking-price-summary-heading">
                  <Calculator size={18} />
                  <strong>Automatic Booking Calculation</strong>
                </div>

                <div className="booking-price-line">
                  <span>Configured nightly room rate</span>
                  <strong>
                    {selectedRoom ? money(nightlyRate) : "Select a room"}
                  </strong>
                </div>

                <div className="booking-price-line">
                  <span>
                    <Clock3 size={14} /> Number of nights
                  </span>
                  <strong>{nights}</strong>
                </div>

                <div className="booking-price-total">
                  <span>Estimated Booking Total</span>
                  <strong>{money(bookingTotal)}</strong>
                </div>

                <small>
                  Room prices are configured by the hotel manager.
                  Front desk staff cannot edit the nightly rate.
                </small>
              </div>

              <label className="wide">
                Special Requests
                <textarea
                  rows="3"
                  value={form.special_requests}
                  onChange={event =>
                    updateForm("special_requests", event.target.value)
                  }
                  placeholder="Optional requests or notes"
                />
              </label>
            </div>

            {error && (
              <p className="booking-form-error">{error}</p>
            )}

            <div className="booking-modal-actions">
              <button
                type="button"
                className="booking-cancel"
                onClick={() => setModal(false)}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                className="booking-submit"
                disabled={
                  saving ||
                  !form.guest_id ||
                  !selectedRoom ||
                  nights < 1 ||
                  !guests.length
                }
              >
                {saving ? "Creating..." : "Create Booking"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
