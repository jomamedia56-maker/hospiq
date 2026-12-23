
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Building2
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";
import "./Subscription.css";

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
};

const formatMoney = (value) =>
  `₦${Number(value || 100000).toLocaleString("en-NG")}`;

function LicenseCard({ workspace, index }) {
  const hotel = workspace.hotel || {};
  const license = workspace.license || {};

  const active = license.status === "active";
  const expired =
    license.status === "expired" ||
    license.trial_expired === true;

  const trialDays = Number(
    license.trial_days_remaining ?? hotel.trial_days_remaining ?? 0
  );

  const amount =
    license.license_amount_ngn ||
    hotel.license_amount_ngn ||
    100000;

  const trialEnds =
    license.trial_ends_at ||
    hotel.trial_ends_at;

  const trialStarted =
    license.trial_started_at ||
    hotel.trial_started_at;

  const progress = Math.max(
    0,
    Math.min(100, (trialDays / 7) * 100)
  );

  let statusLabel = "Trial active";
  let statusClass = "trial";

  if (active) {
    statusLabel = "Licensed";
    statusClass = "active";
  } else if (expired) {
    statusLabel = "Trial expired";
    statusClass = "expired";
  } else if (license.status === "pending") {
    statusLabel = "Awaiting activation";
    statusClass = "pending";
  }

  return (
    <motion.article
      className="subscription-card"
      initial={{ opacity: 0, y: 25 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.12 }}
    >
      <div className="subscription-card-top">
        <div className="subscription-hotel-icon">
          <Building2 size={23} />
        </div>

        <span className={`subscription-status ${statusClass}`}>
          {statusLabel}
        </span>
      </div>

      <h2>{hotel.hotel_name || "Hotel workspace"}</h2>

      <p className="subscription-role">
        Workspace role: {workspace.role || "Member"}
      </p>

      <div className="subscription-price">
        <span>One-time software licence</span>
        <strong>{formatMoney(amount)}</strong>
        <small>Per hotel workspace. Not a recurring subscription.</small>
      </div>

      {!active && !expired && license.status === "trialing" && (
        <div className="subscription-trial">
          <div className="subscription-trial-heading">
            <span>
              <Clock3 size={16} />
              Free trial remaining
            </span>

            <strong>
              {trialDays} {trialDays === 1 ? "day" : "days"}
            </strong>
          </div>

          <div className="subscription-progress">
            <div
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="subscription-dates">
            <span>Started: {formatDate(trialStarted)}</span>
            <span>Ends: {formatDate(trialEnds)}</span>
          </div>
        </div>
      )}

      {active && (
        <div className="subscription-message success">
          <CheckCircle2 size={19} />
          <span>
            Your hotel workspace licence is active.
          </span>
        </div>
      )}

      {expired && (
        <div className="subscription-message warning">
          <AlertTriangle size={19} />
          <span>
            Your free trial has ended. Operational access is restricted.
            Your existing records remain preserved.
          </span>
        </div>
      )}

      {license.status === "pending" && (
        <div className="subscription-message pending">
          <Clock3 size={19} />
          <span>
            Your licence is awaiting activation.
          </span>
        </div>
      )}

      <div className="subscription-features">
        <p><CheckCircle2 size={16} /> One hotel workspace</p>
        <p><CheckCircle2 size={16} /> Multiple staff accounts</p>
        <p><CheckCircle2 size={16} /> Hotel operations and reports</p>
        <p><CheckCircle2 size={16} /> One-time licence payment</p>
      </div>

      {!active && (
        <div className="subscription-payment-notice">
          <CreditCard size={18} />
          <div>
            <strong>Flutterwave activation</strong>
            <p>
              Secure licence payment will be available after payment
              verification is connected.
            </p>
          </div>
        </div>
      )}
    </motion.article>
  );
}

export default function Subscription() {
  const {
    workspaceResponse,
    loading,
    error,
    refreshWorkspace
  } = useWorkspace();

  const workspaces = useMemo(
    () => workspaceResponse?.workspaces || [],
    [workspaceResponse]
  );

  return (
    <main className="subscription-page">
      <div className="subscription-container">
        <Link to="/dashboard" className="subscription-back">
          <ArrowLeft size={17} />
          Back to dashboard
        </Link>

        <motion.header
          className="subscription-header"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="subscription-header-icon">
            <ShieldCheck size={28} />
          </div>

          <span>HOSPIQ LICENSING</span>

          <h1>Workspace & Licence</h1>

          <p>
            Manage your hotel's free trial and one-time software
            licence activation.
          </p>
        </motion.header>

        {loading && (
          <div className="subscription-loading">
            <RefreshCw className="subscription-spin" size={22} />
            Loading your workspace information...
          </div>
        )}

        {!loading && error && (
          <div className="subscription-error">
            <AlertTriangle size={20} />
            <span>{error}</span>
            <button onClick={refreshWorkspace}>
              Try again
            </button>
          </div>
        )}

        {!loading && !error && workspaces.length === 0 && (
          <div className="subscription-empty">
            <Building2 size={30} />
            <h2>No hotel workspace found</h2>
            <p>
              Your hotel workspace may still be processing.
              Verify your email and refresh this page.
            </p>

            <button onClick={refreshWorkspace}>
              <RefreshCw size={16} />
              Refresh workspace
            </button>
          </div>
        )}

        {!loading && !error && workspaces.length > 0 && (
          <div className="subscription-workspaces">
            {workspaces.map((workspace, index) => (
              <LicenseCard
                key={workspace.membership_id || workspace.hotel?.id}
                workspace={workspace}
                index={index}
              />
            ))}
          </div>
        )}

        <div className="subscription-footer">
          <p>
            Your hotel records are preserved even when trial access expires.
          </p>

          <p>
            Developed by <strong>JOMA'S MEDIA</strong>
          </p>

          <p>
            Powered by <strong>JOMA'S MEDIA</strong>
          </p>
        </div>
      </div>
    </main>
  );
}
