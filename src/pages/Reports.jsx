
import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  TrendingUp,
  Wallet,
  BedDouble,
  Users,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  PieChart,
  Receipt,
  ArrowUpRight,
  Clock,
  CircleHelp,
  X
} from "lucide-react";
import "./Reports.css";

const Reports = () => {
  const [period, setPeriod] = useState("this_month");
  const [activeReport, setActiveReport] = useState(null);

  const reports = [
    {
      title: "Revenue Report",
      description: "Room revenue, payments and income performance.",
      icon: Wallet,
      category: "FINANCIAL"
    },
    {
      title: "Occupancy Report",
      description: "Room occupancy, availability and utilisation.",
      icon: BedDouble,
      category: "ROOMS"
    },
    {
      title: "Booking Report",
      description: "Reservations, cancellations and booking trends.",
      icon: CalendarDays,
      category: "RESERVATIONS"
    },
    {
      title: "Guest Report",
      description: "Guest activity, visit history and guest trends.",
      icon: Users,
      category: "GUESTS"
    },
    {
      title: "Expense Report",
      description: "Operating expenses and expenditure breakdown.",
      icon: Receipt,
      category: "FINANCIAL"
    },
    {
      title: "Performance Report",
      description: "Overall hotel performance and operational insights.",
      icon: TrendingUp,
      category: "PERFORMANCE"
    }
  ];

  const stats = [
    {
      label: "Total Revenue",
      value: "—",
      icon: Wallet,
      color: "blue"
    },
    {
      label: "Occupancy Rate",
      value: "—",
      icon: BedDouble,
      color: "green"
    },
    {
      label: "Total Bookings",
      value: "—",
      icon: CalendarDays,
      color: "gold"
    },
    {
      label: "Total Expenses",
      value: "—",
      icon: Receipt,
      color: "purple"
    }
  ];

  const selectedReport = reports.find(
    (report) => report.title === activeReport
  );

  return (
    <div className="reports-page">
      <motion.div
        className="reports-header"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <div className="reports-eyebrow">
            <span className="reports-pulse" />
            BUSINESS INTELLIGENCE
          </div>

          <h1>Reports & Analytics</h1>

          <p>
            Understand your hotel's performance through organised reports
            and business insights.
          </p>
        </div>

        <div className="reports-header-icon">
          <BarChart3 size={25} />
        </div>
      </motion.div>

      <div className="reports-notice">
        <div className="reports-notice-icon">
          <CircleHelp size={19} />
        </div>

        <div>
          <strong>Analytics integration pending</strong>
          <p>
            Live reports will become available when bookings, payments,
            expenses, guests and room activity are connected to the reporting
            system.
          </p>
        </div>
      </div>

      <div className="reports-toolbar">
        <div>
          <h2>Performance Overview</h2>
          <p>Summary of your hotel's operational performance.</p>
        </div>

        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          aria-label="Report period"
        >
          <option value="today">Today</option>
          <option value="this_week">This Week</option>
          <option value="this_month">This Month</option>
          <option value="last_month">Last Month</option>
          <option value="this_year">This Year</option>
          <option value="custom">Custom Period</option>
        </select>
      </div>

      <section className="reports-stats-grid">
        {stats.map((stat, index) => {
          const Icon = stat.icon;

          return (
            <motion.div
              className="reports-stat-card"
              key={stat.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.08 }}
            >
              <div className={`reports-stat-icon ${stat.color}`}>
                <Icon size={21} />
              </div>

              <div className="reports-stat-content">
                <span>{stat.label}</span>
                <strong>{stat.value}</strong>
                <small>Awaiting report data</small>
              </div>
            </motion.div>
          );
        })}
      </section>

      <section className="reports-chart-grid">
        <div className="reports-chart-card">
          <div className="reports-card-heading">
            <div>
              <h3>Revenue Overview</h3>
              <p>Income performance over time</p>
            </div>

            <TrendingUp size={19} />
          </div>

          <div className="reports-chart-empty">
            <div className="reports-chart-illustration">
              <BarChart3 size={35} />
            </div>

            <strong>No revenue data available</strong>

            <p>
              Revenue analytics will appear here after payment records are
              connected.
            </p>
          </div>
        </div>

        <div className="reports-chart-card">
          <div className="reports-card-heading">
            <div>
              <h3>Occupancy Overview</h3>
              <p>Room utilisation performance</p>
            </div>

            <PieChart size={19} />
          </div>

          <div className="reports-chart-empty">
            <div className="reports-chart-illustration green">
              <PieChart size={35} />
            </div>

            <strong>No occupancy data available</strong>

            <p>
              Occupancy insights will appear here when booking and room
              records are connected.
            </p>
          </div>
        </div>
      </section>

      <section className="reports-section">
        <div className="reports-section-heading">
          <div>
            <h2>Available Reports</h2>
            <p>Explore the different reporting categories.</p>
          </div>

          <span>6 REPORT TYPES</span>
        </div>

        <div className="reports-list-grid">
          {reports.map((report, index) => {
            const Icon = report.icon;

            return (
              <motion.button
                type="button"
                className="reports-report-card"
                key={report.title}
                onClick={() => setActiveReport(report.title)}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.98 }}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.06 }}
              >
                <div className="reports-report-top">
                  <div className="reports-report-icon">
                    <Icon size={22} />
                  </div>

                  <ArrowUpRight size={18} />
                </div>

                <span className="reports-category">
                  {report.category}
                </span>

                <h3>{report.title}</h3>

                <p>{report.description}</p>

                <div className="reports-report-footer">
                  <Clock size={13} />
                  <span>Integration pending</span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      <section className="reports-export-section">
        <div className="reports-export-heading">
          <div className="reports-export-icon">
            <Download size={22} />
          </div>

          <div>
            <h2>Export Centre</h2>
            <p>
              Download professional business reports for your records.
            </p>
          </div>
        </div>

        <div className="reports-export-options">
          <div className="reports-export-item">
            <FileSpreadsheet size={22} />
            <div>
              <strong>Excel Spreadsheet</strong>
              <span>Export reports in spreadsheet format.</span>
            </div>
            <span className="reports-coming-soon">COMING SOON</span>
          </div>

          <div className="reports-export-item">
            <FileText size={22} />
            <div>
              <strong>PDF Document</strong>
              <span>Generate printable business reports.</span>
            </div>
            <span className="reports-coming-soon">COMING SOON</span>
          </div>
        </div>
      </section>

      <div className="reports-footer-note">
        <BarChart3 size={17} />
        <span>
          HOSPIQ Analytics · Accurate reporting requires connected operational
          records.
        </span>
      </div>

      {activeReport && selectedReport && (
        <div
          className="reports-modal-overlay"
          onClick={() => setActiveReport(null)}
        >
          <motion.div
            className="reports-modal"
            initial={{ opacity: 0, scale: 0.94, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="reports-modal-close"
              onClick={() => setActiveReport(null)}
            >
              <X size={20} />
            </button>

            <div className="reports-modal-icon">
              <selectedReport.icon size={25} />
            </div>

            <span className="reports-modal-category">
              {selectedReport.category}
            </span>

            <h2>{selectedReport.title}</h2>

            <p>{selectedReport.description}</p>

            <div className="reports-modal-notice">
              This report is not yet connected to live hotel records.
              It will become available after the required backend
              integration is completed.
            </div>

            <button
              type="button"
              className="reports-modal-button"
              onClick={() => setActiveReport(null)}
            >
              Close
            </button>
          </motion.div>
        </div>
      )}
    </div>
  );
};

export default Reports;
