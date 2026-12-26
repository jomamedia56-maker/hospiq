import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Lock,
  Eye,
  EyeOff,
  ShieldCheck,
  Hotel,
  ArrowRight
} from "lucide-react";
import { supabase } from "../lib/supabase";
import "./AuthCallback.css";

const MIN_PASSWORD_LENGTH = 12;

function friendlyAuthError(error) {
  const message = error?.message || "We could not verify this link.";

  if (/expired|invalid.*token|token.*invalid|otp_expired/i.test(message)) {
    return "This link has expired or has already been used. Please request a new link.";
  }

  if (/code verifier|pkce/i.test(message)) {
    return "This link could not be completed in this browser. Open it in the same browser where you requested it, or request a new link.";
  }

  if (/already registered|already confirmed/i.test(message)) {
    return "This email address has already been confirmed. You can sign in to HOSPIQ.";
  }

  return message;
}

function safeInternalPath(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/dashboard";
  }

  return value;
}

export default function AuthCallback() {
  const navigate = useNavigate();
  const started = useRef(false);

  const [status, setStatus] = useState("checking");
  const [flow, setFlow] = useState("unknown");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState(
    "Email verification is in progress. Please wait..."
  );

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  const [continuePath, setContinuePath] = useState("/dashboard");

  useEffect(() => {
    if (started.current) return;

    started.current = true;
    let active = true;

    async function initialise() {
      if (!supabase) {
        throw new Error(
          "Authentication is not configured. Please contact HOSPIQ support."
        );
      }

      const url = new URL(window.location.href);
      const params = url.searchParams;
      const hash = new URLSearchParams(
        url.hash.replace(/^#/, "")
      );

      const rawError =
        params.get("error_description") ||
        params.get("error") ||
        hash.get("error_description") ||
        hash.get("error");

      if (rawError) {
        throw new Error(rawError.replace(/\+/g, " "));
      }

      const requestedType = (
        params.get("type") ||
        hash.get("type") ||
        ""
      ).toLowerCase();

      const code = params.get("code");
      const tokenHash = params.get("token_hash");
      const token = params.get("token");

      const isInvite = requestedType === "invite";
      const isRecovery = requestedType === "recovery";
      const isMagicLink = requestedType === "magiclink";
      const isEmailChange = requestedType === "email_change";
      const isReauthentication =
        requestedType === "reauthentication";

      setContinuePath(
        safeInternalPath(params.get("next"))
      );

      /*
       * PKCE callback.
       * Supabase may also have processed the URL automatically
       * because detectSessionInUrl is enabled in the client.
       */
      if (code) {
        const { data: existing, error: existingError } =
          await supabase.auth.getSession();

        if (existingError) throw existingError;

        if (!existing.session) {
          const { error } =
            await supabase.auth.exchangeCodeForSession(code);

          if (error) throw error;
        }
      }

      /*
       * Token-hash callback.
       * Reauthentication uses the email OTP verification type.
       */
      if (tokenHash && requestedType) {
        const verificationType = isReauthentication
          ? "email"
          : requestedType;

        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: verificationType
        });

        if (error) throw error;
      } else if (token && isReauthentication) {
        const { error } = await supabase.auth.verifyOtp({
          token,
          type: "email"
        });

        if (error) throw error;
      }

      /*
       * Support implicit-flow links that return access and refresh
       * tokens in the URL hash.
       */
      let { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");

      if (
        !sessionData.session &&
        accessToken &&
        refreshToken
      ) {
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken
        });

        if (error) throw error;
        sessionData = data;
      }

      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;

      const user = userData.user;

      if (!user || !sessionData.session) {
        throw new Error(
          "We could not establish a secure session from this link. Please request a fresh email."
        );
      }

      if (!active) return;

      setEmail(user.email || "");

      /*
       * Staff invitation:
       * Keep the existing invitation password-creation behaviour.
       */
      if (isInvite) {
        setFlow("invite");
        setStatus("password");
        setMessage(
          "Your staff invitation has been verified. Create a secure password to activate your HOSPIQ staff account."
        );
      }

      /*
       * Password recovery:
       * The user must set a new password before returning to Login.
       */
      else if (isRecovery) {
        setFlow("recovery");
        setStatus("password");
        setMessage(
          "Your password reset link has been verified. Choose a new password for your HOSPIQ account."
        );
      }

      /*
       * Magic link:
       * Keep the authenticated session and continue to the dashboard.
       */
      else if (isMagicLink) {
        setFlow("magiclink");
        setStatus("success");
        setMessage(
          "Your sign-in link has been verified. You are being taken to your HOSPIQ workspace."
        );

        window.history.replaceState(
          {},
          document.title,
          window.location.pathname
        );

        navigate("/dashboard", { replace: true });
        return;
      }

      /*
       * Change email:
       * Keep the authenticated session and confirm the email update.
       */
      else if (isEmailChange) {
        setFlow("email_change");
        setStatus("success");
        setMessage(
          "Your email address has been successfully confirmed and updated."
        );
      }

      /*
       * Reauthentication:
       * Keep the verified session and return to the requested
       * internal destination.
       */
      else if (isReauthentication) {
        setFlow("reauthentication");
        setStatus("success");
        setMessage(
          "Your security verification was successful. You can now continue."
        );
      }

      /*
       * Confirm Signup:
       * Show verification success, sign out, and send the user
       * to Login.
       */
      else {
        setFlow("verification");
        setStatus("success");
        setMessage(
          "Your email verification was successful. Your HOSPIQ account is now ready. Continue to Login."
        );

        await supabase.auth.signOut();

        try {
          window.sessionStorage.setItem(
            "hospiq_auth_notice",
            "Your email has been verified successfully. You can now sign in to HOSPIQ."
          );
        } catch {
          // Login still works if browser storage is unavailable.
        }
      }

      window.history.replaceState(
        {},
        document.title,
        window.location.pathname
      );
    }

    initialise().catch(error => {
      if (active) {
        setStatus("error");
        setMessage(friendlyAuthError(error));
      }
    });

    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSetPassword(event) {
    event.preventDefault();

    if (password.length < MIN_PASSWORD_LENGTH) {
      setMessage(
        "Your password must contain at least 12 characters."
      );
      return;
    }

    if (password !== confirmPassword) {
      setMessage(
        "Your passwords do not match. Please check and try again."
      );
      return;
    }

    if (!supabase) return;

    setSaving(true);

    try {
      const { data, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!data.session) {
        throw new Error(
          "Your secure session has expired. Please request a new link."
        );
      }

      const { error } = await supabase.auth.updateUser({
        password
      });

      if (error) throw error;

      const { error: signOutError } =
        await supabase.auth.signOut();

      if (signOutError) throw signOutError;

      try {
        window.sessionStorage.setItem(
          "hospiq_auth_notice",
          flow === "invite"
            ? "Your HOSPIQ staff account is ready. Sign in using your email address and the password you just created."
            : "Your password has been changed successfully. Sign in with your new password."
        );
      } catch {
        // Continue to Login even if session storage is unavailable.
      }

      navigate("/login", { replace: true });
    } catch (error) {
      setMessage(friendlyAuthError(error));
    } finally {
      setSaving(false);
    }
  }

  function continueAfterVerification() {
    if (flow === "reauthentication") {
      navigate(continuePath, { replace: true });
      return;
    }

    if (flow === "email_change") {
      navigate("/dashboard", { replace: true });
      return;
    }

    navigate("/login", { replace: true });
  }

  const passwordFlow = status === "password";

  return (
    <main className="auth-callback-page">
      <motion.section
        className="auth-callback-card"
        initial={{ opacity: 0, y: 28, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.55 }}
      >
        <div className="auth-callback-brand">
          <span className="auth-callback-brand-icon">
            <Hotel size={22} />
          </span>
          <span>HOSPIQ<span>.</span></span>
        </div>

        <div className={`auth-callback-icon ${status}`}>
          {status === "checking" && (
            <LoaderCircle
              size={36}
              className="auth-callback-spinner"
            />
          )}

          {status === "success" && <CheckCircle2 size={40} />}

          {status === "error" && <AlertCircle size={40} />}

          {passwordFlow && <ShieldCheck size={38} />}
        </div>

        <span className="auth-callback-eyebrow">
          {passwordFlow
            ? flow === "invite"
              ? "STAFF INVITATION"
              : "ACCOUNT SECURITY"
            : flow === "email_change"
              ? "EMAIL UPDATE"
              : flow === "reauthentication"
                ? "SECURITY VERIFICATION"
                : "HOSPIQ ACCOUNT"}
        </span>

        <h1>
          {status === "checking"
            ? "Verifying your link"
            : status === "success"
              ? flow === "email_change"
                ? "Email updated!"
                : flow === "reauthentication"
                  ? "Verification successful!"
                  : flow === "magiclink"
                    ? "Welcome to HOSPIQ!"
                    : "Email verified!"
              : status === "error"
                ? "Link verification failed"
                : flow === "invite"
                  ? "Create your password"
                  : "Choose a new password"}
        </h1>

        <p className="auth-callback-message">
          {message}
        </p>

        {email && passwordFlow && (
          <div className="auth-callback-email">
            <span>ACCOUNT EMAIL</span>
            <strong>{email}</strong>
          </div>
        )}

        {passwordFlow && (
          <form
            className="auth-callback-form"
            onSubmit={handleSetPassword}
          >
            <label htmlFor="new-password">
              NEW PASSWORD
            </label>

            <div className="auth-callback-input">
              <Lock size={18} />

              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="At least 12 characters"
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                required
                disabled={saving}
              />

              <button
                type="button"
                onClick={() => setShowPassword(value => !value)}
                aria-label={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                {showPassword
                  ? <EyeOff size={18} />
                  : <Eye size={18} />}
              </button>
            </div>

            <label htmlFor="confirm-password">
              CONFIRM PASSWORD
            </label>

            <div className="auth-callback-input">
              <Lock size={18} />

              <input
                id="confirm-password"
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={event => setConfirmPassword(event.target.value)}
                placeholder="Enter your password again"
                minLength={MIN_PASSWORD_LENGTH}
                autoComplete="new-password"
                required
                disabled={saving}
              />

              <button
                type="button"
                onClick={() => setShowConfirm(value => !value)}
                aria-label={
                  showConfirm ? "Hide password" : "Show password"
                }
              >
                {showConfirm
                  ? <EyeOff size={18} />
                  : <Eye size={18} />}
              </button>
            </div>

            <small className="auth-callback-hint">
              Use at least 12 characters. Never share your password.
            </small>

            <button
              className="auth-callback-button"
              type="submit"
              disabled={saving}
            >
              {saving ? (
                <>
                  <LoaderCircle
                    size={18}
                    className="auth-callback-spinner"
                  />
                  Saving password...
                </>
              ) : (
                <>
                  Save password and continue
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        )}

        {status === "success" && flow !== "magiclink" && (
          <button
            type="button"
            className="auth-callback-button"
            onClick={continueAfterVerification}
          >
            {flow === "reauthentication"
              ? "Continue"
              : flow === "email_change"
                ? "Go to Dashboard"
                : "Continue to Sign In"}
            <ArrowRight size={18} />
          </button>
        )}

        {status === "error" && (
          <Link
            to="/login"
            className="auth-callback-button"
          >
            Return to Sign In
            <ArrowRight size={18} />
          </Link>
        )}

        <div className="auth-callback-footer">
          <span>
            Powered by <strong>JOMA'S MEDIA</strong>
          </span>
          <span>Developed by JOMA'S MEDIA</span>
        </div>
      </motion.section>
    </main>
  );
}
