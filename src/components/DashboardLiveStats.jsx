import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BedDouble, Building2, CalendarDays, Wallet, RefreshCw, AlertCircle } from "lucide-react";
import { apiRequest } from "../lib/api";
import "./DashboardLiveStats.css";

const money = value => new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0
}).format(Number(value || 0));

export default function DashboardLiveStats({ hotelId, role }) {
  const isManager = ["owner", "manager", "hotel_owner"].includes(
    String(role || "").toLowerCase()
  );
  const [summary, setSummary] = useState(null);
  const [roomCount, setRoomCount] = useState(null);
  const [bookingCount, setBookingCount] = useState(null);
  const [revenue, setRevenue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStats = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      setError("Hotel workspace is not available.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [roomsResult, bookingsResult] = await Promise.all([
        apiRequest(`/api/rooms?hotel_id=${encodeURIComponent(hotelId)}`),
        apiRequest(`/api/bookings?hotel_id=${encodeURIComponent(hotelId)}`)
      ]);

      const rooms = Array.isArray(roomsResult?.rooms)
        ? roomsResult.rooms
        : Array.isArray(roomsResult) ? roomsResult : [];
      const bookings = Array.isArray(bookingsResult?.bookings)
        ? bookingsResult.bookings
        : Array.isArray(bookingsResult) ? bookingsResult : [];

      setRoomCount({
        total: rooms.length,
        occupied: rooms.filter(room => String(room.status || "").toLowerCase() === "occupied").length
      });
      setBookingCount(
        bookings.filter(item => ["reserved", "checked_in"].includes(String(item.status || "").toLowerCase())).length
      );

      if (isManager) {
        const report = await apiRequest(`/api/reports?hotel_id=${encodeURIComponent(hotelId)}`);
        const reportSummary = report?.summary || {};
        setSummary(reportSummary);
        setRevenue(Number(reportSummary.verified_payment_revenue || 0));
      } else {
        setSummary(null);
        setRevenue(null);
      }
    } catch (err) {
      setError(err?.message || "Unable to load live hotel statistics.");
    } finally {
      setLoading(false);
    }
  }, [hotelId, isManager]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const stats = useMemo(() => [
    {
      title: "Total Rooms",
      value: roomCount?.total ?? "—",
      detail: "Registered room inventory",
      icon: BedDouble
    },
    {
      title: "Occupied Rooms",
      value: roomCount?.occupied ?? "—",
      detail: "Rooms currently occupied",
      icon: Building2
    },
    {
      title: "Active Bookings",
      value: bookingCount ?? "—",
      detail: "Reserved and checked-in bookings",
      icon: CalendarDays
    },
    {
      title: "Verified Revenue",
      value: isManager ? money(revenue) : "Manager only",
      detail: isManager ? "Verified and recorded payments" : "Financial information is restricted",
      icon: Wallet
    }
  ], [roomCount, bookingCount, revenue, isManager]);

  return (
    <div className="hospiq-live-stats-wrap">
      <div className="hospiq-live-stats-toolbar">
        <span>Live workspace figures</span>
        <button type="button" onClick={loadStats} disabled={loading}>
          <RefreshCw size={14} className={loading ? "hospiq-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="hospiq-live-stats-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <section className="dashboard-stats-grid">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <motion.article
              key={stat.title}
              className="dashboard-stat-card"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
              whileHover={{ y: -4 }}
            >
              <div className="dashboard-stat-top">
                <div className={`dashboard-stat-icon stat-icon-${index}`}>
                  <Icon size={21} />
                </div>
              </div>
              <p>{stat.title}</p>
              <h2>{loading ? "..." : stat.value}</h2>
              <span>{stat.detail}</span>
            </motion.article>
          );
        })}
      </section>

      {isManager && summary && (
        <div className="hospiq-live-stats-footnote">
          {Number(summary.pending_payment_count || 0)} payment(s) awaiting verification
          <span>•</span>
          {Number(summary.total_guests || 0)} registered guest(s)
        </div>
      )}
    </div>
  );
}
