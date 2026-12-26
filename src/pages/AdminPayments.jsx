
import { useCallback, useEffect, useRef, useState } from "react";

import {
  ShieldCheck,
  RefreshCw,
  LogOut,
  Clock3,
  CheckCircle2,
  XCircle,
  Building2,
  Copy,
  Search,
  AlertTriangle,
  LoaderCircle,
  Wallet,
  ArrowUpRight
} from "lucide-react";

import { supabase } from "../lib/supabase";
import { apiRequest } from "../lib/api";

import "./AdminPayments.css";

const formatMoney = (amount) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short"
  });
};

export default function AdminPayments() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");

  const [selectedPayment, setSelectedPayment] = useState(null);
  const [actionType, setActionType] = useState("");

  const [bankConfirmed, setBankConfirmed] = useState(false);
  const [verificationNotes, setVerificationNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");

  const requestSequence = useRef(0);

  const loadPayments = useCallback(async (showRefresh = false) => {
    const requestId = ++requestSequence.current;

    if (showRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const result = await apiRequest(
        "/api/admin/license-payments"
      );

      if (requestId !== requestSequence.current) return;

      setPayments(
        Array.isArray(result.payments)
          ? result.payments
          : []
      );
    } catch (err) {
      if (requestId !== requestSequence.current) return;

      setError(
        err.message || "Unable to load pending payments."
      );
    } finally {
      if (requestId === requestSequence.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    loadPayments();

    return () => {
      requestSequence.current += 1;
    };
  }, [loadPayments]);

  const openAction = (payment, type) => {
    if (processingId) return;

    setSelectedPayment(payment);
    setActionType(type);

    setBankConfirmed(false);
    setVerificationNotes("");
    setRejectionReason("");

    setError("");
    setSuccess("");
  };

  const closeAction = (force = false) => {
    if (processingId && !force) return;

    setSelectedPayment(null);
    setActionType("");

    setBankConfirmed(false);
    setVerificationNotes("");
    setRejectionReason("");
  };

  const handleVerify = async () => {
    if (!selectedPayment || !bankConfirmed || processingId) {
      return;
    }

    const paymentId = selectedPayment.id;

    setProcessingId(paymentId);
    setError("");
    setSuccess("");

    try {
      const result = await apiRequest(
        "/api/admin/license-payments/verify",
        {
          method: "POST",
          body: {
            payment_id: paymentId,
            bank_credit_confirmed: true,
            verification_notes: verificationNotes.trim()
          }
        }
      );

      setSuccess(
        result.message || "Payment verified successfully."
      );

      closeAction(true);

      await loadPayments(true);
    } catch (err) {
      setError(
        err.message || "Payment verification failed."
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async () => {
    if (
      !selectedPayment ||
      !rejectionReason.trim() ||
      processingId
    ) {
      return;
    }

    const paymentId = selectedPayment.id;

    setProcessingId(paymentId);
    setError("");
    setSuccess("");

    try {
      const result = await apiRequest(
        "/api/admin/license-payments/reject",
        {
          method: "POST",
          body: {
            payment_id: paymentId,
            reason: rejectionReason.trim()
          }
        }
      );

      setSuccess(
        result.message || "Payment submission rejected."
      );

      closeAction(true);

      await loadPayments(true);
    } catch (err) {
      setError(
        err.message || "Payment rejection failed."
      );
    } finally {
      setProcessingId(null);
    }
  };

  const handleClearAbandoned = async () => {
    const flutterwavePending = payments.filter(p => p.gateway === "flutterwave" && p.status === "pending");
    if (!flutterwavePending.length) { setSuccess("There are no pending Flutterwave checkouts to clear."); return; }
    const confirmed = window.confirm(`Check and clear ${flutterwavePending.length} pending Flutterwave checkout(s) that customers have confirmed were not paid? Successful transactions will be protected.`);
    if (!confirmed) return;
    setProcessingId("clear-abandoned"); setError(""); setSuccess("");
    try {
      const result = await apiRequest("/api/admin/license-payments/clear-abandoned", { method: "POST", body: { payment_ids: flutterwavePending.map(p => p.id), confirm_no_payment: true } });
      const changed = (result.results || []).filter(x => x.changed && x.status === "failed").length;
      const protectedCount = (result.results || []).filter(x => x.status === "successful").length;
      setSuccess(`${changed} abandoned checkout(s) cleared. ${protectedCount} successful payment(s) protected.`);
      await loadPayments(true);
    } catch (err) { setError(err.message || "Unable to clear abandoned checkouts."); }
    finally { setProcessingId(null); }
  };

  const handleLogout = async () => {
    if (processingId) return;

    try {
      await supabase.auth.signOut();
    } finally {
      window.location.href = "/admin/login";
    }
  };

  const copyReference = async (reference) => {
    if (!reference) {
      setError("No reference is available to copy.");
      return;
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(reference);
      } else {
        const temporaryInput = document.createElement("textarea");

        temporaryInput.value = reference;
        temporaryInput.style.position = "fixed";
        temporaryInput.style.opacity = "0";

        document.body.appendChild(temporaryInput);
        temporaryInput.select();

        const copied = document.execCommand("copy");
        temporaryInput.remove();

        if (!copied) {
          throw new Error("Copy operation failed.");
        }
      }

      setSuccess("Payment reference copied.");
      setError("");
    } catch {
      setError("Unable to copy reference. Please copy it manually.");
    }
  };

  const filteredPayments = payments.filter((payment) => {
    const query = search.trim().toLowerCase();

    if (!query) return true;

    return [
      payment.hotel_name,
      payment.payment_reference,
      payment.bank_transfer_reference,
      payment.sender_name
    ].some((value) =>
      String(value || "").toLowerCase().includes(query)
    );
  });

  const totalPending = payments.length;

  return (
    <main className="admin-payments-page">
      <header className="admin-topbar">
        <div className="admin-topbar-brand">
          <div className="admin-topbar-icon">
            <ShieldCheck size={23} />
          </div>

          <div>
            <strong>HOSPIQ</strong>
            <span>SUPER ADMIN</span>
          </div>
        </div>

        <div className="admin-topbar-actions">
          <span className="admin-secure-status">
            <span />
            SECURE SESSION
          </span>

          <button
            type="button"
            className="admin-logout-button"
            onClick={handleLogout}
            disabled={Boolean(processingId)}
          >
            <LogOut size={17} />
            <span>Logout</span>
          </button>
        </div>
      </header>

      <section className="admin-payments-content">
        <div className="admin-page-heading">
          <div>
            <div className="admin-eyebrow">
              <span /> PLATFORM MANAGEMENT
            </div>

            <h1>Licence Payments</h1>

            <p>
              Review hotel licence transfers and manage payment
              verification.
            </p>
          </div>

          <div className="admin-payment-heading-actions">
          <button
            type="button"
            className="admin-refresh-button admin-clear-abandoned-button"
            onClick={handleClearAbandoned}
            disabled={refreshing || loading || Boolean(processingId) || !payments.some(p => p.gateway === "flutterwave" && p.status === "pending")}
          >
            <XCircle size={17} />
            Clear unpaid Flutterwave checkouts
          </button>
          <button
            type="button"
            className="admin-refresh-button"
            onClick={() => loadPayments(true)}
            disabled={
              refreshing ||
              loading ||
              Boolean(processingId)
            }
          >
            <RefreshCw
              size={17}
              className={refreshing ? "admin-spin" : ""}
            />
            Refresh
          </button>
          </div>
        </div>

        {error && (
          <div
            className="admin-alert admin-alert-error"
            role="alert"
          >
            <AlertTriangle size={18} />
            {error}
          </div>
        )}

        {success && (
          <div
            className="admin-alert admin-alert-success"
            role="status"
          >
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}

        <div className="admin-payment-stats">
          <div className="admin-stat-card">
            <div className="admin-stat-icon blue">
              <Clock3 size={21} />
            </div>

            <div>
              <span>AWAITING VERIFICATION</span>
              <strong>{loading ? "—" : totalPending}</strong>
              <small>Pending submissions</small>
            </div>
          </div>

          <div className="admin-stat-card">
            <div className="admin-stat-icon gold">
              <Wallet size={21} />
            </div>

            <div>
              <span>TOTAL PENDING VALUE</span>
              <strong>
                {loading
                  ? "—"
                  : formatMoney(totalPending * 100000)}
              </strong>
              <small>Based on pending submissions</small>
            </div>
          </div>
        </div>

        <section className="admin-payment-panel">
          <div className="admin-panel-heading">
            <div>
              <h2>Pending Transfers</h2>
              <p>
                Review each submission before taking action.
              </p>
            </div>

            <div className="admin-pending-count">
              {totalPending} PENDING
            </div>
          </div>

          <div className="admin-search-box">
            <Search size={18} />

            <input
              type="search"
              placeholder="Search hotel, sender or payment reference..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />
          </div>

          {loading ? (
            <div className="admin-empty-state">
              <LoaderCircle
                size={30}
                className="admin-spin"
              />

              <strong>Loading payment records</strong>

              <p>
                Connecting to the HOSPIQ payment service.
              </p>
            </div>
          ) : filteredPayments.length === 0 ? (
            <div className="admin-empty-state">
              <CheckCircle2 size={35} />

              <strong>
                {payments.length === 0
                  ? "No pending payments"
                  : "No matching payments"}
              </strong>

              <p>
                {payments.length === 0
                  ? "New hotel licence submissions will appear here."
                  : "Try another search term."}
              </p>
            </div>
          ) : (
            <div className="admin-payment-list">
              {filteredPayments.map((payment) => (
                <article
                  className="admin-payment-card"
                  key={payment.id}
                >
                  <div className="admin-payment-card-top">
                    <div className="admin-hotel-info">
                      <div className="admin-hotel-icon">
                        <Building2 size={21} />
                      </div>

                      <div>
                        <h3>
                          {payment.hotel_name || "Hotel name unavailable"}
                        </h3>

                        <span>
                          Submitted {formatDate(payment.created_at)}
                        </span>
                      </div>
                    </div>

                    <span className="admin-payment-status">
                      <span />
                      PENDING
                    </span>
                  </div>

                  <div className="admin-payment-details">
                    <div>
                      <span>PAYMENT REFERENCE</span>

                      <button
                        type="button"
                        onClick={() =>
                          copyReference(payment.payment_reference)
                        }
                        disabled={!payment.payment_reference}
                      >
                        {payment.payment_reference || "Unavailable"}
                        <Copy size={14} />
                      </button>
                    </div>

                    <div>
                      <span>BANK TRANSFER REFERENCE</span>

                      <button
                        type="button"
                        onClick={() =>
                          copyReference(
                            payment.bank_transfer_reference
                          )
                        }
                        disabled={!payment.bank_transfer_reference}
                      >
                        {payment.bank_transfer_reference || "Unavailable"}
                        <Copy size={14} />
                      </button>
                    </div>

                    <div>
                      <span>SENDER NAME</span>
                      <strong>
                        {payment.sender_name || "Not provided"}
                      </strong>
                    </div>

                    <div>
                      <span>AMOUNT</span>

                      <strong className="admin-payment-amount">
                        {formatMoney(payment.amount_ngn)}
                      </strong>
                    </div>
                  </div>

                  <div className="admin-payment-card-footer">
                    <span>
                      MANUAL BANK TRANSFER · NGN
                    </span>

                    <div>
                      <button
                        type="button"
                        className="admin-reject-button"
                        onClick={() =>
                          openAction(payment, "reject")
                        }
                        disabled={Boolean(processingId)}
                      >
                        <XCircle size={16} />
                        Reject
                      </button>

                      <button
                        type="button"
                        className="admin-verify-button"
                        onClick={() =>
                          openAction(payment, "verify")
                        }
                        disabled={Boolean(processingId)}
                      >
                        <CheckCircle2 size={16} />
                        Verify Payment
                        <ArrowUpRight size={15} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="admin-dashboard-footer">
          <span>HOSPIQ SUPER ADMINISTRATION</span>
          <span>POWERED BY JOMA'S MEDIA</span>
        </footer>
      </section>

      {selectedPayment && (
        <div
          className="admin-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeAction();
            }
          }}
        >
          <section
            className="admin-action-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-action-title"
          >
            <button
              type="button"
              className="admin-modal-close"
              onClick={() => closeAction()}
              disabled={Boolean(processingId)}
              aria-label="Close dialog"
            >
              ×
            </button>

            {actionType === "verify" ? (
              <>
                <div className="admin-modal-icon verify">
                  <ShieldCheck size={25} />
                </div>

                <h2 id="admin-action-title">
                  Verify Bank Payment
                </h2>

                <p>
                  You are about to activate the licence for{" "}
                  <strong>
                    {selectedPayment.hotel_name || "this hotel"}
                  </strong>.
                </p>

                <div className="admin-modal-payment-summary">
                  <span>TRANSFER REFERENCE</span>

                  <strong>
                    {selectedPayment.bank_transfer_reference || "Unavailable"}
                  </strong>

                  <span>AMOUNT</span>

                  <strong>
                    {formatMoney(selectedPayment.amount_ngn)}
                  </strong>
                </div>

                <label className="admin-confirmation-check">
                  <input
                    type="checkbox"
                    checked={bankConfirmed}
                    onChange={(event) =>
                      setBankConfirmed(event.target.checked)
                    }
                  />

                  <span>
                    I have independently checked the actual OPay
                    bank transaction and confirmed that the
                    NGN 100,000 payment was received.
                  </span>
                </label>

                <label className="admin-modal-label">
                  VERIFICATION NOTES (OPTIONAL)
                </label>

                <textarea
                  value={verificationNotes}
                  onChange={(event) =>
                    setVerificationNotes(event.target.value)
                  }
                  placeholder="Add internal verification details..."
                  maxLength={500}
                />

                <button
                  type="button"
                  className="admin-modal-primary"
                  onClick={handleVerify}
                  disabled={
                    !bankConfirmed ||
                    Boolean(processingId)
                  }
                >
                  {processingId ? (
                    <LoaderCircle
                      className="admin-spin"
                      size={18}
                    />
                  ) : (
                    <CheckCircle2 size={18} />
                  )}

                  CONFIRM AND ACTIVATE LICENCE
                </button>
              </>
            ) : (
              <>
                <div className="admin-modal-icon reject">
                  <AlertTriangle size={25} />
                </div>

                <h2 id="admin-action-title">
                  Reject Payment
                </h2>

                <p>
                  Provide a clear reason for rejecting this
                  submission from{" "}
                  <strong>
                    {selectedPayment.hotel_name || "this hotel"}
                  </strong>.
                </p>

                <label className="admin-modal-label">
                  REJECTION REASON
                </label>

                <textarea
                  value={rejectionReason}
                  onChange={(event) =>
                    setRejectionReason(event.target.value)
                  }
                  placeholder="Explain why this payment cannot be verified..."
                  maxLength={500}
                  required
                />

                <button
                  type="button"
                  className="admin-modal-danger"
                  onClick={handleReject}
                  disabled={
                    !rejectionReason.trim() ||
                    Boolean(processingId)
                  }
                >
                  {processingId ? (
                    <LoaderCircle
                      className="admin-spin"
                      size={18}
                    />
                  ) : (
                    <XCircle size={18} />
                  )}

                  CONFIRM PAYMENT REJECTION
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
