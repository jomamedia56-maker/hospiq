import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Hotel,
  Mail,
  ArrowRight,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  ShieldCheck
} from "lucide-react";
import { supabase } from "../lib/supabase";
import "./ForgotPassword.css";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage(null);

    if (!supabase) {
      setMessage({
        type: "error",
        text: "Authentication is not configured. Please contact HOSPIQ support."
      });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setMessage({
        type: "error",
        text: "Enter the email address connected to your HOSPIQ account."
      });
      return;
    }

    setLoading(true);

    try {
      const redirectTo =
        `${window.location.origin}/auth/callback?type=recovery`;

      const { error } =
        await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo
        });

      if (error) throw error;

      setMessage({
        type: "success",
        text: "If an account exists for this email address, a password reset link has been sent. Check your inbox and follow the instructions."
      });
    } catch (error) {
      setMessage({
        type: "error",
        text: error.message || "We could not send your password reset email. Please try again."
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="forgot-page">
      <motion.section
        className="forgot-card"
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55 }}
      >
        <Link to="/" className="forgot-brand">
          <span className="forgot-logo">
            <Hotel size={23} />
          </span>
          <strong>HOSPIQ<span>.</span></strong>
        </Link>

        <div className="forgot-icon">
          <ShieldCheck size={30} />
        </div>

        <span className="forgot-eyebrow">
          ACCOUNT RECOVERY
        </span>

        <h1>Forgot your password?</h1>

        <p className="forgot-description">
          Enter the email address associated with your HOSPIQ account.
          We'll send you a secure link to create a new password.
        </p>

        {message && (
          <div className={`forgot-message ${message.type}`}>
            {message.type === "success"
              ? <CheckCircle2 size={20} />
              : <AlertCircle size={20} />}
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label htmlFor="forgot-email">
            EMAIL ADDRESS
          </label>

          <div className="forgot-input">
            <Mail size={19} />

            <input
              id="forgot-email"
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={event => setEmail(event.target.value)}
              autoComplete="email"
              required
              disabled={loading}
            />
          </div>

          <button
            className="forgot-submit"
            type="submit"
            disabled={loading}
          >
            {loading ? (
              <>
                <LoaderCircle
                  size={19}
                  className="forgot-spinner"
                />
                Sending reset link...
              </>
            ) : (
              <>
                Send Password Reset Link
                <ArrowRight size={19} />
              </>
            )}
          </button>
        </form>

        <Link to="/login" className="forgot-back">
          Back to Sign In
        </Link>

        <footer className="forgot-footer">
          <span>
            Powered by <strong>JOMA'S MEDIA</strong>
          </span>
          <span>Developed by JOMA'S MEDIA</span>
        </footer>
      </motion.section>
    </main>
  );
}
