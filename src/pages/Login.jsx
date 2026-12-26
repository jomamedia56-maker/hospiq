
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Mail,
  Lock,
  ArrowRight,
  LoaderCircle,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Hotel,
  ShieldCheck,
  Sparkles
} from "lucide-react";

import { supabase } from "../lib/supabase";
import { API_BASE_URL } from "../lib/runtime";
import "./Login.css";


export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    try {
      const notice = window.sessionStorage.getItem(
        "hospiq_auth_notice"
      );

      if (notice) {
        setMessage({
          type: "success",
          text: notice
        });

        window.sessionStorage.removeItem(
          "hospiq_auth_notice"
        );
      }
    } catch {
      // Storage may be unavailable.
    }
  }, []);

  async function handleLogin(event) {
    event.preventDefault();
    setMessage(null);

    if (!supabase) {
      setMessage({
        type: "error",
        text: "Authentication is not configured yet."
      });
      return;
    }

    if (!email.trim() || !password) {
      setMessage({
        type: "error",
        text: "Please enter your email and password."
      });
      return;
    }

    setLoading(true);

    try {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password
        });

      if (error) throw error;

      if (!data.session || !data.user) {
        throw new Error(
          "Unable to establish your session. Please try again."
        );
      }

      const headers = {
        Authorization: `Bearer ${data.session.access_token}`,
        Accept: "application/json"
      };

      // Confirm that the authenticated account has a workspace.
      const response = await fetch(`${API_BASE_URL}/api/me`, {
        method: "GET",
        headers
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        const diagnostic = result.diagnostic
          ? ` | Diagnostic: ${JSON.stringify(result.diagnostic)}`
          : "";

        throw new Error(
          (result.error ||
            "Your account was authenticated, but HOSPIQ could not load your workspace.") +
            diagnostic
        );
      }

      if (
        !result.workspaces ||
        result.workspaces.length === 0
      ) {
        throw new Error(
          "Your account is verified, but no hotel workspace is linked to it. Please contact HOSPIQ support."
        );
      }

      // Trigger the deduplicated welcome email.
      // Failure here must never block a valid login.
      try {
        await fetch(`${API_BASE_URL}/api/welcome-email`, {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({})
        });
      } catch (emailError) {
        console.warn(
          "HOSPIQ welcome email request could not be completed:",
          emailError?.message || "Unknown error"
        );
      }

      navigate("/dashboard", {
        replace: true
      });

    } catch (error) {
      setMessage({
        type: "error",
        text:
          error.message ||
          "Unable to sign in. Please try again."
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">

      <div className="login-background-glow login-glow-one" />
      <div className="login-background-glow login-glow-two" />

      <motion.div
        className="login-layout"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.65,
          ease: "easeOut"
        }}
      >

        <section className="login-showcase">

          <Link to="/" className="login-brand">
            <span className="login-brand-icon">
              <Hotel size={25} />
            </span>

            <span>
              HOSPIQ
              <span className="login-brand-dot">.</span>
            </span>
          </Link>

          <div className="login-showcase-content">

            <span className="login-eyebrow">
              <Sparkles size={14} />
              SMARTER HOSPITALITY MANAGEMENT
            </span>

            <h1>
              Welcome to a
              <span> better way</span> to manage hospitality.
            </h1>

            <p>
              Bring your hotel operations together in one
              organised workspace. Manage rooms, reservations,
              guests and daily activities with greater clarity
              and control.
            </p>

            <div className="login-benefits">

              <div>
                <span className="login-benefit-icon">
                  <Hotel size={18} />
                </span>

                <span>
                  <strong>Organised operations</strong>
                  <small>
                    Keep essential hotel activities connected.
                  </small>
                </span>
              </div>

              <div>
                <span className="login-benefit-icon">
                  <ShieldCheck size={18} />
                </span>

                <span>
                  <strong>Workspace access</strong>
                  <small>
                    Access your hotel workspace securely.
                  </small>
                </span>
              </div>

            </div>
          </div>

          <div className="login-showcase-quote">
            “Hospitality is not just about serving guests.
            It is about creating experiences worth remembering.”
          </div>

          <div className="login-showcase-footer">
            <span>
              EVERY STAY. EVERY DETAIL. UNDER CONTROL.
            </span>

            <span>HOSPIQ BY JOMA'S MEDIA</span>
          </div>

        </section>

        <section className="login-form-panel">

          <div className="login-form-inner">

            <div className="login-mobile-brand">
              <span className="login-brand-icon">
                <Hotel size={23} />
              </span>

              <strong>
                HOSPIQ<span>.</span>
              </strong>
            </div>

            <div className="login-heading">
              <span className="login-heading-label">
                YOUR HOTEL WORKSPACE
              </span>

              <h2>Welcome back</h2>

              <p>
                Sign in to continue managing your hotel.
              </p>
            </div>

            {message && (
              <div
                className={`login-message ${message.type}`}
                role="alert"
              >
                {message.type === "success" ? (
                  <CheckCircle2 size={19} />
                ) : (
                  <AlertCircle size={19} />
                )}

                <span>{message.text}</span>
              </div>
            )}

            <form
              className="login-form"
              onSubmit={handleLogin}
            >

              <div className="login-field">
                <label htmlFor="email">
                  EMAIL ADDRESS
                </label>

                <div className="login-input-wrap">
                  <Mail size={19} />

                  <input
                    id="email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={event =>
                      setEmail(event.target.value)
                    }
                    autoComplete="email"
                    required
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="login-field">

                <div className="login-password-label">
                  <label htmlFor="password">
                    PASSWORD
                  </label>

                  <Link to="/forgot-password">
                    Forgot password?
                  </Link>
                </div>

                <div className="login-input-wrap">
                  <Lock size={19} />

                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={event =>
                      setPassword(event.target.value)
                    }
                    autoComplete="current-password"
                    required
                    disabled={loading}
                  />

                  <button
                    type="button"
                    className="login-password-toggle"
                    onClick={() =>
                      setShowPassword(!showPassword)
                    }
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                  >
                    {showPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>
                </div>

              </div>

              <button
                type="submit"
                className="login-submit"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <LoaderCircle
                      size={19}
                      className="login-spinner"
                    />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In to HOSPIQ
                    <ArrowRight size={19} />
                  </>
                )}
              </button>

            </form>

            <div className="login-register-prompt">
              <span>New to HOSPIQ?</span>
              <Link to="/register">
                Register your hotel
              </Link>
            </div>

            <div className="login-security-note">
              <ShieldCheck size={17} />
              <span>
                Your hotel workspace is protected by secure
                authentication.
              </span>
            </div>

            <div className="login-bottom-branding">
              <span>
                Powered by <strong>JOMA'S MEDIA</strong>
              </span>

              <span>Developed by JOMA'S MEDIA</span>
            </div>

          </div>

        </section>

      </motion.div>

    </main>
  );
}
