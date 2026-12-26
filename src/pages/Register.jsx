
import "./Register.css";
import { API_BASE_URL } from "../lib/runtime";
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  UserRound,
  Mail,
  Phone,
  MapPin,
  Lock,
  ArrowRight,
  LoaderCircle,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  Check
} from "lucide-react";


const fields = [
  {
    name: "full_name",
    label: "Your Full Name",
    placeholder: "Enter your full name",
    icon: UserRound,
    type: "text",
    autoComplete: "name"
  },
  {
    name: "hotel_name",
    label: "Hotel Name",
    placeholder: "Enter your hotel name",
    icon: Building2,
    type: "text"
  },
  {
    name: "email",
    label: "Email Address",
    placeholder: "you@example.com",
    icon: Mail,
    type: "email",
    autoComplete: "email"
  },
  {
    name: "phone",
    label: "Phone Number",
    placeholder: "+234 800 000 0000",
    icon: Phone,
    type: "tel",
    autoComplete: "tel"
  },
  {
    name: "address",
    label: "Hotel Street Address",
    placeholder: "Enter hotel address",
    icon: MapPin,
    type: "text"
  },
  {
    name: "city",
    label: "City",
    placeholder: "Enter city",
    icon: MapPin,
    type: "text"
  },
  {
    name: "state",
    label: "State",
    placeholder: "Enter state",
    icon: MapPin,
    type: "text"
  },
  {
    name: "country",
    label: "Country",
    placeholder: "Enter country",
    icon: MapPin,
    type: "text"
  }
];

