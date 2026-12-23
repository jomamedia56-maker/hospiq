
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ShieldCheck, LockKeyhole, Mail, ArrowRight, LoaderCircle } from "lucide-react";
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

    setError("");
    setLoading(true);

    try {
      const { data, error: authError } =
        await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password
        });

      if (authError) throw authError;

      if (!data.session) {
        throw new Error("Authentication session could not be created.");
      }

      // The backend independently checks the user's Super Admin ID.
      await apiRequest("/api/admin/license-payments");

      navigate("/admin/payments", { replace: true });

    } catch (err) {
      if (err.message?.includes("403")) {
        setError("This account is not authorised to access HOSPIQ Super Admin.");
      } else if (
        err.message?.toLowerCase().includes("invalid login") ||
        err.message?.toLowerCase().includes("invalid credentials")
      ) {
        setError("Incorrect email or password.");
      } else {
        setError(
          err.message || "Unable to sign in. Please try again."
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
          <label htmlFor="admin-email">EMAIL ADDRESS</label>

          <div className="admin-login-input">
            <Mail size={18} />
            <input
              id="admin-email"
              type="email"
              placeholder="Administrator email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
            />
          </div>

          <label htmlFor="admin-password">PASSWORD</label>

          <div className="admin-login-input">
            <LockKeyhole size={18} />
            <input
              id="admin-password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <div className="admin-login-error" role="alert">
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
                <LoaderCircle size={18} className="admin-spin" />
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
          <span>Protected administrator environment</span>
        </div>
      </section>

      <footer className="admin-login-credit">
        HOSPIQ · POWERED BY JOMA'S MEDIA
      </footer>
    </main>
  );
}
