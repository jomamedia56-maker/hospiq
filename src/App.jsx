
import { Routes, Route, Navigate } from "react-router-dom";
import { motion } from "framer-motion";

import Register from "./pages/Register";
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";

import { AuthProvider } from "./context/AuthContext";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import ProtectedRoute from "./components/ProtectedRoute";

import "./App.css";

const messages = [
  "SMART HOTEL MANAGEMENT",
  "EVERY STAY. EVERY DETAIL.",
  "HOSPIQ BY JOMA'S MEDIA",
  "SIMPLIFY YOUR HOTEL OPERATIONS",
  "SMARTER HOSPITALITY MANAGEMENT"
];

function Home() {
  return (
    <main className="hospiq-home">
      <motion.div
        className="hospiq-glow glow-one"
        animate={{
          scale: [1, 1.25, 1],
          opacity: [0.2, 0.4, 0.2]
        }}
        transition={{ duration: 6, repeat: Infinity }}
      />

      <motion.div
        className="hospiq-glow glow-two"
        animate={{
          scale: [1.2, 1, 1.2],
          opacity: [0.15, 0.35, 0.15]
        }}
        transition={{ duration: 7, repeat: Infinity }}
      />

      <motion.div
        className="hospiq-content"
        initial={{ opacity: 0, y: 45, scale: 0.94 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 1, ease: "easeOut" }}
      >
        <motion.div
          className="hospiq-logo"
          animate={{
            y: [0, -9, 0],
            rotate: [0, 3, -3, 0]
          }}
          transition={{ duration: 4, repeat: Infinity }}
        >
          H
        </motion.div>

        <motion.p
          className="hospiq-label"
          initial={{ opacity: 0, letterSpacing: "2px" }}
          animate={{ opacity: 1, letterSpacing: "5px" }}
          transition={{ duration: 1.2 }}
        >
          HOTEL MANAGEMENT SYSTEM
        </motion.p>

        <motion.h1
          initial={{ opacity: 0, scale: 0.7, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{
            delay: 0.3,
            duration: 0.9,
            type: "spring",
            stiffness: 100
          }}
        >
          HOSPIQ<span>.</span>
        </motion.h1>

        <motion.p
          className="hospiq-tagline"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.8 }}
        >
          Every Stay. Every Detail. Under Control.
        </motion.p>

        <motion.div
          className="hospiq-marquee"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1 }}
        >
          <motion.div
            className="hospiq-marquee-track"
            animate={{ x: ["0%", "-50%"] }}
            transition={{
              duration: 25,
              repeat: Infinity,
              ease: "linear"
            }}
          >
            {[...messages, ...messages].map((message, index) => (
              <span key={index}>
                {message}
                <b>✦</b>
              </span>
            ))}
          </motion.div>
        </motion.div>

        <motion.div
          className="hospiq-home-actions"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.1 }}
        >
          <motion.a
            href="/register"
            className="hospiq-home-button primary"
            whileHover={{ scale: 1.05, y: -3 }}
            whileTap={{ scale: 0.96 }}
          >
            Register Your Hotel
          </motion.a>

          <motion.a
            href="/login"
            className="hospiq-home-button secondary"
            whileHover={{ scale: 1.05, y: -3 }}
            whileTap={{ scale: 0.96 }}
          >
            Sign In
          </motion.a>
        </motion.div>

        <motion.div
          className="hospiq-brand-credit"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.3 }}
        >
          <p>
            Developed by <strong>JOMA'S MEDIA</strong>
          </p>

          <p>
            Powered by <strong>JOMA'S MEDIA</strong>
          </p>
        </motion.div>

        <motion.div
          className="hospiq-scroll-indicator"
          animate={{
            y: [0, 8, 0],
            opacity: [0.5, 1, 0.5]
          }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          ✦
        </motion.div>
      </motion.div>
    </main>
  );
}

function DashboardPlaceholder() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        textAlign: "center",
        background: "#f5f7fb"
      }}
    >
      <div>
        <h1 style={{ color: "#003bff" }}>HOSPIQ</h1>
        <h2>Hotel Workspace</h2>
        <p>Your hotel dashboard will appear here.</p>
      </div>
    </div>
  );
}

function ApplicationRoutes() {
  return (
    <WorkspaceProvider>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route path="/register" element={<Register />} />
        <Route path="/login" element={<Login />} />

        <Route
          path="/auth/callback"
          element={<AuthCallback />}
        />

        <Route element={<ProtectedRoute />}>
          <Route
            path="/dashboard"
            element={<DashboardPlaceholder />}
          />
        </Route>

        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />
      </Routes>
    </WorkspaceProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ApplicationRoutes />
    </AuthProvider>
  );
}
