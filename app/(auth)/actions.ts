"use server";

import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import {
  registerLocalUser,
  authenticateLocalUser,
  setSessionCookie,
  clearSessionCookie,
} from "@/lib/auth/local-auth";
import { isUserAdmin } from "@/lib/auth/role-check";
import { validateAndNormalizePhone } from "@/lib/utils/phone";
import { mergeGuestCartToAuthenticatedUser } from "@/lib/data/cart";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function getRequestOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "");
  }
  try {
    const hdrs = await headers();
    const host = hdrs.get("x-forwarded-host") || hdrs.get("host");
    const proto =
      hdrs.get("x-forwarded-proto") ||
      (host && (host.includes("localhost") || host.startsWith("127.0.0.1"))
        ? "http"
        : "https");
    if (host) {
      return `${proto}://${host}`;
    }
  } catch {
    // Fallback to localhost if headers() is unavailable
  }
  return "http://localhost:3000";
}

function getEmailVerificationRedirectUrl(origin: string): string {
  const verifiedMessage = encodeURIComponent(
    "Your email has been verified successfully. You can now log in."
  );
  return `${origin}/auth/callback?type=signup&next=${encodeURIComponent(
    `/login?message=${verifiedMessage}`
  )}`;
}

export type SignupActionResult = {
  error?: string;
  errorField?: "fullName" | "email" | "phone" | "password" | "confirmPassword";
  clearPasswords?: boolean;
  needsVerification?: boolean;
  email?: string;
  fullName?: string;
  phone?: string;
  countryCode?: string;
};

