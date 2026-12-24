
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Wallet, CreditCard, Banknote, TrendingUp, TrendingDown,
  Search, Receipt, ArrowDownLeft, ArrowUpRight,
  CalendarDays, Filter, Plus, X, ShieldCheck,
  Utensils, Zap, Wrench, Users, Building2,
  ClipboardList, Clock3, Sparkles
} from "lucide-react";

import "./Payments.css";

const EXPENSE_CATEGORIES = [
  { name: "Food & Beverages", icon: Utensils },
  { name: "Utilities", icon: Zap },
  { name: "Maintenance", icon: Wrench },
  { name: "Staff Expenses", icon: Users },
  { name: "Operations", icon: Building2 },
  { name: "Other Expenses", icon: ClipboardList }
];

export default function Payments() {
  const [activeTab, setActiveTab] = useState("transactions");
  const [search, setSearch] = useState("");
  const [showInfo, setShowInfo] = useState(false);

  // Transaction and expense records will be loaded
  // from the financial API after backend implementation.
  const transactions = [];
  const expenses = [];

  const filteredTransactions = useMemo(() => {
    const query = search.trim().toLowerCase();

    return transactions.filter(item =>
      item.reference?.toLowerCase().includes(query) ||
      item.description?.toLowerCase().includes(query) ||
      item.customer?.toLowerCase().includes(query)
    );
  }, [transactions, search]);

  const filteredExpenses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return expenses.filter(item =>
      item.description?.toLowerCase().includes(query) ||
      item.category?.toLowerCase().includes(query) ||
      item.reference?.toLowerCase().includes(query)
    );
  }, [expenses, search]);

  const stats = [
    {
      label: "Total Revenue",
      value: "—",
      note: "All recorded payments",
      icon: TrendingUp,
      color: "green"
    },
    {
      label: "Total Expenses",
      value: "—",
      note: "Recorded hotel expenses",
      icon: TrendingDown,
      color: "orange"
    },
    {
      label: "Net Income",
      value: "—",
      note: "Revenue minus expenses",
      icon: Wallet,
      color: "blue"
    },
    {
      label: "Transactions",
      value: "—",
      note: "Recorded financial activity",
      icon: Receipt,
      color: "purple"
    }
  ];

  return (
    <div className="pay-page">

      <motion.header
        className="pay-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="pay-eyebrow">
            HOTEL OPERATIONS / FINANCE
          </span>
          <h1>Payments & Expenses</h1>
          <p>
            Monitor hotel revenue, payments and operational spending.
          </p>
        </div>

        <button
          className="pay-add-button"
          onClick={() => setShowInfo(true)}
        >
          <Plus size={17} />
          Add Expense
        </button>
      </motion.header>

      <section className="pay-banner">
        <div className="pay-banner-content">
          <span>FINANCIAL CONTROL CENTRE</span>
          <h2>Every transaction deserves <strong>attention.</strong></h2>
          <p>
            Keep your hotel's financial activities organised and transparent.
          </p>

          <div className="pay-banner-tag">
            <ShieldCheck size={15} />
            FINANCIAL VISIBILITY & CONTROL
          </div>
        </div>

        <div className="pay-banner-art">
          <div className="pay-art-circle">
            <Wallet size={54} strokeWidth={1.2} />
          </div>
          <span>HOSPIQ FINANCE</span>
        </div>
      </section>

      <section className="pay-stats">
        {stats.map((item, index) => {
          const Icon = item.icon;

          return (
            <motion.article
              className="pay-stat-card"
              key={item.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * .07 }}
              whileHover={{ y: -4 }}
            >
              <div className={`pay-stat-icon ${item.color}`}>
                <Icon size={21} />
              </div>

              <span>{item.label}</span>
              <strong>{item.value}</strong>
              <small>{item.note}</small>
            </motion.article>
          );
        })}
      </section>

      <section className="pay-overview">
        <div className="pay-section-heading">
          <div>
            <span className="pay-section-label">FINANCIAL SNAPSHOT</span>
            <h2>Income & Expenditure</h2>
            <p>Your hotel's overall financial position.</p>
          </div>

          <span className="pay-period">
            <CalendarDays size={14} />
            All time
          </span>
        </div>

        <div className="pay-income-grid">
          <div className="pay-income-card revenue">
            <div className="pay-income-top">
              <div className="pay-income-icon">
                <ArrowDownLeft size={19} />
              </div>
              <span>INCOME</span>
            </div>

            <strong>—</strong>
            <p>Revenue from recorded hotel payments</p>
          </div>

          <div className="pay-income-card expenditure">
            <div className="pay-income-top">
              <div className="pay-income-icon">
                <ArrowUpRight size={19} />
              </div>
              <span>EXPENDITURE</span>
            </div>

            <strong>—</strong>
            <p>Expenses recorded by your hotel</p>
          </div>

          <div className="pay-income-card balance">
            <div className="pay-income-top">
              <div className="pay-income-icon">
                <Wallet size={19} />
              </div>
              <span>NET POSITION</span>
            </div>

            <strong>—</strong>
            <p>Income after recorded expenses</p>
          </div>
        </div>

        <div className="pay-chart-placeholder">
          <div className="pay-chart-icon">
            <TrendingUp size={25} />
          </div>
          <h3>Financial analytics coming soon</h3>
          <p>
            Revenue trends, expense breakdowns and financial performance
            charts will appear here when transaction records are connected.
          </p>
        </div>
      </section>

      <section className="pay-records">
        <div className="pay-section-heading">
          <div>
            <span className="pay-section-label">FINANCIAL RECORDS</span>
            <h2>Transactions & Expenses</h2>
            <p>Review your hotel's financial activities.</p>
          </div>
        </div>

        <div className="pay-tabs">
          <button
            className={activeTab === "transactions" ? "active" : ""}
            onClick={() => {
              setActiveTab("transactions");
              setSearch("");
            }}
          >
            <CreditCard size={16} />
            Transactions
          </button>

          <button
            className={activeTab === "expenses" ? "active" : ""}
            onClick={() => {
              setActiveTab("expenses");
              setSearch("");
            }}
          >
            <Receipt size={16} />
            Expenses
          </button>
        </div>

        <div className="pay-toolbar">
          <div className="pay-search">
            <Search size={17} />
            <input
              type="search"
              placeholder={
                activeTab === "transactions"
                  ? "Search transactions..."
                  : "Search expenses..."
              }
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          <div className="pay-filter-label">
            <Filter size={15} />
            <span>All records</span>
          </div>
        </div>

        {activeTab === "transactions" ? (
          filteredTransactions.length === 0 ? (
            <div className="pay-empty">
              <div className="pay-empty-icon">
                <CreditCard size={32} />
              </div>
              <h3>No transactions available</h3>
              <p>
                Hotel payment records will appear here once the payment
                and booking systems are connected.
              </p>
            </div>
          ) : (
            <div className="pay-table-wrap">
              <table className="pay-table">
                <thead>
                  <tr>
                    <th>REFERENCE</th>
                    <th>DESCRIPTION</th>
                    <th>DATE</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map(item => (
                    <tr key={item.id}>
                      <td>{item.reference}</td>
                      <td>{item.description}</td>
                      <td>{item.date}</td>
                      <td>{item.amount}</td>
                      <td>{item.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          filteredExpenses.length === 0 ? (
            <div className="pay-empty">
              <div className="pay-empty-icon">
                <Receipt size={32} />
              </div>
              <h3>No expense records available</h3>
              <p>
                Expenses recorded by authorised hotel users will appear here
                once the financial backend is connected.
              </p>
              <button
                className="pay-empty-button"
                onClick={() => setShowInfo(true)}
              >
                <Plus size={15} />
                Expense setup information
              </button>
            </div>
          ) : (
            <div className="pay-table-wrap">
              <table className="pay-table">
                <thead>
                  <tr>
                    <th>DESCRIPTION</th>
                    <th>CATEGORY</th>
                    <th>DATE</th>
                    <th>AMOUNT</th>
                    <th>STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredExpenses.map(item => (
                    <tr key={item.id}>
                      <td>{item.description}</td>
                      <td>{item.category}</td>
                      <td>{item.date}</td>
                      <td>{item.amount}</td>
                      <td>{item.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>

      <section className="pay-categories">
        <div className="pay-section-heading">
          <div>
            <span className="pay-section-label">EXPENSE ORGANISATION</span>
            <h2>Expense Categories</h2>
            <p>Suggested categories for tracking hotel expenditure.</p>
          </div>
        </div>

        <div className="pay-category-grid">
          {EXPENSE_CATEGORIES.map((item, index) => {
            const Icon = item.icon;

            return (
              <motion.article
                className="pay-category-card"
                key={item.name}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * .05 }}
                whileHover={{ y: -3 }}
              >
                <div className="pay-category-icon">
                  <Icon size={20} />
                </div>

                <div>
                  <h3>{item.name}</h3>
                  <small>Expense tracking pending</small>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      <section className="pay-methods">
        <div className="pay-section-heading">
          <div>
            <span className="pay-section-label">PAYMENT MANAGEMENT</span>
            <h2>Payment Methods</h2>
            <p>Payment channels to support hotel collections.</p>
          </div>
        </div>

        <div className="pay-method-grid">
          <article className="pay-method-card">
            <div className="pay-method-icon">
              <Banknote size={22} />
            </div>
            <div>
              <h3>Cash Payments</h3>
              <p>Record cash collections from guests.</p>
              <span>Integration pending</span>
            </div>
          </article>

          <article className="pay-method-card">
            <div className="pay-method-icon">
              <CreditCard size={22} />
            </div>
            <div>
              <h3>Card Payments</h3>
              <p>Track card-based hotel payments.</p>
              <span>Integration pending</span>
            </div>
          </article>

          <article className="pay-method-card">
            <div className="pay-method-icon">
              <ArrowDownLeft size={22} />
            </div>
            <div>
              <h3>Bank Transfers</h3>
              <p>Track verified bank transfer payments.</p>
              <span>Integration pending</span>
            </div>
          </article>
        </div>
      </section>

      <section className="pay-security">
        <div className="pay-security-icon">
          <ShieldCheck size={22} />
        </div>
        <div>
          <h3>Financial records and accountability</h3>
          <p>
            Financial records should be protected by role-based permissions.
            Payment verification, expense approval and financial activity
            history will be handled by the backend.
          </p>
        </div>
      </section>

      <AnimatePresence>
        {showInfo && (
          <motion.div
            className="pay-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowInfo(false)}
          >
            <motion.div
              className="pay-modal"
              initial={{ opacity: 0, y: 20, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: .97 }}
              onClick={e => e.stopPropagation()}
            >
              <button
                className="pay-modal-close"
                onClick={() => setShowInfo(false)}
              >
                <X size={19} />
              </button>

              <div className="pay-modal-icon">
                <Receipt size={25} />
              </div>

              <span className="pay-section-label">
                FINANCIAL MANAGEMENT
              </span>

              <h2>Expense recording is coming soon.</h2>

              <p>
                The financial database and secure transaction API still
                need to be implemented before records can be created.
              </p>

              <div className="pay-modal-list">
                <div><Receipt size={16} /> Expense descriptions and categories</div>
                <div><Banknote size={16} /> Payment method and amount</div>
                <div><CalendarDays size={16} /> Transaction date and reference</div>
                <div><ShieldCheck size={16} /> Approval and verification</div>
                <div><Clock3 size={16} /> Financial activity history</div>
              </div>

              <button
                className="pay-modal-action"
                onClick={() => setShowInfo(false)}
              >
                Understood
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="pay-footer">
        <span>HOSPIQ FINANCIAL MANAGEMENT</span>
        <span>Powered by JOMA’S MEDIA</span>
      </footer>
    </div>
  );
}
