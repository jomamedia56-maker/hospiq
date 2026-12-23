
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  ShieldCheck,
  LockKeyhole,
  Mail,
  ArrowRight,
  LoaderCircle
} from "lucide-react";

import { supabase } from "../lib/supabase";
import { apiRequest } from "../lib/api";

import "./AdminLogin.css";

export default function AdminLogin() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (event) => {
    event.preventDefault();

    if (loading) return;

    setError("");
    setLoading(true);

    try {
      const { data, error: authError } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password
        });

      if (authError) {
        const message = authError.message?.toLowerCase() || "";

        if (
          message.includes("invalid login") ||
          message.includes("invalid credentials")
        ) {
          throw new Error("INVALID_CREDENTIALS");
        }

        if (
          message.includes("email not confirmed") ||
          message.includes("email confirmation")
        ) {
          throw new Error("EMAIL_NOT_VERIFIED");
        }

        throw new Error("AUTHENTICATION_FAILED");
      }

      if (!data.session || !data.user) {
        throw new Error("SESSION_CREATION_FAILED");
      }

      // The Worker independently checks the authenticated user's UUID.
      await apiRequest("/api/admin/license-payments");

      navigate("/admin/payments", { replace: true });

    } catch (err) {
      const message = String(err.message || "").toLowerCase();

      if (
        message === "invalid_credentials" ||
        message.includes("invalid login") ||
        message.includes("invalid credentials")
      ) {
        setError("Incorrect email address or password.");
      } else if (
        message === "email_not_verified" ||
        message.includes("email not confirmed")
      ) {
        setError("Please verify your email address before signing in.");
      } else if (
        message.includes("forbidden") ||
        message.includes("not authorised") ||
        message.includes("not authorized") ||
        message.includes("super admin")
      ) {
        setError(
          "This account is not authorised to access HOSPIQ Super Admin."
        );

        // Remove the session if the backend explicitly denies admin access.
        await supabase.auth.signOut();
      } else if (
        message.includes("unauthorized") ||
        message.includes("unauthenticated") ||
        message.includes("session expired")
      ) {
        setError(
          "Your session could not be verified. Please sign in again."
        );

        await supabase.auth.signOut();
      } else if (
        message === "session_creation_failed"
      ) {
        setError("Authentication session could not be created.");
      } else {
        setError(
          "Unable to verify administrator access. Check your connection and try again."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="admin-login-page">
      <div className="admin-login-background">
        <div className="admin-glow admin-glow-one" />
        <div className="admin-glow admin-glow-two" />
      </div>

      <section className="admin-login-card">
        <div className="admin-login-brand">
          <div className="admin-login-logo">
            <ShieldCheck size={29} />
          </div>

          <span>HOSPIQ</span>
          <small>SUPER ADMINISTRATION</small>
        </div>

        <div className="admin-login-heading">
          <span className="admin-security-label">
            <LockKeyhole size={14} />
            RESTRICTED ACCESS
          </span>

          <h1>Welcome back.</h1>

          <p>
            Sign in with your authorised JOMA'S MEDIA
            administrator account.
          </p>
        </div>

        <form onSubmit={handleLogin}>
          <label htmlFor="admin-email">
            EMAIL ADDRESS
          </label>

          <div className="admin-login-input">
            <Mail size={18} />

            <input
              id="admin-email"
              type="email"
              placeholder="Administrator email"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              autoComplete="username"
              autoCapitalize="none"
              spellCheck="false"
              required
            />
          </div>

          <label htmlFor="admin-password">
            PASSWORD
          </label>

          <div className="admin-login-input">
            <LockKeyhole size={18} />

            <input
              id="admin-password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) =>
                setPassword(event.target.value)
              }
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <div
              className="admin-login-error"
              role="alert"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            className="admin-login-button"
            disabled={loading}
          >
            {loading ? (
              <>
                <LoaderCircle
                  size={18}
                  className="admin-spin"
                />
                VERIFYING ACCESS...
              </>
            ) : (
              <>
                SECURE SIGN IN
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div className="admin-login-footer">
          <ShieldCheck size={15} />
          <span>
            Protected administrator environment
          </span>
        </div>
      </section>

      <footer className="admin-login-credit">
        HOSPIQ · POWERED BY JOMA'S MEDIA
      </footer>
    </main>
  );
}