export async function signupAction(
  prevState: SignupActionResult | null,
  formData: FormData
): Promise<SignupActionResult> {
  const fullName = ((formData.get("fullName") as string) || "").trim();
  const email = ((formData.get("email") as string) || "").trim().toLowerCase();
  const countryCode = ((formData.get("countryCode") as string) || "IN").trim().toUpperCase();
  const rawPhone = ((formData.get("phone") as string) || "").trim();
  const password = (formData.get("password") as string) || "";
  const confirmPassword = (formData.get("confirmPassword") as string) || "";

  // 1. Validation
  if (!fullName) {
    return {
      error: "Please enter your full name.",
      errorField: "fullName",
      clearPasswords: false,
    };
  }

  if (!email) {
    return {
      error: "Please enter your email address.",
      errorField: "email",
      clearPasswords: false,
    };
  }

  if (!EMAIL_REGEX.test(email)) {
    return {
      error: "Please enter a valid email address (e.g. name@example.com).",
      errorField: "email",
      clearPasswords: false,
    };
  }

  const phoneCheck = validateAndNormalizePhone(rawPhone, countryCode);
  if (!phoneCheck.valid || !phoneCheck.e164) {
    return {
      error: phoneCheck.error || "Please enter a valid phone number.",
      errorField: "phone",
      clearPasswords: false,
    };
  }
  const normalizedPhone = phoneCheck.e164;

  if (!password) {
    return {
      error: "Please enter a password.",
      errorField: "password",
      clearPasswords: true,
    };
  }

  if (password.length < 6) {
    return {
      error: "Password must be at least 6 characters long.",
      errorField: "password",
      clearPasswords: true,
    };
  }

  if (password !== confirmPassword) {
    return {
      error: "Passwords do not match. Please re-enter your password.",
      errorField: "confirmPassword",
      clearPasswords: true,
    };
  }

  // 2. Production / Cloud Supabase Provider Mode
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();

      // Prevent duplicate phone number registrations where verifiable
      if (isSupabaseServiceConfigured()) {
        try {
          const serviceClient = createServiceClient();
          const { data: existingPhoneUser } = await serviceClient
            .from("profiles")
            .select("id")
            .eq("phone", normalizedPhone)
            .limit(1)
            .maybeSingle();

          if (existingPhoneUser) {
            return {
              error:
                "An account with this phone number already exists. Please use a different phone number or log in instead.",
              errorField: "phone",
              clearPasswords: true,
            };
          }
        } catch {
          // Ignore service lookup issue and continue with standard signup flow
        }
      } else {
        try {
          const { data: isAvailable, error: rpcError } = await (supabase as any).rpc(
            "is_phone_available",
            { p_phone: normalizedPhone }
          );
          if (!rpcError && isAvailable === false) {
            return {
              error:
                "An account with this phone number already exists. Please use a different phone number or log in instead.",
              errorField: "phone",
              clearPasswords: true,
            };
          }
        } catch {
          // Ignore if optional RPC migration 006 has not been applied yet
        }
      }

      const origin = await getRequestOrigin();
      const emailRedirectTo = getEmailVerificationRedirectUrl(origin);

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo,
          // Keep phone inside user_metadata so email verification stays mandatory without SMS OTP
          data: {
            full_name: fullName,
            phone: normalizedPhone,
            phone_country: phoneCheck.country.iso,
          },
        },
      });

      if (error) {
        const msg = error.message || "";
        const lowerMsg = msg.toLowerCase();
        if (msg.includes("fetch failed") || msg.includes("Failed to fetch") || error.status === 0) {
          return {
            error:
              "Unable to reach the authentication service. Please check your network connection or verify NEXT_PUBLIC_SUPABASE_URL in .env.local.",
            clearPasswords: true,
          };
        }
        if (lowerMsg.includes("already registered") || lowerMsg.includes("already exists")) {
          return {
            error: "An account with this email address already exists. Please log in instead.",
            errorField: "email",
            clearPasswords: true,
          };
        }
        if (lowerMsg.includes("phone") || lowerMsg.includes("idx_profiles_phone_unique")) {
          return {
            error:
              "An account with this phone number already exists or the number is invalid. Please check and try again.",
            errorField: "phone",
            clearPasswords: true,
          };
        }
        if (lowerMsg.includes("password") || error.code === "weak_password") {
          return {
            error:
              msg ||
              "Your password does not meet security requirements. Please choose a stronger password.",
            errorField: "password",
            clearPasswords: true,
          };
        }
        return {
          error: msg || "Unable to create your account. Please try again.",
          clearPasswords: true,
        };
      }

      // Supabase returns empty identities array when email enumeration protection matches an existing verified account
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          error: "An account with this email address already exists. Please log in instead.",
          errorField: "email",
          clearPasswords: true,
        };
      }

      // Associate normalized phone number and full name directly with the newly created user's profile
      if (data.user?.id && isSupabaseServiceConfigured()) {
        try {
          const serviceClient = createServiceClient();
          const { error: profileUpsertError } = await serviceClient
            .from("profiles")
            .upsert(
              {
                id: data.user.id,
                email: data.user.email || email,
                full_name: fullName,
                phone: normalizedPhone,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "id" }
            );

          if (profileUpsertError?.code === "23505") {
            return {
              error:
                "This phone number is already associated with another account. Please update your phone number.",
              errorField: "phone",
              clearPasswords: true,
            };
          }
        } catch {
          // handle_new_user() trigger + verification callback / login fallback will also sync phone
        }
      }

      // Enforce email verification before allowing a signed-in session
      if (data.session) {
        await supabase.auth.signOut();
      }

      revalidatePath("/", "layout");

      return {
        needsVerification: true,
        email: data.user?.email || email,
        fullName,
        phone: normalizedPhone,
        countryCode: phoneCheck.country.iso,
      };
    } catch (err: any) {
      if (err?.message?.includes("NEXT_REDIRECT") || err?.digest?.includes("NEXT_REDIRECT")) {
        throw err;
      }
      return {
        error:
          "Unable to connect to the authentication service. Please check your Supabase configuration or network connection.",
        clearPasswords: true,
      };
    }
  }

  // 3. Local Development Mode (when Supabase credentials are not configured)
  const result = await registerLocalUser({
    fullName,
    email,
    phone: normalizedPhone,
    password,
  });

  if (result.error || !result.user) {
    return {
      error: result.error || "Failed to create account.",
      errorField: result.error?.toLowerCase().includes("phone") ? "phone" : undefined,
      clearPasswords: true,
    };
  }

  // Sign in newly registered local user
  await setSessionCookie(result.user);
  await mergeGuestCartToAuthenticatedUser(result.user.id);
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/", "layout");
  redirect("/");
}

