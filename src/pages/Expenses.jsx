import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wallet,
  Plus,
  Search,
  ReceiptText,
  TrendingDown,
  CalendarDays,
  X,
  RefreshCw,
  Trash2,
  Filter,
  CheckCircle2,
  AlertCircle,
  Building2
} from "lucide-react";

import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";

import "./Expenses.css";

const categories = [
  "Utilities",
  "Staff Salaries",
  "Food & Beverages",
  "Cleaning & Laundry",
  "Maintenance",
  "Repairs",
  "Transportation",
  "Marketing",
  "Supplies",
  "Internet & Communication",
  "Security",
  "Other"
];

const paymentMethods = [
  "Cash",
  "Bank Transfer",
  "POS",
  "Card",
  "Other"
];

const initialForm = {
  category: "Utilities",
  amount: "",
  expense_date: new Date().toISOString().slice(0, 10),
  vendor: "",
  payment_method: "Cash",
  description: ""
};

function formatMoney(value) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2
  }).format(Number(value) || 0);
}

function formatDate(value) {
  if (!value) return "—";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

export default function Expenses() {
  const { workspaceResponse } = useWorkspace();

  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;

  const hotel =
    workspace?.hotel ||
    workspaceResponse?.hotel ||
    {};

  const hotelId = hotel.id || workspace?.hotel_id;

  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState(initialForm);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("All");

  const loadExpenses = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      setError("Your hotel workspace could not be identified.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const result = await apiRequest(
        `/api/expenses?hotel_id=${encodeURIComponent(hotelId)}`
      );

      setExpenses(
        Array.isArray(result)
          ? result
          : result?.expenses || []
      );
    } catch (err) {
      setError(err.message || "Unable to load expenses.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const filteredExpenses = useMemo(() => {
    const term = search.trim().toLowerCase();

    return expenses.filter((expense) => {
      const matchesSearch =
        !term ||
        [
          expense.category,
          expense.vendor,
          expense.description,
          expense.payment_method
        ].some((value) =>
          String(value || "").toLowerCase().includes(term)
        );

      const matchesCategory =
        categoryFilter === "All" ||
        expense.category === categoryFilter;

      let matchesDate = true;

      if (dateFilter !== "All" && expense.expense_date) {
        const date = new Date(`${expense.expense_date}T00:00:00`);
        const now = new Date();

        if (dateFilter === "This month") {
          matchesDate =
            date.getMonth() === now.getMonth() &&
            date.getFullYear() === now.getFullYear();
        }

        if (dateFilter === "This year") {
          matchesDate = date.getFullYear() === now.getFullYear();
        }
      }

      return matchesSearch && matchesCategory && matchesDate;
    });
  }, [expenses, search, categoryFilter, dateFilter]);

  const totalExpenses = expenses.reduce(
    (total, expense) => total + Number(expense.amount || 0),
    0
  );

  const monthExpenses = expenses
    .filter((expense) => {
      if (!expense.expense_date) return false;

      const date = new Date(`${expense.expense_date}T00:00:00`);
      const now = new Date();

      return (
        date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear()
      );
    })
    .reduce(
      (total, expense) => total + Number(expense.amount || 0),
      0
    );

  const averageExpense = expenses.length
    ? totalExpenses / expenses.length
    : 0;

  function updateForm(field, value) {
    setForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!hotelId) {
      setError("Hotel workspace information is missing.");
      return;
    }

    const amount = Number(form.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid expense amount.");
      return;
    }

    if (!form.expense_date) {
      setError("Select the expense date.");
      return;
    }

    if (!form.description.trim()) {
      setError("Enter a description for this expense.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest("/api/expenses", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          category: form.category,
          amount,
          expense_date: form.expense_date,
          vendor: form.vendor.trim(),
          payment_method: form.payment_method,
          description: form.description.trim()
        }
      });

      setSuccess("Expense recorded successfully.");
      setForm(initialForm);
      setShowModal(false);

      await loadExpenses();
    } catch (err) {
      setError(err.message || "Unable to record expense.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(expense) {
    if (!expense?.id) return;

    const confirmed = window.confirm(
      "Are you sure you want to delete this expense record?"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await apiRequest(
        `/api/expenses/${encodeURIComponent(expense.id)}`,
        {
          method: "DELETE",
          body: { hotel_id: hotelId }
        }
      );

      setSuccess("Expense record deleted.");
      await loadExpenses();
    } catch (err) {
      setError(err.message || "Unable to delete expense.");
    }
  }

  return (
    <div className="expenses-page">

      <div className="expenses-heading">
        <div>
          <span className="expenses-eyebrow">
            HOTEL FINANCIAL MANAGEMENT
          </span>

          <h2>Expenses Management</h2>

          <p>
            Track hotel spending, monitor expenses and keep
            your financial records organised.
          </p>
        </div>

        <div className="expenses-heading-actions">
          <button
            className="expenses-refresh"
            onClick={loadExpenses}
            disabled={loading}
            title="Refresh expenses"
          >
            <RefreshCw
              size={17}
              className={loading ? "expenses-spinning" : ""}
            />
          </button>

          <button
            className="expenses-add-button"
            onClick={() => {
              setError("");
              setSuccess("");
              setShowModal(true);
            }}
          >
            <Plus size={18} />
            Record Expense
          </button>
        </div>
      </div>

      {error && (
        <div className="expenses-alert error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}

      {success && (
        <div className="expenses-alert success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
          <button onClick={() => setSuccess("")}>
            <X size={16} />
          </button>
        </div>
      )}

      <div className="expenses-summary">

        <motion.div
          className="expenses-stat-card primary"
          whileHover={{ y: -4 }}
        >
          <div className="expenses-stat-top">
            <span>Total Recorded Expenses</span>
            <div className="expenses-stat-icon">
              <Wallet size={21} />
            </div>
          </div>

          <h3>{formatMoney(totalExpenses)}</h3>
          <p>All recorded expense entries</p>
        </motion.div>

        <motion.div
          className="expenses-stat-card"
          whileHover={{ y: -4 }}
        >
          <div className="expenses-stat-top">
            <span>This Month</span>
            <div className="expenses-stat-icon gold">
              <CalendarDays size={21} />
            </div>
          </div>

          <h3>{formatMoney(monthExpenses)}</h3>
          <p>Expenses recorded this month</p>
        </motion.div>

        <motion.div
          className="expenses-stat-card"
          whileHover={{ y: -4 }}
        >
          <div className="expenses-stat-top">
            <span>Total Records</span>
            <div className="expenses-stat-icon green">
              <ReceiptText size={21} />
            </div>
          </div>

          <h3>{expenses.length}</h3>
          <p>Recorded expense transactions</p>
        </motion.div>

        <motion.div
          className="expenses-stat-card"
          whileHover={{ y: -4 }}
        >
          <div className="expenses-stat-top">
            <span>Average Expense</span>
            <div className="expenses-stat-icon purple">
              <TrendingDown size={21} />
            </div>
          </div>

          <h3>{formatMoney(averageExpense)}</h3>
          <p>Average amount per record</p>
        </motion.div>

      </div>

      <section className="expenses-panel">

        <div className="expenses-panel-heading">
          <div>
            <span>FINANCIAL RECORDS</span>
            <h3>Expense History</h3>
            <p>View and manage recorded hotel expenses.</p>
          </div>

          <div className="expenses-record-count">
            {filteredExpenses.length} records
          </div>
        </div>

        <div className="expenses-filters">

          <div className="expenses-search">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search expenses, vendor or description..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="expenses-filter-control">
            <Filter size={16} />

            <select
              value={categoryFilter}
              onChange={(event) =>
                setCategoryFilter(event.target.value)
              }
            >
              <option value="All">All categories</option>

              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>

          <div className="expenses-filter-control">
            <CalendarDays size={16} />

            <select
              value={dateFilter}
              onChange={(event) =>
                setDateFilter(event.target.value)
              }
            >
              <option value="All">All dates</option>
              <option value="This month">This month</option>
              <option value="This year">This year</option>
            </select>
          </div>

        </div>

        {loading ? (
          <div className="expenses-loading">
            <div className="expenses-loader" />
            <p>Loading expense records...</p>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="expenses-empty">
            <div className="expenses-empty-icon">
              <ReceiptText size={30} />
            </div>

            <h3>No expenses found</h3>

            <p>
              Your recorded expenses will appear here.
              Start by recording your first hotel expense.
            </p>

            {expenses.length === 0 && (
              <button
                onClick={() => setShowModal(true)}
                className="expenses-add-button"
              >
                <Plus size={17} />
                Record First Expense
              </button>
            )}
          </div>
        ) : (
          <div className="expenses-table-wrap">
            <table className="expenses-table">
              <thead>
                <tr>
                  <th>EXPENSE DETAILS</th>
                  <th>CATEGORY</th>
                  <th>DATE</th>
                  <th>PAYMENT METHOD</th>
                  <th>AMOUNT</th>
                  <th>ACTION</th>
                </tr>
              </thead>

              <tbody>
                {filteredExpenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>
                      <div className="expenses-detail-cell">
                        <div className="expenses-row-icon">
                          <ReceiptText size={17} />
                        </div>

                        <div>
                          <strong>
                            {expense.description || expense.category}
                          </strong>

                          <small>
                            {expense.vendor || "No vendor specified"}
                          </small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <span className="expenses-category">
                        {expense.category}
                      </span>
                    </td>

                    <td>{formatDate(expense.expense_date)}</td>

                    <td>
                      {expense.payment_method || "—"}
                    </td>

                    <td className="expenses-amount">
                      {formatMoney(expense.amount)}
                    </td>

                    <td>
                      <button
                        className="expenses-delete-button"
                        onClick={() => handleDelete(expense)}
                        title="Delete expense"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </section>

      <div className="expenses-footer-note">
        <Building2 size={17} />

        <span>
          Expense records belong to your hotel workspace.
          Access and modifications are controlled by HOSPIQ permissions.
        </span>
      </div>

      <AnimatePresence>
        {showModal && (
          <motion.div
            className="expenses-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !saving) {
                setShowModal(false);
              }
            }}
          >
            <motion.div
              className="expenses-modal"
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
            >

              <div className="expenses-modal-heading">
                <div>
                  <span>FINANCIAL RECORDS</span>
                  <h3>Record New Expense</h3>
                  <p>
                    Enter the details of this hotel expense.
                  </p>
                </div>

                <button
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                  aria-label="Close modal"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                className="expenses-form"
                onSubmit={handleSubmit}
              >

                <div className="expenses-form-grid">

                  <label>
                    Expense Category
                    <select
                      value={form.category}
                      onChange={(event) =>
                        updateForm("category", event.target.value)
                      }
                    >
                      {categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Amount (₦)
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder="e.g. 25000"
                      value={form.amount}
                      onChange={(event) =>
                        updateForm("amount", event.target.value)
                      }
                      required
                    />
                  </label>

                  <label>
                    Expense Date
                    <input
                      type="date"
                      value={form.expense_date}
                      onChange={(event) =>
                        updateForm("expense_date", event.target.value)
                      }
                      required
                    />
                  </label>

                  <label>
                    Payment Method
                    <select
                      value={form.payment_method}
                      onChange={(event) =>
                        updateForm("payment_method", event.target.value)
                      }
                    >
                      {paymentMethods.map((method) => (
                        <option key={method} value={method}>
                          {method}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="full">
                    Vendor / Recipient
                    <input
                      type="text"
                      placeholder="Enter vendor or recipient name"
                      value={form.vendor}
                      onChange={(event) =>
                        updateForm("vendor", event.target.value)
                      }
                      maxLength={120}
                    />
                  </label>

                  <label className="full">
                    Description
                    <textarea
                      placeholder="Describe what the hotel expense was for..."
                      value={form.description}
                      onChange={(event) =>
                        updateForm("description", event.target.value)
                      }
                      rows={4}
                      maxLength={1000}
                      required
                    />
                  </label>

                </div>

                <div className="expenses-form-actions">
                  <button
                    type="button"
                    className="expenses-cancel-button"
                    onClick={() => setShowModal(false)}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="expenses-add-button"
                    disabled={saving}
                  >
                    {saving ? (
                      <>
                        <span className="expenses-button-spinner" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Plus size={17} />
                        Save Expense
                      </>
                    )}
                  </button>
                </div>

              </form>

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
