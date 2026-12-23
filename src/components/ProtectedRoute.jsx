
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { LoaderCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-loading-screen">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{
            duration: 1,
            repeat: Infinity,
            ease: "linear"
          }}
        >
          <LoaderCircle size={38} color="#003bff" />
        </motion.div>

        <h3>HOSPIQ</h3>
        <p>Securing your workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  return <Outlet />;
}
