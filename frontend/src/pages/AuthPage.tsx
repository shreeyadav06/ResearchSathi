import React, { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Sparkles, AlertCircle } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "./AuthPage.css";

interface AuthPageProps {
  initialMode?: "login" | "signup";
}

export const AuthPage: React.FC<AuthPageProps> = ({ initialMode = "login" }) => {
  const [isLogin, setIsLogin] = useState(initialMode === "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { signInWithGoogle, signInWithEmail, signUpWithEmail, demoLogin, isConfigured, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // If already logged in, redirect to projects or intended destination
  React.useEffect(() => {
    if (user) {
      const from = (location.state as any)?.from?.pathname || "/projects";
      navigate(from, { replace: true });
    }
  }, [user, navigate, location]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (isLogin) {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(email, password, displayName);
      }
      navigate("/projects");
    } catch (err: any) {
      const msg = err?.message || "Authentication failed. Please verify credentials.";
      if (msg.includes("auth/invalid-credential") || msg.includes("auth/wrong-password")) {
        setError("Invalid email or password combination.");
      } else if (msg.includes("auth/email-already-in-use")) {
        setError("An account with this email already exists. Try signing in.");
      } else if (msg.includes("auth/weak-password")) {
        setError("Password should be at least 6 characters.");
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
      navigate("/projects");
    } catch (err: any) {
      const msg = err?.message || "Google sign-in could not be completed.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rs-auth-container">
      {/* Universal Back Button */}
      <div style={{ width: "100%", maxWidth: 440, marginBottom: "16px" }}>
        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate("/")}
          className="rs-back-btn"
          title="Back to Landing Page"
        >
          <ArrowLeft size={15} />
          <span>Back</span>
        </motion.button>
      </div>

      <motion.div
        className="rs-auth-card"
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Brand Header */}
        <div className="rs-auth-header">
          <Link to="/" style={{ display: "inline-flex", alignItems: "center", gap: 10, textDecoration: "none", color: "inherit", marginBottom: 16 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: "var(--brand-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontWeight: 700,
                fontSize: 18,
              }}
            >
              RS
            </div>
            <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>
              ResearchSathi
            </span>
          </Link>

          <h1 className="rs-auth-title">
            {isLogin ? "Welcome back, Scholar" : "Create Research Account"}
          </h1>
          <p className="rs-auth-subtitle">
            {isLogin
              ? "Access your literature review workspaces and saved matrix syntheses"
              : "Synthesize papers across 50+ languages with NLI verification"}
          </p>
        </div>

        {!isConfigured && (
          <div className="rs-auth-notice">
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, marginBottom: 2 }}>
              <AlertCircle size={14} /> Firebase config optional
            </div>
            Running with local browser persistence. You can sign in with any email or click the 1-click Demo button.
          </div>
        )}

        {error && <div className="rs-auth-error">{error}</div>}

        {/* Google Single Sign-On */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.985 }}
          onClick={handleGoogleSignIn}
          disabled={submitting}
          className="rs-auth-google-btn"
        >
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.35 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
            />
          </svg>
          Continue with Google
        </motion.button>

        <div className="rs-auth-divider">or continue with email</div>

        {/* Email & Password Form */}
        <form onSubmit={handleSubmit} className="rs-auth-form">
          {!isLogin && (
            <div className="rs-auth-field">
              <label>Full Name or Academic Title</label>
              <input
                type="text"
                placeholder="Dr. Jane Doe / Prof. Smith"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="rs-auth-field">
            <label>Institutional / Personal Email</label>
            <input
              type="email"
              placeholder="scholar@university.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="rs-auth-field">
            <label>Password</label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <motion.button
            type="submit"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.985 }}
            disabled={submitting}
            className="rs-btn rs-btn-primary rs-auth-submit"
          >
            {submitting ? "Processing..." : isLogin ? "Sign In to Workspace" : "Create Academic Account"}
          </motion.button>
        </form>

        <div className="rs-auth-toggle">
          {isLogin ? (
            <>
              New to ResearchSathi?{" "}
              <button
                type="button"
                className="rs-auth-toggle-btn"
                onClick={() => {
                  setIsLogin(false);
                  setError(null);
                }}
              >
                Create an account
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="rs-auth-toggle-btn"
                onClick={() => {
                  setIsLogin(true);
                  setError(null);
                }}
              >
                Sign In
              </button>
            </>
          )}
        </div>

        {/* Fast Demo Mode Shortcut */}
        <div className="rs-auth-demo-box">
          <motion.button
            type="button"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.985 }}
            className="rs-auth-demo-btn"
            onClick={() => {
              demoLogin();
              navigate("/projects");
            }}
          >
            <Sparkles size={14} style={{ display: "inline", marginRight: 6, verticalAlign: "text-bottom" }} />
            One-Click Instant Demo Login
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
};
