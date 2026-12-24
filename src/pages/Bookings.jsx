
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CalendarCheck,
  Clock3,
  Users,
  Search,
  Plus,
  SlidersHorizontal,
  BedDouble,
  ArrowUpRight,
  CircleAlert,
  CalendarX,
  ChevronDown
} from "lucide-react";
import "./Bookings.css";

const filters = ["All Bookings", "Confirmed", "Pending", "Checked In", "Checked Out", "Cancelled"];

export default function Bookings() {
  const [activeFilter, setActiveFilter] = useState("All Bookings");
  const [search, setSearch] = useState("");

  const stats = [
    {
      label: "Total Bookings",
      value: "—",
      note: "Booking records",
      icon: CalendarDays,
      color: "blue"
    },
    {
      label: "Confirmed",
      value: "—",
      note: "Confirmed reservations",
      icon: CalendarCheck,
      color: "green"
    },
    {
      label: "Pending",
      value: "—",
      note: "Awaiting confirmation",
      icon: Clock3,
      color: "orange"
    },
    {
      label: "Total Guests",
      value: "—",
      note: "Guests with reservations",
      icon: Users,
      color: "purple"
    }
  ];

  const filteredBookings = useMemo(() => {
    return [];
  }, [activeFilter, search]);

  return (
    <div className="bookings-page">
      <div className="bookings-heading">
        <div>
          <div className="bookings-eyebrow">
            HOTEL OPERATIONS
          </div>

          <h1>Bookings & Reservations</h1>

          <p>
            Manage reservations, guest arrivals and room availability
            from one place.
          </p>
        </div>

        <button
          type="button"
          className="booking-create-button"
          disabled
          title="Booking backend is not connected yet"
        >
          <Plus size={18} />
          New Booking
        </button>
      </div>

      <div className="booking-setup-notice">
        <div className="booking-notice-icon">
          <CircleAlert size={20} />
        </div>

        <div>
          <strong>Booking system setup pending</strong>
          <p>
            The booking database and secure API are not connected yet.
            Reservation creation and updates will become available
            after the backend integration.
          </p>
        </div>
      </div>

      <div className="booking-stats-grid">
        {stats.map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.div
              className="booking-stat-card"
              key={item.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
            >
              <div className="booking-stat-top">
                <span>{item.label}</span>
                <div className={`booking-stat-icon ${item.color}`}>
                  <Icon size={19} />
                </div>
              </div>

              <h2>{item.value}</h2>
              <p>{item.note}</p>
            </motion.div>
          );
        })}
      </div>

      <section className="booking-overview-card">
        <div className="booking-section-heading">
          <div>
            <h2>Reservation Overview</h2>
            <p>Monitor your hotel's booking activity.</p>
          </div>

          <button
            type="button"
            className="booking-period-button"
            disabled
          >
            <CalendarDays size={16} />
            This Month
            <ChevronDown size={15} />
          </button>
        </div>

        <div className="booking-overview-placeholder">
          <div className="booking-calendar-art">
            <CalendarDays size={34} />
          </div>
          <strong>Reservation analytics will appear here</strong>
          <p>
            Booking trends, occupancy forecasts and reservation
            performance will be displayed once booking records
            are connected.
          </p>
        </div>
      </section>

      <section className="booking-list-card">
        <div className="booking-section-heading booking-list-heading">
          <div>
            <h2>All Reservations</h2>
            <p>View and manage guest reservations.</p>
          </div>

          <button
            type="button"
            className="booking-filter-button"
            disabled
          >
            <SlidersHorizontal size={16} />
            Filters
          </button>
        </div>

        <div className="booking-toolbar">
          <div className="booking-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search guest or booking reference..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="booking-filter-scroll">
            {filters.map(filter => (
              <button
                type="button"
                key={filter}
                className={
                  activeFilter === filter
                    ? "booking-filter-chip active"
                    : "booking-filter-chip"
                }
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {filteredBookings.length === 0 ? (
          <div className="booking-empty-state">
            <div className="booking-empty-icon">
              <CalendarX size={34} />
            </div>

            <h3>No reservations to display</h3>

            <p>
              Your reservation records will appear here after the
              booking database and API have been implemented.
            </p>

            <div className="booking-empty-info">
              <BedDouble size={17} />
              Room information will be linked to reservations.
            </div>
          </div>
        ) : null}
      </section>

      <div className="booking-bottom-note">
        <ArrowUpRight size={15} />
        <span>
          HOSPIQ Reservations · Backend integration pending
        </span>
      </div>
    </div>
  );
}
