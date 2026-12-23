
import { useEffect, useMemo, useState } from "react";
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
  Building2,
  Copy,
  MessageCircle,
  Send,
  LockKeyhole,
  XCircle
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";
import { apiRequest } from "../lib/api";
import "./Subscription.css";

const ACCOUNT_NUMBER = "6100337072";

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return date.toLocaleDateString("en-NG", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
};

const formatMoney = (value) =>
  `₦${Number(value || 100000).toLocaleString("en-NG")}`;

function LicenseCard({ workspace, index, refreshWorkspace }) {
  const hotel = workspace.hotel || {};
  const license = workspace.license || {};

  const [senderName, setSenderName] = useState("");
  const [bankReference, setBankReference] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loadingPayment, setLoadingPayment] = useState(false);
  const [error, setError] = useState("");
  const [payment, setPayment] = useState(null);
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [copied, setCopied] = useState(false);

  const active = license.status === "active";

  const expired =
    license.status === "expired" ||
    license.trial_expired === true;

  const isOwner = workspace.role === "owner";

  const trialDays = Number(
    license.trial_days_remaining ?? hotel.trial_days_remaining ?? 0
  );

  const amount =
    license.license_amount_ngn ||
    hotel.license_amount_ngn ||
    100000;

  const trialEnds =
    license.trial_ends_at || hotel.trial_ends_at;

  const trialStarted =
    license.trial_started_at || hotel.trial_started_at;

  const progress = Math.max(
    0,
    Math.min(100, (trialDays / 7) * 100)
  );

  const paymentPending =
    payment?.payment_status === "pending";

  const paymentRejected =
    payment?.payment_status === "rejected";

  const paymentSuccessful =
    payment?.payment_status === "successful";

  let statusLabel = "Trial active";
  let statusClass = "trial";

  if (active || paymentSuccessful) {
    statusLabel = "Licensed";
    statusClass = "active";
  } else if (expired) {
    statusLabel = "Trial expired";
    statusClass = "expired";
  } else if (paymentPending) {
    statusLabel = "Payment pending";
    statusClass = "pending";
  } else if (paymentRejected) {
    statusLabel = "Payment rejected";
    statusClass = "expired";
  } else if (license.status === "pending") {
    statusLabel = "Awaiting activation";
    statusClass = "pending";
  }

  // Restore the latest payment whenever the hotel page loads.
  useEffect(() => {
    let cancelled = false;

    const loadPaymentStatus = async () => {
      if (!hotel.id || !isOwner) return;

      setLoadingPayment(true);

      try {
        const result = await apiRequest(
          `/api/license-payment/status?hotel_id=${encodeURIComponent(hotel.id)}`
        );

        if (cancelled) return;

        setPayment(result.payment || null);
        setWhatsappUrl(result.whatsapp_url || "");
      } catch (err) {
        if (!cancelled) {
          setError(
            err.message || "Unable to retrieve your payment status."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingPayment(false);
        }
      }
    };

    loadPaymentStatus();

    return () => {
      cancelled = true;
    };
  }, [hotel.id, isOwner]);

  const handleCopyAccount = async () => {
    try {
      await navigator.clipboard.writeText(ACCOUNT_NUMBER);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Unable to copy account number. Please copy it manually.");
    }
  };

  const handlePaymentSubmission = async (event) => {
    event.preventDefault();
    setError("");

    if (!isOwner) {
      setError("Only the hotel owner can submit licence payments.");
      return;
    }

    if (paymentPending) {
      setError("A payment is already awaiting verification.");
      return;
    }

    if (!senderName.trim() || !bankReference.trim()) {
      setError("Enter the sender's name and bank transfer reference.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await apiRequest(
        "/api/license-payment/submit",
        {
          method: "POST",
          body: {
            hotel_id: hotel.id,
            sender_name: senderName.trim(),
            bank_transfer_reference: bankReference.trim()
          }
        }
      );

      setPayment(result.payment || null);
      setWhatsappUrl(result.whatsapp_url || "");
      setSenderName("");
      setBankReference("");
      setError("");
    } catch (err) {
      setError(err.message || "Payment submission failed.");

      // Recover an existing pending payment if the server
      // reports that another submission is already awaiting verification.
      try {
        const result = await apiRequest(
          `/api/license-payment/status?hotel_id=${encodeURIComponent(hotel.id)}`
        );

        setPayment(result.payment || null);
        setWhatsappUrl(result.whatsapp_url || "");
      } catch {
        // Preserve the original submission error.
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleWhatsApp = () => {
    if (!whatsappUrl) return;
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  const handleRefreshStatus = async () => {
    setError("");
    setLoadingPayment(true);

    try {
      const result = await apiRequest(
        `/api/license-payment/status?hotel_id=${encodeURIComponent(hotel.id)}`
      );

      setPayment(result.payment || null);
      setWhatsappUrl(result.whatsapp_url || "");

      await refreshWorkspace?.();
    } catch (err) {
      setError(err.message || "Unable to refresh payment status.");
    } finally {
      setLoadingPayment(false);
    }
  };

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
            <div style={{ width: `${progress}%` }} />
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
          <span>Your hotel workspace licence is active.</span>
        </div>
      )}

      {expired && !active && (
        <div className="subscription-message warning">
          <AlertTriangle size={19} />
          <span>
            Your free trial has ended. Operational access is restricted.
            Your existing records remain preserved.
          </span>
        </div>
      )}

      {paymentPending && (
        <div className="subscription-message pending">
          <Clock3 size={19} />
          <span>
            Your payment has been submitted and is awaiting
            independent verification by JOMA'S MEDIA.
          </span>
        </div>
      )}

      {paymentRejected && (
        <div className="subscription-message warning">
          <XCircle size={19} />
          <div>
            <strong>PAYMENT SUBMISSION REJECTED</strong>
            <p>
              {payment.verification_notes ||
                "Please contact JOMA'S MEDIA for clarification."}
            </p>
          </div>
        </div>
      )}

      {paymentSuccessful && !active && (
        <div className="subscription-message success">
          <CheckCircle2 size={19} />
          <span>
            Payment verification succeeded. Refresh your workspace
            information to retrieve the latest licence status.
          </span>
        </div>
      )}

      <div className="subscription-features">
        <p><CheckCircle2 size={16} /> One hotel workspace</p>
        <p><CheckCircle2 size={16} /> Multiple staff accounts</p>
        <p><CheckCircle2 size={16} /> Hotel operations and reports</p>
        <p><CheckCircle2 size={16} /> One-time licence payment</p>
      </div>

      {!active && !paymentSuccessful && (
        <div className="subscription-bank-payment">
          <div className="subscription-payment-heading">
            <CreditCard size={20} />
            <div>
              <strong>PAY BY BANK TRANSFER</strong>
              <p>Transfer the exact licence fee to the account below.</p>
            </div>
          </div>

          <div className="subscription-bank-details">
            <div>
              <span>Bank</span>
              <strong>OPay</strong>
            </div>

            <div>
              <span>Account name</span>
              <strong>JOMAS MEDIA</strong>
            </div>

            <div>
              <span>Account number</span>
              <div className="subscription-account-number">
                <strong>{ACCOUNT_NUMBER}</strong>
                <button
                  type="button"
                  onClick={handleCopyAccount}
                  aria-label="Copy account number"
                >
                  {copied ? (
                    <CheckCircle2 size={17} />
                  ) : (
                    <Copy size={17} />
                  )}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div>
              <span>Amount to transfer</span>
              <strong className="subscription-transfer-amount">
                {formatMoney(amount)}
              </strong>
            </div>
          </div>

          {loadingPayment && (
            <div className="subscription-loading">
              <RefreshCw className="subscription-spin" size={18} />
              Retrieving payment status...
            </div>
          )}

          {paymentPending ? (
            <div className="subscription-payment-submitted">
              <div className="subscription-submitted-icon">
                <Clock3 size={25} />
              </div>

              <h3>PAYMENT SUBMITTED</h3>

              <p>
                Your transfer details have been saved.
                Your licence is awaiting verification by JOMA'S MEDIA.
              </p>

              <div className="subscription-reference">
                <span>HOSPIQ payment reference</span>
                <strong>{payment.payment_reference}</strong>
              </div>

              <div className="subscription-reference">
                <span>Bank transfer reference</span>
                <strong>{payment.bank_transfer_reference}</strong>
              </div>

              <button
                type="button"
                className="subscription-whatsapp-button"
                onClick={handleWhatsApp}
                disabled={!whatsappUrl}
              >
                <MessageCircle size={19} />
                CONFIRM PAYMENT ON WHATSAPP
              </button>

              <button
                type="button"
                className="subscription-submit-button"
                onClick={handleRefreshStatus}
                disabled={loadingPayment}
              >
                <RefreshCw size={17} />
                REFRESH PAYMENT STATUS
              </button>

              <p className="subscription-whatsapp-note">
                Your licence activates only after JOMA'S MEDIA
                independently verifies the actual bank credit.
              </p>
            </div>
          ) : paymentRejected ? (
            isOwner ? (
              <form
                className="subscription-payment-form"
                onSubmit={handlePaymentSubmission}
              >
                <div className="subscription-form-heading">
                  <AlertTriangle size={18} />
                  <strong>SUBMIT CORRECTED TRANSFER DETAILS</strong>
                </div>

                <label htmlFor={`sender-${hotel.id}`}>
                  Account holder / sender name
                </label>

                <input
                  id={`sender-${hotel.id}`}
                  type="text"
                  value={senderName}
                  onChange={(event) => setSenderName(event.target.value)}
                  placeholder="Name used for the transfer"
                  maxLength={120}
                  required
                  disabled={submitting}
                />

                <label htmlFor={`reference-${hotel.id}`}>
                  Bank transfer reference
                </label>

                <input
                  id={`reference-${hotel.id}`}
                  type="text"
                  value={bankReference}
                  onChange={(event) => setBankReference(event.target.value)}
                  placeholder="Enter your transfer reference"
                  maxLength={120}
                  required
                  disabled={submitting}
                />

                {error && (
                  <div className="subscription-form-error">
                    <AlertTriangle size={17} />
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="subscription-submit-button"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="subscription-spin" size={18} />
                      SUBMITTING...
                    </>
                  ) : (
                    <>
                      <Send size={18} />
                      SUBMIT NEW DETAILS
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="subscription-message pending">
                <LockKeyhole size={19} />
                <span>
                  Contact your hotel owner to resolve this payment submission.
                </span>
              </div>
            )
          ) : isOwner && !loadingPayment ? (
            <form
              className="subscription-payment-form"
              onSubmit={handlePaymentSubmission}
            >
              <div className="subscription-form-heading">
                <LockKeyhole size={18} />
                <strong>SUBMIT YOUR TRANSFER DETAILS</strong>
              </div>

              <label htmlFor={`sender-${hotel.id}`}>
                Account holder / sender name
              </label>

              <input
                id={`sender-${hotel.id}`}
                type="text"
                value={senderName}
                onChange={(event) => setSenderName(event.target.value)}
                placeholder="Name used for the transfer"
                maxLength={120}
                required
                disabled={submitting}
              />

              <label htmlFor={`reference-${hotel.id}`}>
                Bank transfer reference
              </label>

              <input
                id={`reference-${hotel.id}`}
                type="text"
                value={bankReference}
                onChange={(event) => setBankReference(event.target.value)}
                placeholder="Enter your transfer reference"
                maxLength={120}
                required
                disabled={submitting}
              />

              {error && (
                <div className="subscription-form-error">
                  <AlertTriangle size={17} />
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="subscription-submit-button"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <RefreshCw className="subscription-spin" size={18} />
                    SUBMITTING PAYMENT...
                  </>
                ) : (
                  <>
                    <Send size={18} />
                    SUBMIT TRANSFER DETAILS
                  </>
                )}
              </button>

              <p className="subscription-security-note">
                Submitting details does not activate your licence.
                JOMA'S MEDIA must independently verify the bank credit.
              </p>
            </form>
          ) : !isOwner ? (
            <div className="subscription-message pending">
              <LockKeyhole size={19} />
              <span>
                Only the hotel owner can submit licence payment details.
                Please contact your hotel owner.
              </span>
            </div>
          ) : null}

          {error && !paymentPending && (
            <div className="subscription-form-error">
              <AlertTriangle size={17} />
              {error}
            </div>
          )}
        </div>
      )}

      {paymentSuccessful && (
        <button
          type="button"
          className="subscription-submit-button"
          onClick={handleRefreshStatus}
          disabled={loadingPayment}
        >
          <RefreshCw size={17} />
          REFRESH WORKSPACE LICENCE
        </button>
      )}

      <div className="subscription-payment-notice">
        <ShieldCheck size={18} />
        <div>
          <strong>PAYMENT SECURITY</strong>
          <p>
            HOSPIQ licences are activated only after JOMA'S MEDIA
            independently confirms the actual bank credit. A transfer
            receipt or WhatsApp message alone is not payment verification.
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
            <button onClick={refreshWorkspace}>Try again</button>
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
