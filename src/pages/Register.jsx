
import "./Register.css";
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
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
  AlertCircle
} from "lucide-react";

const API_URL = (
  import.meta.env.VITE_API_URL ||
  window.location.origin
).replace(/\/+$/, "");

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

  function updateField(event) {
    const { name, value, type, checked } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setResult(null);

    if (form.password !== form.confirm_password) {
      setResult({
        type: "error",
        message: "Your passwords do not match."
      });
      return;
    }

    if (form.password.length < 12) {
      setResult({
        type: "error",
        message: "Your password must contain at least 12 characters."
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

      const response = await fetch(
        `${API_URL}/api/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify(registrationData)
        }
      );

      const contentType =
        response.headers.get("content-type") || "";

      const data = contentType.includes("application/json")
        ? await response.json()
        : { error: await response.text() };

      if (!response.ok) {
        throw new Error(
          data.error ||
          data.message ||
          "Registration failed."
        );
      }

      setResult({
        type: "success",
        message: data.message ||
          "Registration submitted. Check your email to verify your account."
      });

    } catch (error) {
      setResult({
        type: "error",
        message: error.message ||
          "Something went wrong. Please try again."
      });
    } finally {
      setLoading(false);
    }
  }

  const fields = [
    {
      name: "full_name",
      label: "Your Full Name",
      placeholder: "Enter your full name",
      icon: UserRound,
      type: "text"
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
      type: "email"
    },
    {
      name: "phone",
      label: "Phone Number",
      placeholder: "Enter your phone number",
      icon: Phone,
      type: "tel"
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

  return (
    <main className="register-page">
      <motion.section
        className="register-card"
        initial={{ opacity: 0, y: 35 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <div className="register-brand">
          <div className="register-logo">H</div>
          <span>HOSPIQ</span>
        </div>

        <p className="register-eyebrow">
          HOTEL WORKSPACE REGISTRATION
        </p>

        <h1>Bring your hotel operations together.</h1>

        <p className="register-description">
          Create your hotel workspace and start your
          7-day free trial.
        </p>

        {result && (
          <motion.div
            className={`register-message ${result.type}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {result.type === "success"
              ? <CheckCircle2 size={20} />
              : <AlertCircle size={20} />}
            <span>{result.message}</span>
          </motion.div>
        )}

        {result?.type !== "success" && (
          <form onSubmit={handleSubmit}>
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

            <label className="register-field">
              <span>Create Password</span>
              <div className="register-input-wrap">
                <Lock size={18} />
                <input
                  type="password"
                  name="password"
                  placeholder="Minimum 12 characters"
                  value={form.password}
                  onChange={updateField}
                  minLength={12}
                  autoComplete="new-password"
                  required
                />
              </div>
            </label>

            <label className="register-field">
              <span>Confirm Password</span>
              <div className="register-input-wrap">
                <Lock size={18} />
                <input
                  type="password"
                  name="confirm_password"
                  placeholder="Enter password again"
                  value={form.confirm_password}
                  onChange={updateField}
                  minLength={12}
                  autoComplete="new-password"
                  required
                />
              </div>
            </label>

            <label className="register-authority">
              <input
                type="checkbox"
                name="authority_confirmed"
                checked={form.authority_confirmed}
                onChange={updateField}
              />
              <span>
                I confirm that I am the hotel owner or
                authorised to register and administer this
                hotel's HOSPIQ workspace.
              </span>
            </label>

            <button
              className="register-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <LoaderCircle
                    className="register-spinner"
                    size={19}
                  />
                  Creating account...
                </>
              ) : (
                <>
                  Create Hotel Workspace
                  <ArrowRight size={19} />
                </>
              )}
            </button>
          </form>
        )}

        <p className="register-login">
          Already registered? <Link to="/login">Sign in</Link>
        </p>

        <div className="register-trial">
          <strong>7 DAYS FREE</strong>
          <span>
            Then a one-time ₦100,000 hotel workspace licence.
          </span>
        </div>

        <footer>
          Developed by <strong>JOMA'S MEDIA</strong>
          <br />
          Powered by <strong>JOMA'S MEDIA</strong>
        </footer>
      </motion.section>
    </main>
  );
}
