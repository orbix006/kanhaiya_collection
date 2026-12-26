import { NextRequest, NextResponse } from "next/server";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  isRazorpayConfigured,
  verifyRazorpaySignature,
} from "@/lib/razorpay";
import { verifyRazorpayPaymentAction } from "@/app/(public)/checkout/actions";
import { verifyCsrfAndOrigin } from "@/lib/security/payment-guard";

interface VerifyPaymentBody {
  razorpay_order_id?: unknown;
  razorpay_payment_id?: unknown;
  razorpay_signature?: unknown;
  order_id?: unknown;
}

export async function POST(request: NextRequest) {
  const csrf = verifyCsrfAndOrigin(request);
  if (!csrf.ok) {
    return NextResponse.json(
      { verified: false, error: csrf.error || "Forbidden" },
      { status: 403 }
    );
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json(
          { verified: false, error: "Authentication required." },
          { status: 401 }
        );
      }
    } catch {
      return NextResponse.json(
        { verified: false, error: "Authentication required." },
        { status: 401 }
      );
    }
  }

  let body: VerifyPaymentBody;

  try {
    body = (await request.json()) as VerifyPaymentBody;
  } catch {
    return NextResponse.json(
      { verified: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const razorpayOrderId =
    typeof body?.razorpay_order_id === "string" ? body.razorpay_order_id.trim() : "";
  const razorpayPaymentId =
    typeof body?.razorpay_payment_id === "string"
      ? body.razorpay_payment_id.trim()
      : "";
  const razorpaySignature =
    typeof body?.razorpay_signature === "string"
      ? body.razorpay_signature.trim()
      : "";
  const internalOrderId =
    typeof body?.order_id === "string" ? body.order_id.trim() : "";

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !internalOrderId) {
    return NextResponse.json(
      {
        verified: false,
        error:
          "Missing required fields: order_id, razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.",
      },
      { status: 400 }
    );
  }

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      {
        verified: false,
        error: "Payment verification is not configured on the server.",
      },
      { status: 401 }
    );
  }

  const isValidSignature = verifyRazorpaySignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  if (!isValidSignature) {
    return NextResponse.json(
      {
        verified: false,
        error: "Invalid payment signature. Order will not be marked as paid.",
      },
      { status: 400 }
    );
  }

  // If tied to a checkout order, finalize database ledger confirmation + clear cart
  if (internalOrderId) {
    const confirmResult = await verifyRazorpayPaymentAction({
      orderId: internalOrderId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (confirmResult?.error) {
      return NextResponse.json(
        { verified: false, error: confirmResult.error },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        verified: true,
        success: true,
        orderId: confirmResult?.orderId || internalOrderId,
      },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      verified: true,
      success: true,
    },
    { status: 200 }
  );
}