export async function resendVerificationEmailAction(
  emailInput: string
): Promise<{ success?: string; error?: string }> {
  const email = (emailInput || "").trim().toLowerCase();

  if (!email || !EMAIL_REGEX.test(email)) {
    return { error: "Please provide a valid email address." };
  }

  if (!isSupabaseConfigured()) {
    return {
      error:
        "Email verification resend requires Supabase Authentication to be configured.",
    };
  }

  try {
    const supabase = await createClient();
    const origin = await getRequestOrigin();
    const emailRedirectTo = getEmailVerificationRedirectUrl(origin);

    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo,
      },
    });

    if (error) {
      const msg = error.message || "";
      const lowerMsg = msg.toLowerCase();
      if (lowerMsg.includes("rate limit") || lowerMsg.includes("security purposes")) {
        return {
          error:
            msg ||
            "Please wait a moment before requesting another verification email.",
        };
      }
      if (msg.includes("fetch failed") || msg.includes("Failed to fetch") || error.status === 0) {
        return {
          error:
            "Unable to reach the authentication service. Please check your network connection and try again.",
        };
      }
      return { error: msg || "Failed to resend verification email. Please try again." };
    }

    return {
      success: `A fresh verification link has been sent to ${email}. Please check your inbox and spam folder.`,
    };
  } catch {
    return {
      error: "Unable to reach the authentication service. Please try again later.",
    };
  }
}

