
import { useState } from "react";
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
  CheckCircle2
} from "lucide-react";
import { supabase } from "../lib/supabase";
import "./Login.css";

const API_URL = window.location.origin;

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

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

      const response = await fetch(`${API_URL}/api/me`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
          Accept: "application/json"
        }
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.error ||
          "Your account was authenticated, but HOSPIQ could not load your workspace."
        );
      }

      setMessage({
        type: "success",
        text: "Sign-in successful. Opening your workspace..."
      });

      navigate("/dashboard", { replace: true });

    } catch (error) {
      setMessage({
        type: "error",
        text: error.message ||
          "Unable to sign in. Please try again."
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <motion.section
        className="login-card"
        initial={{ opacity: 0, y: 35, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.65 }}
      >
        <div className="login-brand">
          <div className="login-logo">H</div>
          <span>HOSPIQ</span>
        </div>

        <p className="login-eyebrow">WELCOME BACK</p>

        <h1>Sign in to your workspace.</h1>

        <p className="login-description">
          Manage your hotel operations from one secure place.
        </p>

        {message && (
          <motion.div
            className={`login-message ${message.type}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {message.type === "success"
              ? <CheckCircle2 size={19} />
              : <AlertCircle size={19} />}
            <span>{message.text}</span>
          </motion.div>
        )}

        <form onSubmit={handleLogin}>
          <label className="login-field">
            <span>Email Address</span>

            <div className="login-input-wrap">
              <Mail size={19} />

              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={event => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </div>
          </label>

          <label className="login-field">
            <span>Password</span>

            <div className="login-input-wrap">
              <Lock size={19} />

              <input
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />

              <button
                type="button"
                className="login-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                {showPassword
                  ? <EyeOff size={18} />
                  : <Eye size={18} />}
              </button>
            </div>
          </label>

          <button
            className="login-submit"
            type="submit"
            disabled={loading}
          >
            {loading ? (
              <>
                <LoaderCircle
                  className="login-spinner"
                  size={19}
                />
                Signing in...
              </>
            ) : (
              <>
                Sign In
                <ArrowRight size={19} />
              </>
            )}
          </button>
        </form>

        <p className="login-register">
          New to HOSPIQ?{" "}
          <Link to="/register">Register your hotel</Link>
        </p>

        <footer>
          Developed by <strong>JOMA'S MEDIA</strong>
          <br />
          Powered by <strong>JOMA'S MEDIA</strong>
        </footer>
      </motion.section>
    </main>
  );
}
