import {
  Routes,
  Route,
  Navigate
} from "react-router-dom";

import {
  useEffect,
  useState
} from "react";

import { motion } from "framer-motion";

import Register from "./pages/Register";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import AuthCallback from "./pages/AuthCallback";
import Dashboard from "./pages/Dashboard";
import Subscription from "./pages/Subscription";

import AdminLogin from "./pages/AdminLogin";
import AdminPayments from "./pages/AdminPayments";
import AdminDashboard from "./pages/AdminDashboard";

import { AuthProvider, useAuth } from "./context/AuthContext";
import { WorkspaceProvider } from "./context/WorkspaceContext";

import ProtectedRoute from "./components/ProtectedRoute";
import InstallApp from "./components/InstallApp";

import { apiRequest } from "./lib/api";
import { PUBLIC_API_BASE_URL, isNativeRuntime } from "./lib/runtime";
import { App as CapacitorApp } from "@capacitor/app";
import { supabase } from "./lib/supabase";

import "./App.css";

/* HOMEPAGE CONTENT */

const homepageFeatures = [
  {
    icon: "🛏️",
    title: "Room Management",
    text: "Organise room categories, room numbers, availability, pricing and room status from one central workspace."
  },
  {
    icon: "📅",
    title: "Reservation Management",
    text: "Keep track of guest reservations, booking information and room allocation through a structured workflow."
  },
  {
    icon: "👥",
    title: "Guest Management",
    text: "Maintain organised guest information and make guest interactions easier to manage."
  },
  {
    icon: "💳",
    title: "Payment Tracking",
    text: "Keep hotel payment records organised and maintain better visibility into financial transactions."
  },
  {
    icon: "📊",
    title: "Reports and Insights",
    text: "Get a clearer view of hotel activities and operational performance."
  },
  {
    icon: "⚙️",
    title: "Hotel Workspace",
    text: "Manage essential hotel information and operations through a dedicated digital workspace."
  }
];

const hospitalityQuotes = [
  {
    quote: "Hospitality is not just about providing a place to stay. It is about creating an experience worth remembering.",
    author: "HOSPIQ HOSPITALITY THOUGHT"
  },
  {
    quote: "Great hospitality begins with attention to the little details.",
    author: "HOSPIQ HOSPITALITY THOUGHT"
  },
  {
    quote: "A memorable guest experience starts with making people feel welcome.",
    author: "HOSPIQ HOSPITALITY THOUGHT"
  }
];

const homepageFAQs = [
  {
    question: "What is HOSPIQ?",
    answer: "HOSPIQ is a hotel operations management platform designed to help hotels organise important activities such as room management, reservations, guest information and payment tracking."
  },
  {
    question: "Who can use HOSPIQ?",
    answer: "HOSPIQ is designed for hotels and hospitality businesses that want a more organised way to manage their hotel operations."
  },
  {
    question: "How do I register my hotel?",
    answer: "Click Register Your Hotel, complete the registration process and follow the instructions to set up your hotel workspace."
  },
  {
    question: "Does each hotel have its own workspace?",
    answer: "Yes. Each registered hotel has its own workspace for managing its hotel information and operational activities."
  },
  {
    question: "How long is the free trial?",
    answer: "Every successfully registered hotel workspace receives a 7-day free trial. The trial begins after successful registration and email verification."
  },
  {
    question: "How much is the HOSPIQ activation fee?",
    answer: "After the free trial, the one-time activation fee is $100 USD per hotel workspace. This is not a recurring subscription."
  },
  {
    question: "Can I access HOSPIQ on my phone?",
    answer: "HOSPIQ supports compatible mobile devices, tablets and computers. You can also install it on supported devices."
  }
];

const homepageBenefits = [
  "A dedicated hotel workspace",
  "Organised room information",
  "Clearer reservation management",
  "Structured guest records",
  "Better visibility into hotel activities",
  "Accessible from supported devices",
  "A more consistent operational workflow",
  "A digital foundation for hospitality management"
];

const marqueeMessages = [
  "SMART HOTEL MANAGEMENT",
  "BETTER GUEST EXPERIENCES",
  "SIMPLIFIED HOTEL OPERATIONS",
  "SMARTER HOSPITALITY",
  "EVERY STAY. EVERY DETAIL.",
  "HOSPIQ BY JOMA'S MEDIA"
];

/* HOMEPAGE */