export async function loginAction(prevState: any, formData: FormData) {
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  const password = formData.get("password") as string;
  let redirectPath = ((formData.get("redirect") as string) || "/").trim();

  // Guard against open redirect attacks: only relative internal paths permitted
  if (!redirectPath.startsWith("/") || redirectPath.startsWith("//")) {
    redirectPath = "/";
  }

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  if (!EMAIL_REGEX.test(email)) {
    return { error: "Please enter a valid email address." };
  }

  // 1. Production / Cloud Supabase Provider Mode
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        const msg = error.message || "";
        if (msg.includes("fetch failed") || msg.includes("Failed to fetch") || error.status === 0) {
          return {
            error:
              "Unable to reach the authentication service. Please check your network connection or verify NEXT_PUBLIC_SUPABASE_URL in .env.local.",
          };
        }
        if (msg.includes("Invalid login credentials")) {
          return { error: "Invalid email or password. Please verify your credentials." };
        }
        if (msg.includes("Email not confirmed")) {
          return {
            error:
              "Your email has not been verified yet. Please check your inbox for the verification link before logging in.",
            needsVerification: true,
            unverifiedEmail: email,
          };
        }
        return { error: error.message };
      }

      if (!data.user?.email_confirmed_at && !data.user?.confirmed_at) {
        await supabase.auth.signOut();
        return {
          error:
            "Your email has not been verified yet. Please verify your email address before logging in.",
          needsVerification: true,
          unverifiedEmail: email,
        };
      }

      // Fetch authoritative database record from public.profiles
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, full_name, phone, role, avatar_url")
        .eq("id", data.user.id)
        .single();

      // Ensure verified signup phone metadata is persisted to profiles row for the authenticated user
      const metadataPhone =
        typeof data.user.user_metadata?.phone === "string"
          ? data.user.user_metadata.phone.trim()
          : "";
      const metadataFullName =
        typeof data.user.user_metadata?.full_name === "string"
          ? data.user.user_metadata.full_name.trim()
          : "";

      if (
        (metadataPhone && !profile?.phone) ||
        (metadataFullName && !profile?.full_name)
      ) {
        await supabase
          .from("profiles")
          .update({
            ...(metadataPhone && !profile?.phone ? { phone: metadataPhone } : {}),
            ...(metadataFullName && !profile?.full_name
              ? { full_name: metadataFullName }
              : {}),
            updated_at: new Date().toISOString(),
          })
          .eq("id", data.user.id);
      }

      const isAdmin = isUserAdmin(data.user, profile);

      // Merge any guest cart items into this authenticated user's Supabase cart
      await mergeGuestCartToAuthenticatedUser(data.user.id, supabase);

      revalidatePath("/cart");
      revalidatePath("/checkout");
      revalidatePath("/", "layout");

      // Redirect administrator automatically to /admin if no specific destination requested
      if (isAdmin) {
        if (redirectPath === "/" || redirectPath === "/admin") {
          redirect("/admin");
        }
      } else if (redirectPath.startsWith("/admin")) {
        // Non-admin attempting to access admin route
        redirect("/403");
      }

      redirect(redirectPath);
    } catch (err: any) {
      if (err?.message?.includes("NEXT_REDIRECT") || err?.digest?.includes("NEXT_REDIRECT")) {
        throw err;
      }
      return {
        error:
          "Unable to connect to the authentication service. Please verify your network connection and credentials.",
      };
    }
  }

  // 2. Local Development Mode (when Supabase credentials are not configured)
  const result = await authenticateLocalUser({ email, password });

  if (result.error || !result.user) {
    return { error: result.error || "Invalid email or password." };
  }

  await setSessionCookie(result.user);
  await mergeGuestCartToAuthenticatedUser(result.user.id);
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/", "layout");

  const isAdmin = isUserAdmin(result.user);

  // Route to admin if legitimate administrator
  if (isAdmin) {
    if (redirectPath === "/" || redirectPath === "/admin") {
      redirect("/admin");
    }
  } else if (redirectPath.startsWith("/admin")) {
    redirect("/403");
  }

  redirect(redirectPath);
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore network errors during sign out
    }
  }

  await clearSessionCookie();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function forgotPasswordAction(prevState: any, formData: FormData) {
  const email = (formData.get("email") as string)?.trim().toLowerCase();

  if (!email || !EMAIL_REGEX.test(email)) {
    return { error: "Please enter a valid email address." };
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const origin = await getRequestOrigin();

      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${origin}/auth/callback?next=/reset-password`,
      });

      if (error) {
        return { error: error.message };
      }

      return {
        success:
          "Password reset instructions have been sent to your email. Please check your inbox and click the link to proceed.",
      };
    } catch {
      return { error: "Unable to reach the authentication service. Please try again later." };
    }
  }

  // Local Development Mode
  const { createPasswordResetToken } = await import("@/lib/auth/local-auth");
  const result = await createPasswordResetToken(email);

  if (result.error) {
    return { error: result.error };
  }

  return {
    success:
      "Password reset link generated. In local development mode, use the link below to set your new password:",
    resetUrl: `/reset-password?email=${encodeURIComponent(email)}&token=${result.token}`,
  };
}

export async function resetPasswordAction(prevState: any, formData: FormData) {
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string;
  const email = (formData.get("email") as string)?.trim().toLowerCase();
  const token = (formData.get("token") as string)?.trim();

  if (!password || !confirmPassword) {
    return { error: "Please fill in all fields." };
  }

  if (password.length < 6) {
    return { error: "Password must be at least 6 characters long." };
  }

  if (password !== confirmPassword) {
    return { error: "Passwords do not match. Please re-enter your new password." };
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.updateUser({
        password: password,
      });

      if (error) {
        return { error: error.message };
      }

      revalidatePath("/", "layout");
      return { success: "Your password has been updated successfully! You can now log in." };
    } catch {
      return { error: "Unable to reach the authentication service. Please try again later." };
    }
  }

  // Local Development Mode
  const { resetLocalUserPassword, getLocalSession, setSessionCookie } = await import(
    "@/lib/auth/local-auth"
  );

  let targetEmail = email;
  let resetToken = token || null;

  if (!targetEmail) {
    const session = await getLocalSession();
    if (session) {
      targetEmail = session.email;
      resetToken = null;
    }
  }

  if (!targetEmail) {
    return {
      error:
        "Email address is required to reset your password. Please provide your email or use the reset link.",
    };
  }

  const result = await resetLocalUserPassword({
    email: targetEmail,
    token: resetToken,
    newPassword: password,
  });

  if (!result.success || !result.user) {
    return { error: result.error || "Failed to update password." };
  }

  await setSessionCookie(result.user);
  await mergeGuestCartToAuthenticatedUser(result.user.id);
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/", "layout");

  return {
    success:
      "Your password has been updated successfully! Your account is now active with the new password.",
  };
}
