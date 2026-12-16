import { NextRequest, NextResponse } from "next/server";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  RazorpayIntegrationError,
} from "@/lib/razorpay";

interface CreateOrderBody {
  amount?: unknown;
  currency?: unknown;
  receipt?: unknown;
}

export async function POST(request: NextRequest) {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        return NextResponse.json(
          { error: "Authentication required." },
          { status: 401 }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }
  }

  let body: CreateOrderBody;

  try {
    body = (await request.json()) as CreateOrderBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsedAmount = Number(body?.amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 100) {
    return NextResponse.json(
      { error: "Amount must be a valid number of at least 100 paise (INR 1.00)." },
      { status: 400 }
    );
  }

  const currencyRaw =
    typeof body?.currency === "string" && body.currency.trim()
      ? body.currency.trim().toUpperCase()
      : "INR";

  if (currencyRaw !== "INR") {
    return NextResponse.json(
      { error: "Only INR currency is supported." },
      { status: 400 }
    );
  }

  const receipt =
    typeof body?.receipt === "string" && body.receipt.trim()
      ? body.receipt.trim().slice(0, 40)
      : `rcpt_${Date.now()}`;

  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      { error: "Payment gateway authentication is not configured." },
      { status: 401 }
    );
  }

  try {
    const order = await createRazorpayOrder({
      amount: Math.round(parsedAmount),
      currency: "INR",
      receipt,
      requireConfigured: true,
    });

    return NextResponse.json(
      {
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    if (err instanceof RazorpayIntegrationError) {
      const httpStatus =
        err.statusCode === 401 ? 401 : err.statusCode === 400 ? 400 : 500;
      return NextResponse.json(
        {
          error:
            httpStatus === 401
              ? "Payment gateway authentication failed."
              : httpStatus === 400
                ? err.message
                : "Failed to initialize payment order.",
        },
        { status: httpStatus }
      );
    }

    return NextResponse.json(
      { error: "Failed to create Razorpay order." },
      { status: 500 }
    );
  }
}
