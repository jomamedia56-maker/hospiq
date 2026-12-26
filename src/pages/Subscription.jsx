
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Building2,
  LockKeyhole,
  CreditCard,
  ExternalLink
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";
import { apiRequest } from "../lib/api";
import "./Subscription.css";

const LICENSE_PRICE_USD = 100;

const formatDate = value => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
};

const formatUSD = value =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2
  }).format(Number(value || LICENSE_PRICE_USD));

function LicenseCard({ workspace, index, refreshWorkspace }) {
  const hotel = workspace.hotel || {};
  const license = workspace.license || {};

  const [payment, setPayment] = useState(null);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const hotelId = hotel.id;
  const isOwner = workspace.role === "owner";

  const active =
    license.status === "active" ||
    hotel.license_status === "active";

  const expired =
    license.status === "expired" ||
    hotel.license_status === "expired" ||
    license.trial_expired === true;

  const trialDays = Number(
    license.trial_days_remaining ??
    hotel.trial_days_remaining ??
    0
  );

  const trialEnds = license.trial_ends_at || hotel.trial_ends_at;
  const trialStarted = license.trial_started_at || hotel.trial_started_at;

  const progress = Math.max(
    0,
    Math.min(100, (trialDays / 7) * 100)
  );

  const paymentPending = payment?.status === "pending";
  const paymentSuccessful = payment?.status === "successful";
  const paymentFailed =
    payment?.status === "failed" ||
    payment?.status === "cancelled";

  const loadPaymentStatus = useCallback(async () => {
    if (!hotelId || !isOwner) return;

    setLoadingPayment(true);
    setError("");

    try {
      const result = await apiRequest(
        `/api/license-payment/status?hotel_id=${encodeURIComponent(hotelId)}`
      );

      setPayment(result.payment || null);
    } catch (err) {
      setError(
        err.message || "Unable to retrieve your payment status."
      );
    } finally {
      setLoadingPayment(false);
    }
  }, [hotelId, isOwner]);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    const returnedStatus = (params.get("status") || "").toLowerCase();
    const returnedTxRef = params.get("tx_ref");

    const handleFlutterwaveReturn = async () => {
      if (returnedTxRef && ["successful", "pending", "failed", "cancelled", "canceled"].includes(returnedStatus)) {
        try {
          const result = await apiRequest("/api/license-checkout/verify", {
            method: "POST",
            body: { tx_ref: returnedTxRef, status: returnedStatus }
          });
          if (!cancelled && result?.payment) setPayment(result.payment);
        } catch (err) {
          if (!cancelled) setError(err.message || "Unable to verify the returned checkout.");
        } finally {
          // Remove gateway parameters so refresh/back navigation cannot replay
          // a stale cancellation callback. The payment remains server-verified.
          if (!cancelled) window.history.replaceState({}, document.title, window.location.pathname);
        }
      } else {
        await loadPaymentStatus();
      }
    };

    handleFlutterwaveReturn();

    // A customer may return with the browser back button or switch tabs.
    const handleReturn = () => {
      if (document.visibilityState === "visible") {
        loadPaymentStatus();
      }
    };

    window.addEventListener("pageshow", handleReturn);
    document.addEventListener("visibilitychange", handleReturn);
    window.addEventListener("focus", handleReturn);

    return () => {
      cancelled = true;
      window.removeEventListener("pageshow", handleReturn);
      document.removeEventListener("visibilitychange", handleReturn);
      window.removeEventListener("focus", handleReturn);
    };
  }, [loadPaymentStatus]);

  const startCheckout = async () => {
    if (!isOwner) {
      setError("Only the hotel owner can purchase the licence.");
      return;
    }

    if (active) return;

    setCheckoutLoading(true);
    setError("");
    setNotice("");

    try {
      const result = await apiRequest(
        "/api/license-checkout/create",
        {
          method: "POST",
          body: {
            hotel_id: hotelId
          }
        }
      );

      if (!result?.checkout_url) {
        throw new Error(
          "Secure checkout could not be started. Please try again."
        );
      }

      window.location.assign(result.checkout_url);
    } catch (err) {
      setError(
        err.message || "Unable to start secure checkout."
      );
      setCheckoutLoading(false);
    }
  };

  const refreshStatus = async () => {
    await loadPaymentStatus();
    await refreshWorkspace?.();
    setNotice("Your licence information has been refreshed.");
  };

  let statusLabel = "Trial active";
  let statusClass = "trial";

  if (active) {
    statusLabel = "Licence active";
    statusClass = "active";
  } else if (paymentPending) {
    statusLabel = "Payment processing";
    statusClass = "pending";
  } else if (paymentFailed) {
    statusLabel = "Payment failed";
    statusClass = "expired";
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
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1 }}
    >
      <div className="subscription-card-top">
        <div className="subscription-hotel-icon">
          <Building2 size={23} />
        </div>

        <span className={`subscription-status ${statusClass}`}>
          {statusLabel}
        </span>
      </div>

      <div className="subscription-hotel-heading">
        <h2>{hotel.hotel_name || "Hotel workspace"}</h2>
        <p>
          Workspace role: {workspace.role || "Member"}
        </p>
      </div>

      <div className="subscription-price">
        <span>ONE-TIME SOFTWARE LICENCE</span>

        <strong>{formatUSD(LICENSE_PRICE_USD)}</strong>

        <small>
          Per hotel workspace. No recurring monthly subscription.
        </small>

        <div className="subscription-price-divider" />

        <div className="subscription-price-detail">
          <span>Licence duration</span>
          <strong>One-time activation</strong>
        </div>

        <div className="subscription-price-detail">
          <span>Currency</span>
          <strong>USD ($)</strong>
        </div>
      </div>

      {!active && !expired && license.status === "trialing" && (
        <section className="subscription-trial">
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
            <div style={{ width: `${progress}%` }} />
          </div>

          <div className="subscription-dates">
            <span>Started: {formatDate(trialStarted)}</span>
            <span>Ends: {formatDate(trialEnds)}</span>
          </div>
        </section>
      )}

      {active && (
        <div className="subscription-message success">
          <CheckCircle2 size={19} />
          <span>
            Your hotel workspace licence is active.
            You have full operational access.
          </span>
        </div>
      )}

      {expired && !active && (
        <div className="subscription-message warning">
          <AlertTriangle size={19} />
          <span>
            Your free trial has ended. Operational actions are
            restricted until your licence is activated.
            Your existing records remain preserved.
          </span>
        </div>
      )}

      {paymentPending && !active && (
        <div className="subscription-message pending">
          <Clock3 size={19} />
          <span>
            Flutterwave has not yet returned a final result for this checkout.
            HOSPIQ is checking the transaction securely. You can refresh
            this status; your licence will only activate after confirmation.
          </span>
        </div>
      )}

      {paymentSuccessful && !active && (
        <div className="subscription-message success">
          <CheckCircle2 size={19} />
          <span>
            Payment received. Refresh your workspace licence
            status to retrieve the latest activation information.
          </span>
        </div>
      )}

      {paymentFailed && (
        <div className="subscription-message warning">
          <AlertTriangle size={19} />
          <span>
            The previous checkout was not completed.
            You can safely start a new checkout.
          </span>
        </div>
      )}

      <div className="subscription-features">
        <div>
          <CheckCircle2 size={17} />
          <span>Complete hotel workspace</span>
        </div>
        <div>
          <CheckCircle2 size={17} />
          <span>Multiple staff accounts</span>
        </div>
        <div>
          <CheckCircle2 size={17} />
          <span>Room and reservation management</span>
        </div>
        <div>
          <CheckCircle2 size={17} />
          <span>Payments, reports and hotel operations</span>
        </div>
        <div>
          <CheckCircle2 size={17} />
          <span>One-time licence activation</span>
        </div>
      </div>

      {!active && !paymentPending && !paymentSuccessful && (
        <section className="subscription-checkout">
          <div className="subscription-checkout-icon">
            <LockKeyhole size={23} />
          </div>

          <div className="subscription-checkout-heading">
            <h3>Activate Your HOSPIQ Licence</h3>
            <p>
              Complete your payment through our secure checkout
              to activate your hotel workspace.
            </p>
          </div>

          <div className="subscription-checkout-amount">
            <span>Amount payable</span>
            <strong>{formatUSD(LICENSE_PRICE_USD)}</strong>
          </div>

          {isOwner ? (
            <button
              type="button"
              className="subscription-checkout-button"
              onClick={startCheckout}
              disabled={checkoutLoading || loadingPayment}
            >
              {checkoutLoading ? (
                <>
                  <RefreshCw
                    className="subscription-spin"
                    size={18}
                  />
                  Preparing Secure Checkout...
                </>
              ) : (
                <>
                  <LockKeyhole size={18} />
                  Continue to Secure Checkout
                  <ExternalLink size={16} />
                </>
              )}
            </button>
          ) : (
            <div className="subscription-message pending">
              <LockKeyhole size={18} />
              <span>
                Only the hotel owner can purchase and activate
                the hotel workspace licence.
              </span>
            </div>
          )}

          <div className="subscription-security-points">
            <span>
              <ShieldCheck size={15} />
              Secure payment processing
            </span>
            <span>
              <CheckCircle2 size={15} />
              Verified payment confirmation
            </span>
          </div>
        </section>
      )}

      {error && (
        <div className="subscription-form-error">
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="subscription-inline-notice">
          <CheckCircle2 size={16} />
          {notice}
        </div>
      )}

      {(paymentPending || paymentSuccessful || active) && (
        <button
          type="button"
          className="subscription-refresh-button"
          onClick={refreshStatus}
          disabled={loadingPayment}
        >
          <RefreshCw
            size={16}
            className={loadingPayment ? "subscription-spin" : ""}
          />
          {loadingPayment
            ? "Refreshing..."
            : "Refresh Licence Status"}
        </button>
      )}

      <div className="subscription-payment-notice">
        <ShieldCheck size={19} />

        <div>
          <strong>SECURE PAYMENT & LICENCE ACTIVATION</strong>
          <p>
            Your licence is activated only after the payment
            provider confirms a successful transaction and
            HOSPIQ verifies the transaction on its server.
            Returning from checkout alone does not activate
            your licence.
          </p>
        </div>
      </div>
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
            One workspace. Complete hotel operations.
            Simple one-time licensing.
          </p>
        </motion.header>

        {loading && (
          <div className="subscription-loading">
            <RefreshCw
              className="subscription-spin"
              size={22}
            />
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
                refreshWorkspace={refreshWorkspace}
              />
            ))}
          </div>
        )}

        <footer className="subscription-footer">
          <p>
            Your hotel records remain preserved if your trial expires.
          </p>

          <p>
            Developed by <strong>JOMA'S MEDIA</strong>
          </p>

          <p>
            Powered by <strong>JOMA'S MEDIA</strong>
          </p>
        </footer>
      </div>
    </main>
  );
}
