"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  signupAction,
  resendVerificationEmailAction,
} from "../actions";
import {
  COUNTRY_CALLING_OPTIONS,
  DEFAULT_COUNTRY_ISO,
  detectCountryFromInternationalInput,
  getCountryByIso,
  validateAndNormalizePhone,
} from "@/lib/utils/phone";
import {
  Loader2,
  ArrowRight,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  Phone,
  ChevronDown,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  MailCheck,
  RefreshCw,
  Pencil,
} from "lucide-react";
import { BackButton } from "@/components/ui/back-button";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface VerificationState {
  email: string;
  fullName: string;
  phone: string;
  countryCode: string;
}

export default function SignupPage() {
  // Controlled fields so validation or auth failures never clear Full Name, Email, or Phone
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_ISO);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<
    "fullName" | "email" | "phone" | "password" | "confirmPassword" | null
  >(null);

  const [verificationState, setVerificationState] =
    useState<VerificationState | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);

  const fullNameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  const selectedCountry = getCountryByIso(countryCode);

  const handlePhoneChange = (rawValue: string) => {
    const trimmed = rawValue.trim();
    const digitsOnly = trimmed.replace(/\D/g, "");

    // Auto-detect country when pasting or typing full international +... format
    if (trimmed.startsWith("+") && (digitsOnly.length >= 5 || trimmed.includes(" "))) {
      const detected = detectCountryFromInternationalInput(trimmed, countryCode);
      if (detected) {
        setCountryCode(detected.country.iso);
        setPhone(detected.nationalNumber);
        return;
      }
    }

    setPhone(rawValue);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setErrorField(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName) {
      setFormError("Please enter your full name.");
      setErrorField("fullName");
      fullNameInputRef.current?.focus();
      return;
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setFormError("Please enter a valid email address (e.g. name@example.com).");
      setErrorField("email");
      emailInputRef.current?.focus();
      return;
    }

    const phoneValidation = validateAndNormalizePhone(phone, countryCode);
    if (!phoneValidation.valid) {
      setFormError(phoneValidation.error || "Please enter a valid phone number.");
      setErrorField("phone");
      phoneInputRef.current?.focus();
      return;
    }

    if (!password) {
      setPassword("");
      setConfirmPassword("");
      setFormError("Please enter a password.");
      setErrorField("password");
      passwordInputRef.current?.focus();
      return;
    }

    if (password.length < 6) {
      // Preserve Full Name, Email Address, and Phone Number; clear only Password and Confirm Password
      setPassword("");
      setConfirmPassword("");
      setFormError("Password must be at least 6 characters long.");
      setErrorField("password");
      passwordInputRef.current?.focus();
      return;
    }

    if (password !== confirmPassword) {
      // Preserve Full Name, Email Address, and Phone Number; clear only Password and Confirm Password
      setPassword("");
      setConfirmPassword("");
      setFormError("Passwords do not match. Please re-enter both password fields.");
      setErrorField("confirmPassword");
      passwordInputRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.set("fullName", trimmedName);
      formData.set("email", trimmedEmail);
      formData.set("countryCode", phoneValidation.country.iso);
      formData.set("phone", phoneValidation.e164 || phone.trim());
      formData.set("password", password);
      formData.set("confirmPassword", confirmPassword);

      const result = await signupAction(null, formData);

      if (result?.error) {
        setFormError(result.error);
        setErrorField(result.errorField ?? null);
        // Never clear Full Name, Email Address, or Phone Number on auth/validation failure; clear only passwords
        if (result.clearPasswords !== false) {
          setPassword("");
          setConfirmPassword("");
        }
        return;
      }

      if (result?.needsVerification) {
        setPassword("");
        setConfirmPassword("");
        setResendSuccess(null);
        setResendError(null);
        setVerificationState({
          email: result.email || trimmedEmail,
          fullName: result.fullName || trimmedName,
          phone: result.phone || phoneValidation.e164 || phone.trim(),
          countryCode: result.countryCode || phoneValidation.country.iso,
        });
      }
    } catch {
      // NEXT_REDIRECT throws in local fallback mode; ignore redirect exceptions
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendEmail = async () => {
    if (!verificationState?.email || isResending) return;

    setIsResending(true);
    setResendSuccess(null);
    setResendError(null);

    try {
      const result = await resendVerificationEmailAction(verificationState.email);
      if (result.error) {
        setResendError(result.error);
      } else if (result.success) {
        setResendSuccess(result.success);
      }
    } catch {
      setResendError("Unable to resend verification email right now. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  const handleChangeEmail = () => {
    if (verificationState) {
      setFullName(verificationState.fullName);
      setEmail(verificationState.email);
      setCountryCode(verificationState.countryCode);
    }
    setVerificationState(null);
    setFormError(null);
    setErrorField(null);
    setResendSuccess(null);
    setResendError(null);
    setPassword("");
    setConfirmPassword("");
    setTimeout(() => {
      emailInputRef.current?.focus();
      emailInputRef.current?.select();
    }, 0);
  };

  // Confirmation screen shown after successful account creation requiring email verification
  if (verificationState) {
    return (
      <div className="w-full max-w-md p-5 sm:p-8 space-y-5 sm:space-y-6 bg-[#FFFFFF] border border-[#E8DCC8] rounded-2xl shadow-[0_12px_40px_rgba(59,36,22,0.08)] font-sans">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleChangeEmail}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#806B57] hover:text-[#3B2416] transition-colors cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5 text-[#C8891A]" />
            <span>Change email</span>
          </button>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8EC] border border-[#E8DCC8] px-2.5 py-1 text-[11px] font-medium text-[#806B57]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#C8891A]" />
            Email Verification Required
          </span>
        </div>

        <div className="flex flex-col items-center text-center space-y-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF8EC] border border-[#E8DCC8] shadow-2xs">
            <MailCheck className="h-7 w-7 text-[#C8891A]" />
          </div>
          <h1 className="font-serif text-2xl sm:text-[26px] font-semibold tracking-tight text-[#3B2416]">
            Verify Your Email Address
          </h1>
          <p className="text-xs sm:text-sm text-[#806B57] leading-relaxed">
            Your account has been created successfully. We&apos;ve sent a verification link to your email address. Please verify your email before logging in.
          </p>
        </div>

        <div className="rounded-xl bg-[#FFFDF7] border border-[#E8DCC8] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFF8EC] border border-[#E8DCC8]">
              <Mail className="h-4 w-4 text-[#C8891A]" />
            </div>
            <div className="min-w-0 text-left">
              <p className="text-[11px] uppercase tracking-wider font-medium text-[#806B57]">
                Verification email sent to
              </p>
              <p className="text-sm font-medium text-[#3B2416] truncate">
                {verificationState.email}
              </p>
            </div>
          </div>
        </div>

        {resendSuccess && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3 text-xs sm:text-sm rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{resendSuccess}</span>
          </div>
        )}

        {resendError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 text-xs sm:text-sm rounded-xl bg-red-50 border border-red-200 text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
            <span>{resendError}</span>
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleResendEmail}
            disabled={isResending}
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8891A] text-white font-medium text-sm hover:bg-[#B37814] transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-sm cursor-pointer"
          >
            {isResending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sending verification email...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                <span>Resend Verification Email</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleChangeEmail}
            disabled={isResending}
            className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-[#E8DCC8] bg-[#FFFDF7] text-[#3B2416] font-medium text-sm hover:bg-[#FFF8EC] transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Pencil className="h-4 w-4 text-[#C8891A]" />
            <span>Change Email Address</span>
          </button>
        </div>

        <div className="pt-2 border-t border-[#E8DCC8]/70 text-center space-y-2">
          <p className="text-xs text-[#806B57]">
            Already clicked the verification link in your inbox?
          </p>
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-[#C8891A] hover:underline"
          >
            <span>Go to Sign In</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md p-5 sm:p-8 space-y-5 sm:space-y-6 bg-[#FFFFFF] border border-[#E8DCC8] rounded-2xl shadow-[0_12px_40px_rgba(59,36,22,0.08)] font-sans">
      <div className="flex items-center justify-between gap-2">
        <BackButton fallbackHref="/login" label="Back" />
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF8EC] border border-[#E8DCC8] px-2.5 py-1 text-[11px] font-medium text-[#806B57]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#C8891A]" />
          Secure Registration
        </span>
      </div>

      <div className="flex flex-col items-center text-center space-y-2">
        <Link href="/" className="flex items-center gap-2.5 group transition-opacity">
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-white border border-[#E8DCC8] ring-1 ring-[#C8891A]/20 p-1 overflow-hidden shrink-0 shadow-2xs">
            <img
              src="/logo.png"
              alt="Kanhaiya Collection Logo"
              className="h-full w-full object-contain"
            />
          </div>
          <span className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#3B2416]">
            Kanhaiya Collection
          </span>
        </Link>
        <h1 className="font-serif text-2xl sm:text-[26px] font-semibold tracking-tight text-[#3B2416] pt-2">
          Create an Account
        </h1>
        <p className="text-xs sm:text-sm text-[#806B57] font-normal">
          Sign up to track orders, manage addresses, and shop securely
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3 text-xs sm:text-sm rounded-xl bg-red-50 border border-red-200 text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="space-y-1.5 text-left">
          <label
            className="text-xs font-medium uppercase tracking-wider text-[#806B57]"
            htmlFor="fullName"
          >
            Full Name
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#806B57]/75" />
            <input
              ref={fullNameInputRef}
              id="fullName"
              name="fullName"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={isSubmitting}
              placeholder="Your Name"
              className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-[#FFFDF7] text-sm text-[#3B2416] placeholder-[#806B57]/60 focus:outline-none focus:ring-2 focus:ring-[#C8891A]/35 focus:border-[#C8891A] transition-colors disabled:opacity-60 ${
                errorField === "fullName" ? "border-red-400" : "border-[#E8DCC8]"
              }`}
            />
          </div>
        </div>

        <div className="space-y-1.5 text-left">
          <label
            className="text-xs font-medium uppercase tracking-wider text-[#806B57]"
            htmlFor="email"
          >
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#806B57]/75" />
            <input
              ref={emailInputRef}
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSubmitting}
              placeholder="you@example.com"
              className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-[#FFFDF7] text-sm text-[#3B2416] placeholder-[#806B57]/60 focus:outline-none focus:ring-2 focus:ring-[#C8891A]/35 focus:border-[#C8891A] transition-colors disabled:opacity-60 ${
                errorField === "email" ? "border-red-400" : "border-[#E8DCC8]"
              }`}
            />
          </div>
        </div>

        <div className="space-y-1.5 text-left">
          <label
            className="text-xs font-medium uppercase tracking-wider text-[#806B57]"
            htmlFor="phone"
          >
            Phone Number
          </label>
          <div className="flex items-stretch gap-2">
            {/* Country Calling Code Selector with Flag */}
            <div className="relative shrink-0">
              <div
                aria-hidden="true"
                className={`h-11 px-2.5 sm:px-3 inline-flex items-center justify-between gap-1.5 rounded-xl border bg-[#FFFDF7] text-sm text-[#3B2416] min-w-[92px] sm:min-w-[104px] transition-colors ${
                  errorField === "phone" ? "border-red-400" : "border-[#E8DCC8]"
                } ${isSubmitting ? "opacity-60" : ""}`}
              >
                <span className="text-base leading-none">{selectedCountry.flag}</span>
                <span className="tabular-nums text-xs sm:text-sm font-semibold">
                  {selectedCountry.dialCode}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#806B57]" />
              </div>
              <select
                id="countryCode"
                name="countryCode"
                aria-label="Country code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                disabled={isSubmitting}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {COUNTRY_CALLING_OPTIONS.map((c) => (
                  <option key={c.iso} value={c.iso}>
                    {c.flag} {c.name} ({c.dialCode})
                  </option>
                ))}
              </select>
            </div>

            {/* National / International Phone Input */}
            <div className="relative flex-1 min-w-0">
              <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#806B57]/75" />
              <input
                ref={phoneInputRef}
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                required
                autoComplete="tel-national"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                disabled={isSubmitting}
                placeholder={selectedCountry.example}
                className={`w-full h-11 pl-10 pr-3.5 rounded-xl border bg-[#FFFDF7] text-sm text-[#3B2416] placeholder-[#806B57]/60 focus:outline-none focus:ring-2 focus:ring-[#C8891A]/35 focus:border-[#C8891A] transition-colors disabled:opacity-60 ${
                  errorField === "phone" ? "border-red-400" : "border-[#E8DCC8]"
                }`}
              />
            </div>
          </div>
          <p className="text-[11px] text-[#806B57]/85">
            {selectedCountry.name} ({selectedCountry.dialCode}) &middot; e.g.{" "}
            {selectedCountry.dialCode} {selectedCountry.example}
          </p>
        </div>

        <div className="space-y-1.5 text-left">
          <label
            className="text-xs font-medium uppercase tracking-wider text-[#806B57]"
            htmlFor="password"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#806B57]/75" />
            <input
              ref={passwordInputRef}
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isSubmitting}
              placeholder="Minimum 6 characters"
              className={`w-full h-11 pl-10 pr-11 rounded-xl border bg-[#FFFDF7] text-sm text-[#3B2416] placeholder-[#806B57]/60 focus:outline-none focus:ring-2 focus:ring-[#C8891A]/35 focus:border-[#C8891A] transition-colors disabled:opacity-60 ${
                errorField === "password" ? "border-red-400" : "border-[#E8DCC8]"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={isSubmitting}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-[#806B57] hover:text-[#3B2416] hover:bg-[#FFF8EC] focus:outline-none focus:ring-2 focus:ring-[#C8891A]/35 transition-colors cursor-pointer disabled:opacity-50"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="space-y-1.5 text-left">
          <label
            className="text-xs font-medium uppercase tracking-wider text-[#806B57]"
            htmlFor="confirmPassword"
          >
            Confirm Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#806B57]/75" />
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              disabled={isSubmitting}
              placeholder="Re-enter password"
              className={`w-full h-11 pl-10 pr-11 rounded-xl border bg-[#FFFDF7] text-sm text-[#3B2416] placeholder-[#806B57]/60 focus:outline-none focus:ring-2 focus:ring-[#C8891A]/35 focus:border-[#C8891A] transition-colors disabled:opacity-60 ${
                errorField === "confirmPassword" ? "border-red-400" : "border-[#E8DCC8]"
              }`}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              disabled={isSubmitting}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
              aria-pressed={showConfirmPassword}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-lg text-[#806B57] hover:text-[#3B2416] hover:bg-[#FFF8EC] focus:outline-none focus:ring-2 focus:ring-[#C8891A]/35 transition-colors cursor-pointer disabled:opacity-50"
            >
              {showConfirmPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl bg-[#C8891A] text-white font-medium text-sm hover:bg-[#B37814] transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-sm cursor-pointer"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Creating account...</span>
            </>
          ) : (
            <>
              <span>Create Account</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="pt-2 border-t border-[#E8DCC8]/70 text-center text-xs sm:text-sm text-[#806B57]">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-[#C8891A] hover:underline">
          Sign in
        </Link>
      </div>
    </div>
  );
}
