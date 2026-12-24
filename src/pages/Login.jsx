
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

      const response = await fetch(`${API_URL}/api/me`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
          Accept: "application/json"
        }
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

      if (!result.workspaces || result.workspaces.length === 0) {
        throw new Error(
          "Your account is verified, but no hotel workspace is linked to it. Please contact HOSPIQ support."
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
      <motion.div
        className="login-card"
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="login-header">
          <h1>HOSPIQ</h1>
          <p>Hotel Operations, Simplified.</p>
          <h2>Welcome Back</h2>
          <p>Sign in to access your hotel workspace.</p>
        </div>

        {message && (
          <div
            className={`login-message ${message.type}`}
            role="alert"
            style={{
              overflowWrap: "anywhere",
              whiteSpace: "pre-wrap"
            }}
          >
            {message.type === "success" ? (
              <CheckCircle2 size={18} />
            ) : (
              <AlertCircle size={18} />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <div className="input-wrapper">
              <Mail size={18} />
              <input
                id="email"
                type="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                disabled={loading}
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="input-wrapper">
              <Lock size={18} />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
                disabled={loading}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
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
                <LoaderCircle size={18} className="spin" />
                Signing in...
              </>
            ) : (
              <>
                Sign In
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>

        <div className="login-footer">
          <p>
            Don't have a hotel account?{" "}
            <Link to="/register">Register your hotel</Link>
          </p>

          <p>
            <Link to="/forgot-password">Forgot password?</Link>
          </p>
        </div>

        <div className="login-branding">
          <p>Powered by JOMA’S MEDIA</p>
          <small>Developed by JOMA’S MEDIA</small>
        </div>
      </motion.div>
    </main>
  );
}
