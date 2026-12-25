import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, AlertCircle, LoaderCircle, Lock, Eye, EyeOff, ShieldCheck, Hotel, ArrowRight } from "lucide-react";
import { supabase } from "../lib/supabase";
import "./AuthCallback.css";

const MIN_PASSWORD_LENGTH = 12;

function friendlyAuthError(error) {
  const message = error?.message || "We could not verify this link.";
  if (/expired|invalid.*token|token.*invalid|otp_expired/i.test(message)) {
    return "This invitation or verification link has expired or has already been used. Ask your hotel owner or manager to send a new invitation.";
  }
  if (/code verifier|pkce/i.test(message)) {
    return "This link could not be completed in this browser. Open the invitation on the same device and browser, or request a new link.";
  }
  return message;
}

export default function AuthCallback() {
  const navigate = useNavigate();
  const started = useRef(false);
  const [status, setStatus] = useState("checking");
  const [flow, setFlow] = useState("unknown");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("Securing your invitation...");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let active = true;

    async function initialise() {
      if (!supabase) throw new Error("Authentication is not configured. Please contact HOSPIQ support.");
      const url = new URL(window.location.href);
      const params = url.searchParams;
      const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
      const rawError = params.get("error_description") || params.get("error");
      if (rawError) throw new Error(rawError.replace(/\+/g, " "));

      const type = (params.get("type") || hash.get("type") || "").toLowerCase();
      const isInvite = type === "invite";
      const isRecovery = type === "recovery";
      const code = params.get("code");
      const tokenHash = params.get("token_hash");

      if (code) {
        const { data: existing } = await supabase.auth.getSession();
        if (!existing.session) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        }
      } else if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error) throw error;
      }

      let { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session && hash.get("access_token") && hash.get("refresh_token")) {
        const { data, error } = await supabase.auth.setSession({
          access_token: hash.get("access_token"),
          refresh_token: hash.get("refresh_token")
        });
        if (error) throw error;
        sessionData = data;
      }

      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!userData.user || !sessionData.session) {
        throw new Error("We could not establish a secure session from this link. Please request a fresh invitation.");
      }
      if (!active) return;

      setEmail(userData.user.email || "");
      setFlow(isInvite ? "invite" : isRecovery ? "recovery" : "verification");
      if (isInvite || isRecovery) {
        setStatus("password");
        setMessage(isInvite
          ? "Your invitation is verified. Create a secure password to activate your HOSPIQ staff account."
          : "Your password reset link is verified. Choose a new password to secure your account.");
      } else {
        setStatus("success");
        setMessage("Your email address has been verified successfully. You can now sign in to HOSPIQ.");
        await supabase.auth.signOut();
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    initialise().catch(error => {
      if (active) {
        setStatus("error");
        setMessage(friendlyAuthError(error));
      }
    });
    return () => { active = false; };
  }, []);

  async function handleSetPassword(event) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) {
      setMessage("Use at least 12 characters for your password.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("The passwords do not match. Please check and try again.");
      return;
    }
    if (!supabase) return;
    setSaving(true);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session) throw new Error("Your secure session has expired. Please request a new link.");
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      window.sessionStorage.setItem("hospiq_auth_notice",
        flow === "invite"
          ? "Your HOSPIQ staff account is ready. Sign in using your email address and the password you just created."
          : "Your password has been changed successfully. Sign in with your new password.");
      navigate("/login", { replace: true });
    } catch (error) {
      setMessage(friendlyAuthError(error));
    } finally {
      setSaving(false);
    }
  }

  const passwordFlow = status === "password";
  return (
    <main className="auth-callback-page">
      <motion.section className="auth-callback-card"
        initial={{ opacity: 0, y: 28, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55 }}>
        <div className="auth-callback-brand">
          <span className="auth-callback-brand-icon"><Hotel size={22} /></span>
          <span>HOSPIQ<span>.</span></span>
        </div>
        <div className={`auth-callback-icon ${status}`}>
          {status === "checking" && <LoaderCircle size={36} className="auth-callback-spinner" />}
          {status === "success" && <CheckCircle2 size={40} />}
          {status === "error" && <AlertCircle size={40} />}
          {passwordFlow && <ShieldCheck size={38} />}
        </div>
        <span className="auth-callback-eyebrow">
          {passwordFlow ? (flow === "invite" ? "STAFF INVITATION" : "ACCOUNT SECURITY") : "HOSPIQ ACCOUNT"}
        </span>
        <h1>{status === "checking" ? "Verifying your link"
          : status === "success" ? "Email verified!"
          : status === "error" ? "Link verification failed"
          : flow === "invite" ? "Create your password" : "Choose a new password"}</h1>
        <p className="auth-callback-message">{message}</p>

        {email && passwordFlow && <div className="auth-callback-email">
          <span>ACCOUNT EMAIL</span><strong>{email}</strong>
        </div>}

        {passwordFlow && <form className="auth-callback-form" onSubmit={handleSetPassword}>
          <label htmlFor="new-password">NEW PASSWORD</label>
          <div className="auth-callback-input">
            <Lock size={18} />
            <input id="new-password" type={showPassword ? "text" : "password"}
              value={password} onChange={e => setPassword(e.target.value)}
              placeholder="At least 12 characters" minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password" required disabled={saving} />
            <button type="button" onClick={() => setShowPassword(v => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}>
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <label htmlFor="confirm-password">CONFIRM PASSWORD</label>
          <div className="auth-callback-input">
            <Lock size={18} />
            <input id="confirm-password" type={showConfirm ? "text" : "password"}
              value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}
              placeholder="Enter your password again" minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password" required disabled={saving} />
            <button type="button" onClick={() => setShowConfirm(v => !v)}
              aria-label={showConfirm ? "Hide password" : "Show password"}>
              {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <small className="auth-callback-hint">Use at least 12 characters. Never share your password.</small>
          <button className="auth-callback-button" type="submit" disabled={saving}>
            {saving ? <><LoaderCircle size={18} className="auth-callback-spinner" /> Saving password...</>
              : <>Save password and continue <ArrowRight size={18} /></>}
          </button>
        </form>}

        {status === "success" && <Link to="/login" className="auth-callback-button">Continue to Sign In <ArrowRight size={18} /></Link>}
        {status === "error" && <Link to="/login" className="auth-callback-button">Return to Sign In <ArrowRight size={18} /></Link>}
        <div className="auth-callback-footer">
          <span>Powered by <strong>JOMA'S MEDIA</strong></span>
          <span>Developed by JOMA'S MEDIA</span>
        </div>
      </motion.section>
    </main>
  );
}
