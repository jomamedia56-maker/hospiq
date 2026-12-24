
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Users,
  UserRound,
  UserCheck,
  Search,
  Plus,
  Mail,
  Phone,
  MapPin,
  CalendarDays,
  ArrowUpRight,
  UserRoundSearch,
  SlidersHorizontal,
  ChevronDown
} from "lucide-react";
import "./Guests.css";

const guestFilters = ["All Guests", "Returning Guests", "New Guests"];

export default function Guests() {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("All Guests");

  const stats = [
    {
      label: "Total Guests",
      value: "—",
      note: "Registered guest profiles",
      icon: Users,
      color: "blue"
    },
    {
      label: "Returning Guests",
      value: "—",
      note: "Guests with previous stays",
      icon: UserCheck,
      color: "green"
    },
    {
      label: "New Guests",
      value: "—",
      note: "First-time visitors",
      icon: UserRound,
      color: "purple"
    },
    {
      label: "Guest Activity",
      value: "—",
      note: "Recorded guest visits",
      icon: CalendarDays,
      color: "orange"
    }
  ];

  const guests = useMemo(() => [], [search, activeFilter]);

  return (
    <div className="guests-page">
      <div className="guests-heading">
        <div>
          <div className="guests-eyebrow">HOTEL OPERATIONS</div>
          <h1>Guests Management</h1>
          <p>
            Keep guest information organised and make every stay
            feel more personal.
          </p>
        </div>

        <button
          type="button"
          className="guest-add-button"
          disabled
          title="Guest database is not connected yet"
        >
          <Plus size={18} />
          Add Guest
        </button>
      </div>

      <div className="guest-setup-notice">
        <div className="guest-notice-symbol">
          <UserRoundSearch size={20} />
        </div>
        <div>
          <strong>Guest database setup pending</strong>
          <p>
            Guest profiles, contact records and visit history will
            become available after the secure guest database and
            backend are connected.
          </p>
        </div>
      </div>

      <div className="guest-stats-grid">
        {stats.map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.div
              key={item.label}
              className="guest-stat-card"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
            >
              <div className="guest-stat-top">
                <span>{item.label}</span>
                <div className={`guest-stat-icon ${item.color}`}>
                  <Icon size={19} />
                </div>
              </div>
              <h2>{item.value}</h2>
              <p>{item.note}</p>
            </motion.div>
          );
        })}
      </div>

      <section className="guest-directory-card">
        <div className="guest-section-heading">
          <div>
            <h2>Guest Directory</h2>
            <p>All registered hotel guests in one place.</p>
          </div>

          <button
            type="button"
            className="guest-export-button"
            disabled
          >
            <SlidersHorizontal size={16} />
            Manage
            <ChevronDown size={14} />
          </button>
        </div>

        <div className="guest-toolbar">
          <div className="guest-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search guest name, email or phone..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="guest-filter-list">
            {guestFilters.map(filter => (
              <button
                type="button"
                key={filter}
                className={
                  activeFilter === filter
                    ? "guest-filter-chip active"
                    : "guest-filter-chip"
                }
                onClick={() => setActiveFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {guests.length === 0 && (
          <div className="guest-empty-state">
            <div className="guest-empty-icon">
              <Users size={35} />
            </div>
            <h3>No guest records available</h3>
            <p>
              Guest profiles will appear here when the guest
              management database is connected.
            </p>
            <div className="guest-empty-features">
              <span><UserRound size={15} /> Guest profiles</span>
              <span><Phone size={15} /> Contact details</span>
              <span><CalendarDays size={15} /> Stay history</span>
            </div>
          </div>
        )}
      </section>

      <section className="guest-information-grid">
        <div className="guest-information-card">
          <div className="guest-info-icon blue">
            <Mail size={19} />
          </div>
          <h3>Guest Contact Records</h3>
          <p>
            Keep email addresses and phone numbers organised
            for easier communication.
          </p>
        </div>

        <div className="guest-information-card">
          <div className="guest-info-icon gold">
            <MapPin size={19} />
          </div>
          <h3>Guest Details</h3>
          <p>
            Store relevant guest profile information and
            preferences securely.
          </p>
        </div>

        <div className="guest-information-card">
          <div className="guest-info-icon green">
            <CalendarDays size={19} />
          </div>
          <h3>Visit History</h3>
          <p>
            Review previous stays and recognise returning guests.
          </p>
        </div>
      </section>

      <div className="guest-bottom-note">
        <ArrowUpRight size={15} />
        <span>HOSPIQ Guest Management · Backend integration pending</span>
      </div>
    </div>
  );
}
