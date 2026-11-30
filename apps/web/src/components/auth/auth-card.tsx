"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Mascot } from "@/components/mascot/Mascot";
import { dispatchMascotState } from "@/components/mascot/mascotEvents";
import { CheckCircle2, ArrowLeft, Loader2, UserCheck } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import {
  loginUser,
  signupUser,
  loginWithGoogle,
  resetUserPassword,
  loginAsGuest,
  getGuestUsageStatus,
  syncGuestStatusFromServer,
  type GuestUsageStatus,
} from "@/lib/auth";

interface AuthCardProps {
  mode: "login" | "signup" | "forgot";
}

export function AuthCard({ mode }: AuthCardProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const redirectParam = searchParams.get("redirect") || "";
  const reasonParam = searchParams.get("reason") || "";
  const errorParam = searchParams.get("error") || "";
  const signupParam = searchParams.get("signup") || "";

  const [guestStatus, setGuestStatus] = useState<GuestUsageStatus>({
    allowed: true,
    remainingMinutes: 60,
    resetHours: 24,
  });

  const sanitizeRedirect = (url: string | null): string => {
    if (!url) return "";
    const trimmed = url.trim();
    if (
      trimmed.startsWith("/") &&
      !trimmed.startsWith("//") &&
      !trimmed.includes(":") &&
      !trimmed.includes("\\")
    ) {
      return trimmed;
    }
    return "";
  };

  const safeRedirect = sanitizeRedirect(redirectParam);

  const getDestination = () => {
    if (safeRedirect) return safeRedirect;
    if (initialQuery) return `/app?q=${encodeURIComponent(initialQuery)}`;
    return "/projects";
  };

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [institution, setInstitution] = useState("");
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const isSignup = mode === "signup";
  const isForgot = mode === "forgot";

  useEffect(() => {
    const status = getGuestUsageStatus();
    setGuestStatus(status);
    if (signupParam === "success" && mode === "login") {
      setSuccessMsg("Account created! Please log in with your email and password.");
    }
    if (reasonParam === "guest_expired" || !status.allowed) {
      setErrorMsg(status.message || "Your 1-hour guest session has ended. Please sign up for a free account for unlimited access.");
    } else if (errorParam) {
      setErrorMsg(decodeURIComponent(errorParam));
    }

    let cancelled = false;
    syncGuestStatusFromServer().then((serverStatus) => {
      if (cancelled) return;
      setGuestStatus(serverStatus);
      if (!serverStatus.allowed) {
        setErrorMsg(serverStatus.message || "Guest access limit reached (1 hr per 24 hrs). Please sign up or log in.");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reasonParam, errorParam, signupParam, mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");

    try {
      if (isForgot) {
        await resetUserPassword(email);
        setSuccessMsg("Password reset email sent! Check your inbox.");
        setLoading(false);
        return;
      }

      if (isSignup) {
        if (password !== confirmPassword) {
          setErrorMsg("Passwords do not match. Please re-enter the same password.");
          setLoading(false);
          return;
        }
        await signupUser(email, password, fullName, institution);
        setSuccessMsg("Account created! Redirecting to log in...");
        const loginQuery = new URLSearchParams({ signup: "success" });
        if (safeRedirect) loginQuery.set("redirect", safeRedirect);
        if (initialQuery) loginQuery.set("q", initialQuery);
        setTimeout(() => {
          router.push(`/login?${loginQuery.toString()}`);
        }, 700);
        return;
      } else {
        await loginUser(email, password);
        setSuccessMsg("Logged in successfully! Opening your dashboard...");
      }

      setTimeout(() => {
        router.push(getDestination());
      }, 700);
    } catch (err: any) {
      const msg = err?.message || "Authentication failed";
      if (
        msg.includes("auth/invalid-credential") ||
        msg.includes("auth/wrong-password") ||
        msg.includes("auth/user-not-found")
      ) {
        setErrorMsg("Invalid email or password combination.");
      } else if (msg.includes("auth/email-already-in-use")) {
        setErrorMsg("An account with this email already exists. Try logging in.");
      } else if (msg.includes("auth/weak-password")) {
        setErrorMsg("Password should be at least 6 characters.");
      } else if (msg.includes("auth/missing-password")) {
        setErrorMsg("Please enter your password.");
      } else if (msg.includes("auth/invalid-email")) {
        setErrorMsg("Please enter a valid email address.");
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md nb-card bg-[#EEE4D1] p-8 flex flex-col relative animate-in fade-in zoom-in-95 duration-150">
      {/* Back to Home Link */}
      <Link
        href="/"
        className="nb-btn px-2.5 py-1 text-xs absolute top-5 left-5"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back
      </Link>

      {/* Companion Panda Avatar Well */}
      <div className="w-16 h-16 border-2 border-[#141413] bg-[#FFFFFF] shadow-[3px_3px_0_#141413] flex items-center justify-center mb-4 mx-auto mt-3">
        <Mascot
          variant="logo"
          size={52}
          state={errorMsg ? "error" : successMsg ? "celebrating" : loading ? "loading" : "idle"}
          alt="ResearchSathi Companion Panda"
        />
      </div>

      {/* Header Titles */}
      <div className="text-center mb-6">
        <h1 className="text-2xl font-extrabold text-[#141413] tracking-tight">
          {isForgot
            ? "Reset Your Password"
            : isSignup
            ? "Start Your Research Journey"
            : "Welcome to ResearchSathi"}
        </h1>
        <p className="mt-1 text-xs font-medium text-[#47453F]">
          {isForgot
            ? "Enter your email to receive recovery instructions"
            : isSignup
            ? "Create your free researcher account in seconds"
            : "Sign in to save collections and visualize literature maps"}
        </p>

        {initialQuery && (
          <div className="mt-2.5 text-[11px] bg-[#FFFFFF] border-2 border-[#141413] text-[#141413] px-2.5 py-1 font-bold inline-block shadow-[2px_2px_0_#141413]">
            Exploring: &ldquo;{initialQuery}&rdquo;
          </div>
        )}
      </div>

      {/* Mode Switcher Tabs */}
      {!isForgot && (
        <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#D9C9A5] border-2 border-[#141413] mb-6 text-xs font-bold">
          <Link
            href={`/login${safeRedirect ? `?redirect=${encodeURIComponent(safeRedirect)}` : ""}`}
            className={`py-2 text-center transition-all border-2 ${
              !isSignup
                ? "bg-[#C4452D] text-[#FFFFFF] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "bg-transparent border-transparent text-[#141413] hover:bg-[#EEE4D1]"
            }`}
          >
            Log In
          </Link>
          <Link
            href={`/signup${safeRedirect ? `?redirect=${encodeURIComponent(safeRedirect)}` : ""}`}
            className={`py-2 text-center transition-all border-2 ${
              isSignup
                ? "bg-[#C4452D] text-[#FFFFFF] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "bg-transparent border-transparent text-[#141413] hover:bg-[#EEE4D1]"
            }`}
          >
            Sign Up Free
          </Link>
        </div>
      )}

      {/* Success Notification */}
      {successMsg && (
        <div className="mb-4 p-3 border-2 border-[#141413] bg-[#FFFFFF] text-[#141413] text-xs font-bold flex items-center gap-2 shadow-[2px_2px_0_#15803D]">
          <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-3 border-2 border-[#141413] bg-[#FEE2E2] text-[#991B1B] text-xs font-bold shadow-[2px_2px_0_#141413]">
          {errorMsg}
        </div>
      )}

      {/* Google SSO Button */}
      {!isForgot && (
        <>
          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              setLoading(true);
              setErrorMsg("");
              try {
                const user = await loginWithGoogle();
                setSuccessMsg(`Welcome, ${user.fullName || "Scholar"}! Opening dashboard...`);
                setTimeout(() => {
                  router.push(getDestination());
                }, 600);
              } catch (err: any) {
                if (err?.code === "auth/popup-closed-by-user") {
                  setErrorMsg("Google sign-in was cancelled.");
                } else if (err?.code === "auth/cancelled-popup-request") {
                  // Another popup request was triggered
                } else if (err?.code === "auth/invalid-api-key") {
                  setErrorMsg(
                    "Firebase API key was rejected (auth/invalid-api-key). Check NEXT_PUBLIC_FIREBASE_API_KEY in apps/web/.env.local."
                  );
                } else if (err?.code === "auth/unauthorized-domain") {
                  setErrorMsg(
                    "This hostname is not authorized for Google Sign-In (auth/unauthorized-domain). Add it in Firebase Console -> Authentication -> Settings -> Authorized domains."
                  );
                } else {
                  setErrorMsg(err?.message || "Google sign-in failed. Please try again.");
                }
              } finally {
                setLoading(false);
              }
            }}
            className="nb-btn w-full py-2.5 px-4 text-xs disabled:opacity-50"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            Continue with Google
          </button>

          {/* Dedicated Guest Login Action with 1hr/24hr Enforcement */}
          <button
            type="button"
            disabled={loading || !guestStatus.allowed}
            onClick={async () => {
              setLoading(true);
              setErrorMsg("");
              try {
                await loginAsGuest();
                dispatchMascotState("celebrating", "Guest session active! Let's discover papers.", 3500);
                setSuccessMsg("Welcome, Guest Researcher! Opening dashboard...");
                setTimeout(() => {
                  router.push(getDestination());
                }, 600);
              } catch (err: any) {
                dispatchMascotState("error", "Guest access unavailable right now.", 4000);
                setErrorMsg(err.message || "Guest login failed");
                setLoading(false);
                setGuestStatus(getGuestUsageStatus());
              }
            }}
            className={`nb-btn w-full mt-2.5 py-2.5 px-4 text-xs ${
              guestStatus.allowed
                ? "bg-[#FFFFFF] text-[#141413] cursor-pointer"
                : "bg-[#D9C9A5] text-[#6E6A60] cursor-not-allowed opacity-60"
            }`}
          >
            <UserCheck className={`w-4 h-4 ${guestStatus.allowed ? "text-[#C4452D]" : "text-[#6E6A60]"}`} />
            <span>
              {guestStatus.allowed
                ? `Continue as Guest (${guestStatus.remainingMinutes}m left today)`
                : `Guest limit reached (resets in ${guestStatus.resetHours}h)`}
            </span>
          </button>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t-2 border-[#141413]/20" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase">
              <span className="bg-[#EEE4D1] px-3 text-[#47453F] font-bold tracking-wider">
                or with email
              </span>
            </div>
          </div>
        </>
      )}

      {/* Auth Form */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {isSignup && (
          <>
            <div>
              <label htmlFor="auth-full-name" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Full Name
              </label>
              <input
                id="auth-full-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Jane Doe"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 focus:border-black focus:ring-1 focus:ring-black outline-none text-xs text-gray-950 transition-colors"
              />
            </div>
            <div>
              <label htmlFor="auth-institution" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                Academic Institution / Lab
              </label>
              <input
                id="auth-institution"
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Stanford University, MIT, etc."
                className="w-full px-3.5 py-2 rounded-xl border border-gray-300 focus:border-black focus:ring-1 focus:ring-black outline-none text-xs text-gray-950 transition-colors"
              />
            </div>
          </>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
            Email Address
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@institution.edu"
            className="w-full px-3.5 py-2 rounded-xl border border-gray-300 focus:border-black focus:ring-1 focus:ring-black outline-none text-xs text-gray-950 transition-colors"
          />
        </div>

        {!isForgot && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="auth-password" className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                Password
              </label>
              {!isSignup && (
                <Link
                  href="/forgot-password"
                  className="text-[11px] text-gray-600 hover:text-black cursor-pointer font-medium"
                >
                  Forgot password?
                </Link>
              )}
            </div>
            <input
              id="auth-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2 rounded-xl border border-gray-300 focus:border-black focus:ring-1 focus:ring-black outline-none text-xs text-gray-950 transition-colors"
            />
          </div>
        )}

        {isSignup && (
          <div>
            <label htmlFor="auth-confirm-password" className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
              Confirm Password
            </label>
            <input
              id="auth-confirm-password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2 rounded-xl border border-gray-300 focus:border-black focus:ring-1 focus:ring-black outline-none text-xs text-gray-950 transition-colors"
            />
            {confirmPassword && confirmPassword !== password && (
              <p className="mt-1 text-[11px] text-red-600 font-medium">
                Passwords do not match.
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="nb-btn nb-btn-primary mt-2 w-full py-3 px-6 text-xs sm:text-sm disabled:opacity-50"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          {isForgot
            ? "Send Recovery Link"
            : isSignup
            ? "Create Free Researcher Account"
            : "Log In to Dashboard"}
        </button>

        {isForgot && (
          <Link
            href="/login"
            className="text-center text-xs text-gray-600 hover:text-black font-semibold mt-2"
          >
            Back to Log In
          </Link>
        )}
      </form>

      {/* Footer Disclaimer */}
      <p className="mt-6 text-center text-[11px] text-gray-600 leading-normal">
        By continuing, you agree to ResearchSathi&apos;s{" "}
        <span className="underline hover:text-black cursor-pointer">Terms of Service</span> and{" "}
        <span className="underline hover:text-black cursor-pointer">Privacy Policy</span>.
      </p>
    </div>
  );
}