function Home() {
  const [cms, setCms] = useState({});
  useEffect(() => {
    let active = true;
    fetch(`${PUBLIC_API_BASE_URL}/api/public/content/home`, { headers: { Accept: "application/json" } })
      .then(response => response.ok ? response.json() : null)
      .then(payload => { if (active && payload?.content) setCms(payload.content); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  const features = Array.isArray(cms.features) && cms.features.length ? cms.features : homepageFeatures;
  const benefits = Array.isArray(cms.benefits) && cms.benefits.length ? cms.benefits : homepageBenefits;
  const faqs = Array.isArray(cms.faqs) && cms.faqs.length ? cms.faqs : homepageFAQs;
  const text = (key, fallback) => typeof cms[key] === "string" && cms[key].trim() ? cms[key] : fallback;
  return (
    <main className="hospiq-site">

      <header className="site-header">
        <div className="site-header-inner">

          <a href="/" className="site-logo">
            <span className="site-logo-icon">H</span>
            <span>HOSPIQ<span>.</span></span>
          </a>

          <nav className="site-nav">
            <a href="#home">Home</a>
            <a href="#about">About</a>
            <a href="#features">Features</a>
            <a href="#hospitality">Hospitality</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQs</a>
          </nav>

          <div className="site-header-actions">
            <a href="/login" className="site-login-link">
              Sign In
            </a>

            <a href="/register" className="site-register-link">
              Get Started <span>→</span>
            </a>
          </div>

        </div>
      </header>

      <section className="site-hero" id="home">

        <div className="site-hero-glow" />

        <div className="site-hero-inner">

          <motion.div
            className="site-hero-copy"
            initial={{ opacity: 0, x: -35 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8 }}
          >

            <span className="site-eyebrow">
              <span className="site-eyebrow-dot" />
              {text("hero_eyebrow", "THE SMARTER WAY TO MANAGE HOSPITALITY")}
            </span>

            <h1>
              {text("hero_title", "Hospitality management, brought together.")}
            </h1>

            <p>
              {text("hero_description", "From room management to reservations, guest information and daily hotel operations, HOSPIQ helps bring essential hotel activities into one organised digital workspace.")}
            </p>

            <div className="site-hero-actions">

              <motion.a
                href="/register"
                className="site-primary-button"
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.97 }}
              >
                Register Your Hotel <span>→</span>
              </motion.a>

              <a
                href="/login"
                className="site-secondary-button"
              >
                Sign In to Workspace
              </a>

            </div>

            <div className="site-hero-note">
              <span>✦</span>
              {text("hero_note", "7-day free trial for every registered hotel workspace.")}
            </div>

            <InstallApp />

          </motion.div>

          <motion.div
            className="site-hero-visual"
            initial={{ opacity: 0, scale: 0.85, y: 25 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.2 }}
          >

            <div className="site-visual-top">
              <span className="site-visual-brand">
                HOSPIQ WORKSPACE
              </span>

              <span className="site-visual-status">
                ● MANAGEMENT OVERVIEW
              </span>
            </div>

            <div className="site-visual-welcome">
              <small>YOUR HOTEL. YOUR OPERATIONS.</small>
              <h3>Everything in its right place.</h3>
              <p>
                A more organised approach to hotel management.
              </p>
            </div>

            <div className="site-visual-stats">
              <div>
                <span>ROOMS</span>
                <strong>01</strong>
                <small>Room management</small>
              </div>

              <div>
                <span>GUESTS</span>
                <strong>02</strong>
                <small>Guest information</small>
              </div>

              <div>
                <span>BOOKINGS</span>
                <strong>03</strong>
                <small>Reservations</small>
              </div>
            </div>

            <div className="site-visual-bottom">
              <span>✦</span>
              <div>
                <strong>EVERY STAY. EVERY DETAIL.</strong>
                <small>UNDER CONTROL.</small>
              </div>
            </div>

            <motion.div
              className="site-floating-card"
              animate={{ y: [0, -10, 0] }}
              transition={{
                duration: 4,
                repeat: Infinity
              }}
            >
              <span>✦</span>
              <div>
                <strong>SMARTER OPERATIONS</strong>
                <small>Powered by HOSPIQ</small>
              </div>
            </motion.div>

          </motion.div>

        </div>

        <div className="site-marquee">
          <motion.div
            className="site-marquee-track"
            animate={{ x: ["0%", "-50%"] }}
            transition={{
              duration: 28,
              repeat: Infinity,
              ease: "linear"
            }}
          >
            {[...marqueeMessages, ...marqueeMessages].map(
              (message, index) => (
                <span key={index}>
                  {message}
                  <b>✦</b>
                </span>
              )
            )}
          </motion.div>
        </div>

      </section>

      <section className="site-intro section-pad" id="about">

        <div className="site-section-heading">
          <span className="site-section-label">
            {text("about_eyebrow", "INTRODUCING HOSPIQ")}
          </span>

          <h2>
            {text("about_title", "Hotel management should feel more organised.")}
          </h2>

          <p>
            {text("about_description", "Hospitality businesses handle many moving parts every day. HOSPIQ brings essential hotel activities into one place.")}
          </p>
        </div>

        <div className="site-intro-grid">

          <div className="site-intro-card dark">
            <span className="site-card-number">01 / CLARITY</span>
            <h3>See your operations more clearly.</h3>
            <p>
              Keep important hotel information organised
              instead of relying on scattered records and
              disconnected processes.
            </p>
          </div>

          <div className="site-intro-card blue">
            <span className="site-card-number">02 / CONTROL</span>
            <h3>Manage important details in one workspace.</h3>
            <p>
              Build a more structured way to handle the
              daily activities that keep your hotel running.
            </p>
          </div>

          <div className="site-intro-card gold">
            <span className="site-card-number">03 / EXPERIENCE</span>
            <h3>Make room for better guest experiences.</h3>
            <p>
              When operations are better organised, your
              team can focus more attention on your guests.
            </p>
          </div>

        </div>

      </section>

      <section className="site-features section-pad" id="features">

        <div className="site-section-heading">
          <span className="site-section-label">
            WHAT HOSPIQ BRINGS TOGETHER
          </span>

          <h2>
            Essential tools for
            <span> everyday hotel operations.</span>
          </h2>

          <p>
            A connected workspace designed around the
            important responsibilities involved in running
            a hospitality business.
          </p>
        </div>

        <div className="site-feature-grid">

          {features.map((feature, index) => (
            <motion.article
              className="site-feature-card"
              key={feature.title}
              initial={{ opacity: 0, y: 25 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: index * 0.07 }}
            >

              <div className="site-feature-icon">
                {feature.icon}
              </div>

              <span className="site-feature-number">
                FEATURE 0{index + 1}
              </span>

              <h3>{feature.title}</h3>
              <p>{feature.text}</p>

              <span className="site-feature-arrow">↗</span>

            </motion.article>
          ))}

        </div>

      </section>

      <section
        className="site-hospitality section-pad"
        id="hospitality"
      >

        <div className="site-hospitality-content">
          <span className="site-section-label">
            THE HOSPITALITY STANDARD
          </span>

          <h2>
            {text("hospitality_title", "Technology supports the operation. People create the experience.")}
          </h2>

          <p>
            {text("hospitality_description", "Hospitality goes beyond providing a room or a place to stay. It is about comfort, service, attention, cleanliness, communication and the memories guests take home.")}
          </p>

          <p>
            HOSPIQ is designed to support the operational
            side of that responsibility, helping hospitality
            teams organise the details so they can give more
            attention to service.
          </p>

          <a
            href="/register"
            className="site-primary-button"
          >
            Start with HOSPIQ <span>→</span>
          </a>
        </div>

        <div className="site-hospitality-points">

          {[
            {
              number: "01",
              title: "Guest satisfaction",
              text: "Make guest information and service processes easier to organise."
            },
            {
              number: "02",
              title: "Operational consistency",
              text: "Build structured routines for everyday hotel responsibilities."
            },
            {
              number: "03",
              title: "Attention to detail",
              text: "Keep track of the important details that support a better stay."
            },
            {
              number: "04",
              title: "Professional service",
              text: "Give your team a clearer operational foundation."
            }
          ].map((item) => (
            <div
              className="site-hospitality-point"
              key={item.number}
            >
              <span>{item.number}</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            </div>
          ))}

        </div>

      </section>

      <section className="site-benefits section-pad">

        <div className="site-benefits-heading">
          <span className="site-section-label">WHY HOSPIQ</span>

          <h2>
            {text("benefits_title", "A more organised way to run your hotel.")}
          </h2>

          <p>
            {text("benefits_description", "Built to help hospitality businesses move towards clearer, more connected day-to-day operations.")}
          </p>
        </div>

        <div className="site-benefit-list">
          {benefits.map((benefit) => (
            <div key={benefit}>
              <span>✓</span>
              <p>{benefit}</p>
            </div>
          ))}
        </div>

      </section>

      <section className="site-quotes section-pad">

        <div className="site-section-heading">
          <span className="site-section-label">
            HOSPITALITY THOUGHTS
          </span>

          <h2>
            {text("quotes_title", "Hospitality is an experience.")}
          </h2>

          <p>
            {text("quotes_description", "Thoughts that remind us what great hospitality is all about.")}
          </p>
        </div>

        <div className="site-quote-grid">
          {hospitalityQuotes.map((item, index) => (
            <article
              className="site-quote-card"
              key={item.quote}
            >
              <span className="site-quote-mark">“</span>
              <p>{item.quote}</p>
              <small>{item.author}</small>
              <span className="site-quote-index">
                0{index + 1}
              </span>
            </article>
          ))}
        </div>

      </section>

      {/* PRICING */}

      <section
        className="site-pricing section-pad"
        id="pricing"
      >

        <div className="site-pricing-card">

          <div>
            <span className="site-section-label">
              SIMPLE HOTEL WORKSPACE PRICING
            </span>

            <h2>{text("pricing_title", "Start with 7 days on us.")}</h2>

            <p>
              {text("pricing_description", "Explore your HOSPIQ hotel workspace with a 7-day free trial. After the trial, activate your hotel workspace with a one-time payment.")}
            </p>
          </div>

          <div className="site-price">
            <small>ONE-TIME ACTIVATION</small>

            <strong>$100 USD</strong>

            <span>
              Per hotel workspace · Not recurring
            </span>

            <a
              href="/register"
              className="site-primary-button"
            >
              Register Your Hotel <span>→</span>
            </a>
          </div>

        </div>

        <p className="site-pricing-note">
          Your trial begins after successful hotel
          registration and email verification. Existing
          workspace records remain available according
          to HOSPIQ access policies.
        </p>

      </section>

      <section className="site-faq section-pad" id="faq">

        <div className="site-section-heading">
          <span className="site-section-label">NEED TO KNOW</span>

          <h2>
            Frequently asked
            <span> questions.</span>
          </h2>

          <p>
            Helpful information to get you started with HOSPIQ.
          </p>
        </div>

        <div className="site-faq-list">
          {faqs.map((faq) => (
            <details
              className="site-faq-item"
              key={faq.question}
            >
              <summary>
                <span>{faq.question}</span>
                <b>+</b>
              </summary>

              <p>{faq.answer}</p>
            </details>
          ))}
        </div>

      </section>

      <section className="site-final-cta">

        <span className="site-section-label">
          YOUR HOTEL. YOUR NEXT CHAPTER.
        </span>

        <h2>
          {text("final_title", "Bring your hotel operations together with HOSPIQ.")}
        </h2>

        <p>
          {text("final_description", "Take a step towards a more organised hospitality operation. Create your hotel workspace today.")}
        </p>

        <div className="site-hero-actions">
          <a
            href="/register"
            className="site-primary-button"
          >
            Get Started Today <span>→</span>
          </a>

          <a
            href="/login"
            className="site-secondary-button"
          >
            Already registered? Sign In
          </a>
        </div>

      </section>

      <footer className="site-footer">

        <div className="site-footer-main">

          <div className="site-footer-brand">
            <a href="/" className="site-logo">
              <span className="site-logo-icon">H</span>
              <span>HOSPIQ<span>.</span></span>
            </a>

            <p>
              {text("footer_tagline", "Every Stay. Every Detail. Under Control.")}
            </p>

            <small>
              {text("footer_description", "A smarter approach to hotel operations and hospitality management.")}
            </small>
          </div>

          <div className="site-footer-links">
            <strong>EXPLORE</strong>
            <a href="#about">About HOSPIQ</a>
            <a href="#features">Features</a>
            <a href="#hospitality">Hospitality</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQs</a>
          </div>

          <div className="site-footer-links">
            <strong>YOUR ACCOUNT</strong>
            <a href="/register">Register Your Hotel</a>
            <a href="/login">Sign In</a>
          </div>

        </div>

        <div className="site-footer-bottom">
          <span>
            © {new Date().getFullYear()} HOSPIQ. All rights reserved.
          </span>

          <span>
            Developed by <strong>JOMA'S MEDIA</strong>
          </span>

          <span>
            Powered by <strong>JOMA'S MEDIA</strong>
          </span>
        </div>

      </footer>

    </main>
  );
}

/* SUPER ADMIN ROUTE SECURITY */

function SuperAdminRoute({ children }) {
  const { user, loading: authLoading } = useAuth();

  const [checking, setChecking] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function verifyAccess() {
      if (authLoading) return;

      if (!user) {
        setAuthorized(false);
        setChecking(false);
        return;
      }

      setChecking(true);

      try {
        await apiRequest("/api/admin/license-payments");

        if (!cancelled) {
          setAuthorized(true);
        }
      } catch {
        if (!cancelled) {
          setAuthorized(false);
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }

    verifyAccess();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  if (authLoading || checking) {
    return (
      <div className="auth-loading-screen">
        <div className="auth-loading-content">
          <div className="auth-loading-spinner" />
          <p>VERIFYING ADMIN ACCESS...</p>
        </div>
      </div>
    );
  }

  if (!user || !authorized) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}

/* NATIVE MOBILE SESSION SECURITY

   Mobile sessions are cleared whenever the app moves to the background.
   Any session restored by Supabase at app startup is also cleared, so every
   fresh app launch requires the user to authenticate again.
   Website/PWA authentication behaviour is not changed.
*/
function NativeSessionSecurity({ children }) {
  const { user, loading } = useAuth();
  const [ready, setReady] = useState(!isNativeRuntime);

  useEffect(() => {
    if (!isNativeRuntime) {
      setReady(true);
      return;
    }

    let cancelled = false;

    async function requireFreshLogin() {
      if (loading) return;

      try {
        if (user && supabase) {
          await supabase.auth.signOut({ scope: "local" });
        }
      } catch (error) {
        console.warn("HOSPIQ could not clear the previous mobile session:", error);
      } finally {
        if (!cancelled) setReady(true);
      }
    }

    requireFreshLogin();

    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  useEffect(() => {
    if (!isNativeRuntime) return;

    let listenerHandle;

    CapacitorApp.addListener("appStateChange", async ({ isActive }) => {
      if (!isActive && supabase) {
        try {
          await supabase.auth.signOut({ scope: "local" });
        } catch (error) {
          console.warn("HOSPIQ mobile session lock failed:", error);
        }
      }
    }).then(handle => {
      listenerHandle = handle;
    }).catch(error => {
      console.warn("HOSPIQ could not register mobile security listener:", error);
    });

    return () => {
      listenerHandle?.remove();
    };
  }, []);

  if (!ready) {
    return (
      <div className="auth-loading-screen">
        <div className="auth-loading-content">
          <div className="auth-loading-spinner" />
          <p>SECURING YOUR HOSPIQ SESSION...</p>
        </div>
      </div>
    );
  }

  return children;
}

/* HOTEL WORKSPACE ROUTES */

function HotelApplicationRoutes() {
  return (
    <Routes>

      <Route
        path="/"
        element={
          isNativeRuntime
            ? <Navigate to="/login" replace />
            : <Home />
        }
      />

      <Route
        path="/register"
        element={<Register />}
      />

      <Route
        path="/login"
        element={<Login />}
      />

      {/* PASSWORD RESET REQUEST */}
      <Route
        path="/forgot-password"
        element={<ForgotPassword />}
      />

      {/* PROTECTED HOTEL WORKSPACE */}
      <Route element={<ProtectedRoute />}>
        <Route
          path="/dashboard"
          element={<Dashboard />}
        />

        <Route
          path="/subscription"
          element={<Subscription />}
        />
      </Route>

      <Route
        path="*"
        element={
          <Navigate
            to={isNativeRuntime ? "/login" : "/"}
            replace
          />
        }
      />

    </Routes>
  );
}

/* APPLICATION ROUTES */

function ApplicationRoutes() {
  return (
    <Routes>

      <Route
        path="/admin/login"
        element={<AdminLogin />}
      />

      <Route path="/admin" element={<SuperAdminRoute><AdminDashboard /></SuperAdminRoute>} />

      <Route
        path="/admin/payments"
        element={
          <SuperAdminRoute>
            <AdminPayments />
          </SuperAdminRoute>
        }
      />

      {/* AUTH CALLBACK MUST STAY OUTSIDE WORKSPACE PROVIDER */}
      <Route
        path="/auth/callback"
        element={<AuthCallback />}
      />

      {/* HOTEL APPLICATION */}
      <Route
        path="/*"
        element={
          <WorkspaceProvider>
            <HotelApplicationRoutes />
          </WorkspaceProvider>
        }
      />

    </Routes>
  );
}

/* MAIN APPLICATION */

export default function App() {
  return (
    <AuthProvider>
      <NativeSessionSecurity>
        <ApplicationRoutes />
      </NativeSessionSecurity>
    </AuthProvider>
  );
}