export default function Register() {
  const [form, setForm] = useState({
    full_name: "",
    hotel_name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    country: "Nigeria",
    password: "",
    confirm_password: "",
    authority_confirmed: false
  });

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const passwordStrength = (() => {
    const password = form.password;
    let score = 0;

    if (password.length >= 12) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[a-z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    return score;
  })();

  const passwordLabel = [
    "Very weak",
    "Weak",
    "Fair",
    "Good",
    "Strong",
    "Very strong"
  ][passwordStrength];

  function updateField(event) {
    const { name, value, type, checked } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value
    }));

    if (result) setResult(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setResult(null);

    if (form.password.length < 12) {
      setResult({
        type: "error",
        message: "Your password must contain at least 12 characters."
      });
      return;
    }

    if (form.password !== form.confirm_password) {
      setResult({
        type: "error",
        message: "Your passwords do not match."
      });
      return;
    }

    if (!form.authority_confirmed) {
      setResult({
        type: "error",
        message: "Please confirm your authority to register this hotel."
      });
      return;
    }

    setLoading(true);

    try {
      const {
        confirm_password,
        ...registrationData
      } = form;

      const response = await fetch(`${API_BASE_URL}/api/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(registrationData)
      });

      const contentType = response.headers.get("content-type") || "";

      const data = contentType.includes("application/json")
        ? await response.json()
        : { error: await response.text() };

      if (!response.ok) {
        throw new Error(
          data.error ||
          data.message ||
          `Registration failed. HTTP ${response.status}`
        );
      }

      setResult({
        type: "success",
        message:
          data.message ||
          "Your hotel registration was successful. Please check your email to verify your account."
      });

      setForm(previous => ({
        ...previous,
        password: "",
        confirm_password: ""
      }));

    } catch (error) {
      setResult({
        type: "error",
        message:
          error.message || "Something went wrong. Please try again."
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="register-page">

      <div className="register-glow register-glow-one" />
      <div className="register-glow register-glow-two" />

      <motion.section
        className="register-card"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55 }}
      >

        {/* BRAND */}

        <div className="register-brand">
          <div className="register-logo">H</div>

          <div>
            <h2>HOSPIQ</h2>
            <span>HOTEL MANAGEMENT SYSTEM</span>
          </div>
        </div>

        {/* HEADER */}

        <div className="register-heading">

          <div className="register-eyebrow">
            <Sparkles size={14} />
            HOTEL WORKSPACE REGISTRATION
          </div>

          <h1>
            Bring your hotel operations
            <span> together.</span>
          </h1>

          <p>
            Create your hotel workspace and manage your
            hotel operations seamlessly with HOSPIQ.
          </p>

        </div>

        {/* RESULT */}

        <AnimatePresence mode="wait">
          {result && (
            <motion.div
              key={result.type}
              className={`register-message ${result.type}`}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="status"
            >

              {result.type === "success" ? (
                <CheckCircle2 size={21} />
              ) : (
                <AlertCircle size={21} />
              )}

              <div>
                <strong>
                  {result.type === "success"
                    ? "Registration submitted"
                    : "Registration error"}
                </strong>

                <span>{result.message}</span>

                {result.type === "success" && (
                  <p className="register-success-note">
                    Check your inbox and follow the verification
                    instructions before signing in.
                  </p>
                )}
              </div>

            </motion.div>
          )}
        </AnimatePresence>

        {result?.type !== "success" && (

          <form onSubmit={handleSubmit}>

            {/* HOTEL INFORMATION */}

            <div className="register-section-heading">
              <div>
                <span>01</span>

                <div>
                  <h3>Hotel Information</h3>
                  <p>Tell us about your hotel.</p>
                </div>
              </div>
            </div>

            <div className="register-grid">

              {fields.map(field => {
                const Icon = field.icon;

                return (
                  <label
                    className="register-field"
                    key={field.name}
                  >

                    <span>{field.label}</span>

                    <div className="register-input-wrap">

                      <Icon size={18} />

                      <input
                        type={field.type}
                        name={field.name}
                        placeholder={field.placeholder}
                        value={form[field.name]}
                        onChange={updateField}
                        autoComplete={field.autoComplete || "off"}
                        required
                        maxLength={
                          field.name === "address" ? 200 : 150
                        }
                      />

                    </div>

                  </label>
                );
              })}

            </div>

            <div className="register-divider" />

            {/* ACCOUNT SECURITY */}

            <div className="register-section-heading">

              <div>
                <span>02</span>

                <div>
                  <h3>Account Security</h3>
                  <p>Create secure login credentials.</p>
                </div>
              </div>

              <ShieldCheck size={23} />

            </div>

            {/* PASSWORD */}

            <label className="register-field">

              <span>Create Password</span>

              <div className="register-input-wrap">

                <Lock size={18} />

                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="Minimum 12 characters"
                  value={form.password}
                  onChange={updateField}
                  minLength={12}
                  autoComplete="new-password"
                  required
                />

                <button
                  type="button"
                  className="register-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />}
                </button>

              </div>

            </label>

            {/* PASSWORD STRENGTH */}

            {form.password && (
              <div className="register-strength">

                <div className="register-strength-bars">
                  {[1, 2, 3, 4, 5].map(number => (
                    <span
                      key={number}
                      className={
                        number <= passwordStrength ? "active" : ""
                      }
                    />
                  ))}
                </div>

                <span>
                  Password strength: <strong>{passwordLabel}</strong>
                </span>

              </div>
            )}

            {/* CONFIRM PASSWORD */}

            <label className="register-field">

              <span>Confirm Password</span>

              <div
                className={`register-input-wrap ${
                  form.confirm_password
                    ? form.password === form.confirm_password
                      ? "password-match"
                      : "password-mismatch"
                    : ""
                }`}
              >

                <Lock size={18} />

                <input
                  type={showConfirmPassword ? "text" : "password"}
                  name="confirm_password"
                  placeholder="Enter password again"
                  value={form.confirm_password}
                  onChange={updateField}
                  minLength={12}
                  autoComplete="new-password"
                  required
                />

                <button
                  type="button"
                  className="register-password-toggle"
                  onClick={() =>
                    setShowConfirmPassword(!showConfirmPassword)
                  }
                  aria-label={
                    showConfirmPassword ? "Hide password" : "Show password"
                  }
                >
                  {showConfirmPassword
                    ? <EyeOff size={18} />
                    : <Eye size={18} />}
                </button>

              </div>

              {form.confirm_password && (
                <small
                  className={
                    form.password === form.confirm_password
                      ? "register-match"
                      : "register-no-match"
                  }
                >
                  {form.password === form.confirm_password
                    ? "Passwords match"
                    : "Passwords do not match"}
                </small>
              )}

            </label>

            {/* AUTHORITY CONFIRMATION */}

            <label className="register-authority">

              <input
                type="checkbox"
                name="authority_confirmed"
                checked={form.authority_confirmed}
                onChange={updateField}
                required
              />

              <span>
                I confirm that I am the hotel owner or authorised
                representative permitted to register and administer
                this hotel's HOSPIQ workspace.
              </span>

            </label>

            {/* SUBMIT */}

            <button
              className="register-submit"
              type="submit"
              disabled={loading}
            >

              {loading ? (
                <>
                  <LoaderCircle className="register-spinner" size={20} />
                  Creating your workspace...
                </>
              ) : (
                <>
                  Create Hotel Workspace
                  <ArrowRight size={19} />
                </>
              )}

            </button>

            <p className="register-secure-note">
              <ShieldCheck size={15} />
              Your registration information is securely submitted.
            </p>

          </form>

        )}

        {/* LOGIN */}

        <p className="register-login">
          Already have an account?
          <Link to="/login"> Sign in</Link>
        </p>

        {/* FOOTER */}

        <footer className="register-footer">

          <p>
            Developed by <strong>JOMA'S MEDIA</strong>
          </p>

          <p>
            Powered by <strong>JOMA'S MEDIA</strong>
          </p>

          <span>
            © {new Date().getFullYear()} HOSPIQ. All rights reserved.
          </span>

        </footer>

      </motion.section>

    </main>
  );
}
