
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  AlertCircle,
  LoaderCircle
} from "lucide-react";

import { supabase } from "../lib/supabase";
import "./AuthCallback.css";

export default function AuthCallback() {
  const [status, setStatus] = useState("checking");
  const [message, setMessage] = useState(
    "Verifying your email address..."
  );

  useEffect(() => {
    let active = true;

    async function verifyAccount() {
      if (!supabase) {
        throw new Error(
          "Authentication is not configured yet."
        );
      }

      const url = new URL(window.location.href);
      const params = url.searchParams;

      const authError =
        params.get("error_description") ||
        params.get("error");

      if (authError) {
        throw new Error(
          decodeURIComponent(authError.replace(/\+/g, " "))
        );
      }

      const code = params.get("code");
      const tokenHash = params.get("token_hash");
      const type = params.get("type");

      if (code) {
        const { error } =
          await supabase.auth.exchangeCodeForSession(code);

        if (error) throw error;
      } else if (tokenHash && type) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type
        });

        if (error) throw error;
      }

      const { data, error } =
        await supabase.auth.getUser();

      if (error) throw error;

      if (!data.user) {
        throw new Error(
          "We could not confirm your account. Please request a new verification link."
        );
      }

      if (!data.user.email_confirmed_at) {
        throw new Error(
          "Your email address has not been verified yet."
        );
      }

      if (active) {
        setStatus("success");
        setMessage(
          "Your email has been verified successfully. Your hotel workspace registration is being prepared."
        );
      }
    }

    verifyAccount().catch((error) => {
      if (active) {
        setStatus("error");
        setMessage(
          error.message ||
          "Verification could not be completed."
        );
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const isSuccess = status === "success";

  return (
    <main className="auth-callback-page">
      <motion.div
        className="auth-callback-card"
        initial={{ opacity: 0, y: 35, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6 }}
      >
        <motion.div
          className={`auth-callback-icon ${status}`}
          animate={
            status === "checking"
              ? { rotate: 360 }
              : { scale: [0.8, 1.08, 1] }
          }
          transition={
            status === "checking"
              ? {
                  duration: 1.5,
                  repeat: Infinity,
                  ease: "linear"
                }
              : { duration: 0.6 }
          }
        >
          {status === "checking" && (
            <LoaderCircle size={38} />
          )}

          {isSuccess && <CheckCircle2 size={42} />}

          {status === "error" && (
            <AlertCircle size={42} />
          )}
        </motion.div>

        <h1>
          {status === "checking"
            ? "Verifying Your Email"
            : isSuccess
              ? "Email Verified!"
              : "Verification Failed"}
        </h1>

        <p>{message}</p>

        {status !== "checking" && (
          <Link
            to={isSuccess ? "/login" : "/register"}
            className="auth-callback-button"
          >
            {isSuccess
              ? "Continue to Sign In"
              : "Return to Registration"}
          </Link>
        )}

        <div className="auth-callback-footer">
          Powered by <strong>JOMA'S MEDIA</strong>
        </div>
      </motion.div>
    </main>
  );
}
