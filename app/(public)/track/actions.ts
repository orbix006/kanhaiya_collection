"use server";

import { headers } from "next/headers";
import { trackPublicOrder } from "@/lib/data/orders";
import { checkRateLimit } from "@/lib/security/rate-limit";
import type { OrderDetails } from "@/lib/data/order-types";

export async function trackOrderLookupAction(
  orderNumber: string,
  contact: string
): Promise<{ success?: boolean; order?: OrderDetails | null; error?: string }> {
  try {
    const cleanNum = orderNumber?.trim().toUpperCase();
    const cleanContact = contact?.trim();

    if (!cleanNum) {
      return { error: "Order number is required." };
    }
    if (!cleanContact) {
      return { error: "Registered 10-digit phone number or email is required for verification." };
    }

    const reqHeaders = await headers();
    const ip = (reqHeaders.get("x-forwarded-for") || "127.0.0.1").split(",")[0].trim();
    const rl = checkRateLimit({
      key: `track-order:${ip}`,
      limit: 12,
      windowMs: 5 * 60_000,
    });
    if (!rl.allowed) {
      return {
        error: `Too many order tracking attempts. Please try again in ${rl.retryAfterSeconds} seconds.`,
      };
    }

    const order = await trackPublicOrder(cleanNum, cleanContact);
    if (!order) {
      return {
        error:
          "No matching order found for this reference and contact. Please verify your order number.",
      };
    }

    return {
      success: true,
      order,
    };
  } catch (err: any) {
    return {
      error: err?.message || "Failed to retrieve order tracking information.",
    };
  }
}
