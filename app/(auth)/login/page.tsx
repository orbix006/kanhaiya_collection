"use client";

import { useActionState, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { loginAction, resendVerificationEmailAction } from "../actions";
import {
  Loader2,
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  Lock,
  ShieldCheck,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import { BackButton } from "@/components/ui/back-button";
import {
  createClient,
  isBrowserSupabaseConfigured,
} from "@/lib/supabase/client";

function GoogleLogo({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get("redirect") || "/";
  const safeRedirect =
    rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")
      ? rawRedirect
      : "/";
  const message = searchParams.get("message");
  const urlError = searchParams.get("error");

  const [state, formAction, isPending] = useActionState(loginAction, null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [isResendingVerification, setIsResendingVerification] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  const loginState = state as {
    error?: string;
    needsVerification?: boolean;
    unverifiedEmail?: string;
  } | null;

  const activeError = oauthError || loginState?.error || urlError;
  const isBusy = isPending || isGoogleLoading;

  const handleResendVerification = async () => {
    const targetEmail = loginState?.unverifiedEmail || email.trim();
    if (!targetEmail || isResendingVerification) return;

    setIsResendingVerification(true);
    setResendMessage(null);
    setResendError(null);
    try {
      const result = await resendVerificationEmailAction(targetEmail);
      if (result.error) {
        setResendError(result.error);
      } else if (result.success) {
        setResendMessage(result.success);
      }
    } catch {
      setResendError("Unable to resend verification email. Please try again.");
    } finally {
      setIsResendingVerification(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setOauthError(null);

    if (!isBrowserSupabaseConfigured()) {
      setOauthError(
        "Google sign-in is currently unavailable. Please log in with email and password."
      );
      return;
    }

    setIsGoogleLoading(true);
    try {
      const supabase = createClient();
      const baseOrigin =
        (typeof window !== "undefined" ? window.location.origin : "") ||
        process.env.NEXT_PUBLIC_SITE_URL ||
        "";

      const redirectTo = `${baseOrigin}/auth/callback?next=${encodeURIComponent(
        safeRedirect
      )}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            access_type: "offline",
            prompt: "select_account",
          },
        },
      });

      if (error) {
        setOauthError(
          error.message || "Unable to start Google sign-in. Please try again."
        );
        setIsGoogleLoading(false);
      }
    } catch (err: any) {
      setOauthError(
        err?.message ||
          "Could not connect to Google sign-in. Please verify your connection."
      );
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="w-full max-w-[440px] bg-white border border-[#E5DDD0] rounded-3xl shadow-[0_12px_40px_rgba(59,36,22,0.08)] overflow-hidden font-sans">
      {/* Subtle Top Accent Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#722F37]/70 via-[#722F37] to-[#8B4513]/70" />

      <div className="p-5 sm:p-8 space-y-6">
        {/* Top Row: Back Button & Security Badge */}
        <div className="flex items-center justify-between gap-2">
          <BackButton fallbackHref="/" label="Back" />
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8F5EF] border border-[#E5DDD0] text-[11px] font-medium text-[#292929]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#722F37]" />
            <span>Secure Sign-In</span>
          </div>
        </div>

        {/* Brand Identity & Heading */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 group transition-opacity hover:opacity-90"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white border border-[#E5DDD0] ring-1 ring-[#722F37]/20 p-1 overflow-hidden shrink-0 shadow-xs">
              <img
                src="/logo.png"
                alt="Kanhaiya Collection Logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="text-left">
              <span className="block font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#172A40] leading-none">
                Kanhaiya Collection
              </span>
              <span className="block font-devanagari text-xs sm:text-sm tracking-normal text-[#9E2A47] font-medium mt-1">
                आओ ठाकुरजी करें श्रृंगार
              </span>
            </div>
          </Link>

          <div className="pt-2 space-y-1">
            <h1 className="font-serif text-2xl sm:text-[28px] font-semibold tracking-tight text-[#172A40] leading-tight">
              Sign in to your account
            </h1>
            <p className="text-xs sm:text-sm text-[#292929] font-normal">
              Access your orders, saved addresses, and spiritual catalog
            </p>
          </div>
        </div>

        {/* Status / Feedback Alerts */}
        {message && (
          <div
            role="status"
            className="p-3.5 text-xs sm:text-sm rounded-xl bg-[#F8F5EF] border border-[#722F37]/30 text-[#172A40] leading-relaxed"
          >
            {message}
          </div>
        )}

        {activeError && (
          <div
            role="alert"
            className="flex flex-col gap-2.5 p-3.5 text-xs sm:text-sm rounded-xl bg-red-50/90 border border-red-200 text-red-700 leading-relaxed"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{activeError}</span>
            </div>
            {loginState?.needsVerification && (loginState?.unverifiedEmail || email.trim()) && (
              <div className="pl-6">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isResendingVerification}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#172A40] underline underline-offset-2 hover:text-[#172A40] disabled:opacity-50 cursor-pointer"
                >
                  {isResendingVerification ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Sending verification link...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Resend verification email</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {resendMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 text-xs sm:text-sm rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 leading-relaxed"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{resendMessage}</span>
          </div>
        )}

        {resendError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 text-xs sm:text-sm rounded-xl bg-red-50/90 border border-red-200 text-red-700 leading-relaxed"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{resendError}</span>
          </div>
        )}

        {/* Primary Google OAuth Button */}
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isBusy}
            className="w-full h-11 px-4 inline-flex items-center justify-center gap-3 rounded-xl border border-[#E5DDD0] bg-white text-sm font-semibold text-[#172A40] hover:bg-[#FFFFFF] hover:border-[#722F37]/50 active:scale-[0.99] transition-all shadow-2xs disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {isGoogleLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#722F37]" />
                <span>Connecting to Google...</span>
              </>
            ) : (
              <>
                <GoogleLogo className="h-4 w-4 shrink-0" />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Subtle OR Divider */}
          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[#E5DDD0]" />
            <span className="shrink-0 px-3 text-[11px] font-semibold uppercase tracking-widest text-[#292929]/80">
              OR
            </span>
            <div className="flex-grow border-t border-[#E5DDD0]" />
          </div>
        </div>

        {/* Credentials Sign-In Form */}
        <form action={formAction} className="space-y-4">
          <input type="hidden" name="redirect" value={safeRedirect} />

          {/* Email Field */}
          <div className="space-y-1.5 text-left">
            <label
              className="block text-xs font-semibold uppercase tracking-wider text-[#292929]"
              htmlFor="email"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#292929]/70" />
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isBusy}
                placeholder="you@example.com"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#E5DDD0] bg-[#FFFFFF] text-sm text-[#172A40] placeholder-[#292929]/55 focus:bg-white focus:outline-none focus:border-[#722F37] focus:ring-2 focus:ring-[#722F37]/20 transition-all disabled:opacity-60"
              />
            </div>
          </div>

          {/* Password Field with Show/Hide Toggle */}
          <div className="space-y-1.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <label
                className="block text-xs font-semibold uppercase tracking-wider text-[#292929]"
                htmlFor="password"
              >
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs text-[#722F37] font-semibold hover:text-[#722F37] hover:underline transition-colors"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#292929]/70" />
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isBusy}
                placeholder="Enter your password"
                className="w-full h-11 pl-10 pr-11 rounded-xl border border-[#E5DDD0] bg-[#FFFFFF] text-sm text-[#172A40] placeholder-[#292929]/55 focus:bg-white focus:outline-none focus:border-[#722F37] focus:ring-2 focus:ring-[#722F37]/20 transition-all disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                title={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-[#292929] hover:text-[#172A40] hover:bg-[#E5DDD0]/70 transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isBusy}
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-[#172A40] text-white font-semibold text-sm hover:bg-[#101E2E] active:scale-[0.99] transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-[0_4px_14px_rgba(200,137,26,0.28)] cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer Links */}
        <div className="pt-2 border-t border-[#E5DDD0]/70 text-center space-y-2">
          <p className="text-xs sm:text-sm text-[#292929]">
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="font-semibold text-[#722F37] hover:text-[#722F37] hover:underline transition-colors"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-[440px] p-8 bg-white border border-[#E5DDD0] rounded-3xl text-center text-sm text-[#292929] font-sans shadow-sm">
          Loading sign-in form...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
