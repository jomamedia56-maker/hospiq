
import "./AuthCallback.css";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, AlertCircle, LoaderCircle } from "lucide-react";
import { supabase } from "../lib/supabase";

export default function AuthCallback() {
  const [status, setStatus] = useState("checking");
  const [message, setMessage] = useState(
    "Verifying your email address..."
  );

  useEffect(() => {
    let active = true;

    async function verifyAccount() {
      if (!supabase) {
        if (active) {
          setStatus("error");
          setMessage("Authentication is not configured yet.");
        }
        return;
      }

      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        if (!data.session?.user) {
          throw new Error(
            "Your verification link may have expired or already been used."
          );
        }

        const { data: userData, error: userError } =
          await supabase.auth.getUser();

        if (userError || !userData.user) {
          throw new Error("We could not confirm your account.");
        }

        if (active) {
          setStatus("success");
          setMessage(
            "Your email has been verified. Your hotel workspace registration is being prepared."
          );
        }
      } catch (error) {
        if (active) {
          setStatus("error");
          setMessage(
            error.message || "Verification could not be completed."
          );
        }
      }
    }

    verifyAccount();

    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="auth-callback">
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
              : { scale: [0.85, 1.08, 1] }
          }
          transition={
            status === "checking"
              ? { duration: 2, repeat: Infinity, ease: "linear" }
              : { duration: 0.5 }
          }
        >
          {status === "checking" && <LoaderCircle size={34} />}
          {status === "success" && <CheckCircle2 size={38} />}
          {status === "error" && <AlertCircle size={38} />}
        </motion.div>

        <p className="auth-callback-brand">HOSPIQ</p>

        <h1>
          {status === "checking" && "Verifying your email"}
          {status === "success" && "Email verified"}
          {status === "error" && "Verification unsuccessful"}
        </h1>

        <p className="auth-callback-message">{message}</p>

        {status === "success" && (
          <p className="auth-callback-note">
            Your next step will be signing in to access your hotel workspace.
          </p>
        )}

        <Link to="/" className="auth-callback-link">
          Return to HOSPIQ
        </Link>

        <footer>
          Powered by <strong>JOMA'S MEDIA</strong>
        </footer>
      </motion.div>
    </main>
  );
}
