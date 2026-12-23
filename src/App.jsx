
import { Routes, Route, Navigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";

function Home() {
  return (
    <main style={{
      minHeight: "100vh",
      display: "grid",
      placeItems: "center",
      padding: "24px",
      background: "#071426",
      color: "#fff",
      textAlign: "center"
    }}>
      <div>
        <div style={{
          width: "64px",
          height: "64px",
          borderRadius: "18px",
          background: "#003BFF",
          display: "grid",
          placeItems: "center",
          margin: "0 auto 22px",
          color: "#FFD524",
          fontSize: "30px",
          fontWeight: 800
        }}>
          H
        </div>

        <h1 style={{
          fontSize: "clamp(38px, 8vw, 64px)",
          margin: "0 0 12px",
          letterSpacing: "-3px"
        }}>
          HOSPIQ
        </h1>

        <p style={{ color: "#aab6c8", fontSize: "16px" }}>
          Every Stay. Every Detail. Under Control.
        </p>

        <p style={{
          marginTop: "36px",
          fontSize: "12px",
          color: "#718096"
        }}>
          Developed by JOMA'S MEDIA
        </p>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <AnimatePresence mode="wait">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  );
}
