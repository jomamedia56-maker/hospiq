
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Users, UserPlus, Search, BriefcaseBusiness,
  ShieldCheck, Clock3, UserCheck, UserX,
  Filter, Mail, Phone, Building2, X,
  ArrowUpRight, Sparkles, LockKeyhole
} from "lucide-react";

import "./Staff.css";

const DEPARTMENTS = [
  "Front Desk",
  "Housekeeping",
  "Management",
  "Security",
  "Food & Beverage",
  "Maintenance",
  "Accounts",
  "Other"
];

const ROLES = [
  "Hotel Manager",
  "Administrator",
  "Receptionist",
  "Housekeeper",
  "Accountant",
  "Security Officer",
  "Maintenance Staff",
  "Other"
];

export default function Staff() {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("all");
  const [showInfo, setShowInfo] = useState(false);

  // Staff records will be loaded from the staff API
  // when the backend integration is implemented.
  const staff = [];

  const filteredStaff = useMemo(() => {
    const query = search.trim().toLowerCase();

    return staff.filter(person => {
      const matchesSearch =
        !query ||
        person.name?.toLowerCase().includes(query) ||
        person.email?.toLowerCase().includes(query) ||
        person.role?.toLowerCase().includes(query);

      const matchesDepartment =
        department === "all" ||
        person.department === department;

      return matchesSearch && matchesDepartment;
    });
  }, [staff, search, department]);

  const stats = [
    {
      label: "Total Staff",
      value: "—",
      note: "Registered employees",
      icon: Users,
      color: "blue"
    },
    {
      label: "Active Staff",
      value: "—",
      note: "Currently working",
      icon: UserCheck,
      color: "green"
    },
    {
      label: "Departments",
      value: "—",
      note: "Organised teams",
      icon: Building2,
      color: "purple"
    },
    {
      label: "Pending Invites",
      value: "—",
      note: "Awaiting activation",
      icon: Clock3,
      color: "orange"
    }
  ];

  return (
    <div className="staff-page">

      <motion.header
        className="staff-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="staff-eyebrow">
            HOTEL OPERATIONS / HUMAN RESOURCES
          </span>
          <h1>Staff Management</h1>
          <p>
            Organise your hotel team, responsibilities and workforce.
          </p>
        </div>

        <button
          className="staff-add-button"
          onClick={() => setShowInfo(true)}
        >
          <UserPlus size={17} />
          Add Staff
        </button>
      </motion.header>

      <section className="staff-banner">
        <div className="staff-banner-content">
          <span>YOUR TEAM. YOUR OPERATIONS.</span>
          <h2>Great hospitality starts with <strong>great people.</strong></h2>
          <p>
            Keep your workforce organised and every department connected.
          </p>
          <div className="staff-banner-tag">
            <Sparkles size={15} />
            PEOPLE POWERING HOSPITALITY
          </div>
        </div>

        <div className="staff-banner-art">
          <div className="staff-art-circle">
            <Users size={57} strokeWidth={1.2} />
          </div>
          <div className="staff-art-orbit orbit-one" />
          <div className="staff-art-orbit orbit-two" />
        </div>
      </section>

      <section className="staff-stats">
        {stats.map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.article
              key={item.label}
              className="staff-stat-card"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
              whileHover={{ y: -4 }}
            >
              <div className={`staff-stat-icon ${item.color}`}>
                <Icon size={21} />
              </div>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
              <small>{item.note}</small>
            </motion.article>
          );
        })}
      </section>

      <section className="staff-directory">
        <div className="staff-section-heading">
          <div>
            <span className="staff-section-label">WORKFORCE DIRECTORY</span>
            <h2>Hotel Team</h2>
            <p>View and organise your registered hotel employees.</p>
          </div>

          <span className="staff-count">
            {filteredStaff.length} members
          </span>
        </div>

        <div className="staff-toolbar">
          <div className="staff-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Search by name, email or role..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="staff-filter">
            <Filter size={16} />
            <select
              value={department}
              onChange={e => setDepartment(e.target.value)}
            >
              <option value="all">All Departments</option>
              {DEPARTMENTS.map(item => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredStaff.length === 0 ? (
          <div className="staff-empty">
            <div className="staff-empty-icon">
              <Users size={34} />
            </div>

            <h3>
              {search || department !== "all"
                ? "No matching staff members"
                : "Your team directory is waiting"}
            </h3>

            <p>
              {search || department !== "all"
                ? "Try another search term or department."
                : "Once staff management is connected, your employees and their information will appear here."}
            </p>

            {!search && department === "all" && (
              <button
                className="staff-empty-button"
                onClick={() => setShowInfo(true)}
              >
                <UserPlus size={16} />
                Staff setup information
              </button>
            )}
          </div>
        ) : (
          <div className="staff-table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>EMPLOYEE</th>
                  <th>ROLE</th>
                  <th>DEPARTMENT</th>
                  <th>CONTACT</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map(person => (
                  <tr key={person.id}>
                    <td>{person.name}</td>
                    <td>{person.role}</td>
                    <td>{person.department}</td>
                    <td>{person.email}</td>
                    <td>{person.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="staff-departments">
        <div className="staff-section-heading">
          <div>
            <span className="staff-section-label">TEAM STRUCTURE</span>
            <h2>Hotel Departments</h2>
            <p>Organise employees according to their responsibilities.</p>
          </div>
        </div>

        <div className="staff-department-grid">
          {[
            {
              name: "Front Desk",
              description: "Guest reception and enquiries",
              icon: BriefcaseBusiness
            },
            {
              name: "Housekeeping",
              description: "Room cleaning and preparation",
              icon: ShieldCheck
            },
            {
              name: "Management",
              description: "Hotel administration and supervision",
              icon: Building2
            },
            {
              name: "Security",
              description: "Safety and property protection",
              icon: LockKeyhole
            },
            {
              name: "Food & Beverage",
              description: "Restaurant and hospitality service",
              icon: Users
            },
            {
              name: "Maintenance",
              description: "Facilities and technical support",
              icon: BriefcaseBusiness
            },
            {
              name: "Accounts",
              description: "Financial records and reporting",
              icon: UserCheck
            },
            {
              name: "Other",
              description: "Additional hotel responsibilities",
              icon: Users
            }
          ].map((item, index) => {
            const Icon = item.icon;

            return (
              <motion.article
                className="staff-department-card"
                key={item.name}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                whileHover={{ y: -3 }}
              >
                <div className="staff-department-icon">
                  <Icon size={20} />
                </div>

                <div>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  <small>Staff records pending</small>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section className="staff-security-note">
        <div className="staff-security-icon">
          <LockKeyhole size={22} />
        </div>
        <div>
          <h3>Staff access and permissions</h3>
          <p>
            Staff accounts will have controlled access based on assigned
            roles. Sensitive hotel operations will be restricted to
            authorised users.
          </p>
        </div>
      </section>

      <AnimatePresence>
        {showInfo && (
          <motion.div
            className="staff-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowInfo(false)}
          >
            <motion.div
              className="staff-modal"
              initial={{ opacity: 0, y: 20, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: .97 }}
              onClick={e => e.stopPropagation()}
            >
              <button
                className="staff-modal-close"
                onClick={() => setShowInfo(false)}
              >
                <X size={19} />
              </button>

              <div className="staff-modal-icon">
                <UserPlus size={25} />
              </div>

              <span className="staff-section-label">
                STAFF MANAGEMENT
              </span>

              <h2>Staff registration is coming soon.</h2>

              <p>
                The staff database and secure employee account system
                still need to be connected.
              </p>

              <div className="staff-modal-list">
                <div><UserCheck size={16} /> Employee profiles</div>
                <div><BriefcaseBusiness size={16} /> Roles and departments</div>
                <div><Mail size={16} /> Staff contact information</div>
                <div><ShieldCheck size={16} /> Permissions and access control</div>
                <div><Phone size={16} /> Employee contact details</div>
              </div>

              <button
                className="staff-modal-action"
                onClick={() => setShowInfo(false)}
              >
                Understood
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="staff-footer">
        <span>HOSPIQ HUMAN RESOURCE MANAGEMENT</span>
        <span>Powered by JOMA’S MEDIA</span>
      </footer>
    </div>
  );
}
