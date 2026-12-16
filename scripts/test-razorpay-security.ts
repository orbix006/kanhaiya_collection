import crypto from "crypto";
import { NextRequest } from "next/server";
import { getDemoCartStore, getUserCart } from "../lib/data/cart";
import { getLocalStoreData, saveLocalStoreData, type Product } from "../lib/store";
import {
  getDemoOrdersStore,
  getDemoWebhookEventsStore,
  getOrderById,
  isPaymentSettled,
  type AddressSnapshot,
} from "../lib/data/orders";
import {
  createCodOrderService,
  createRazorpayOrderService,
  reconcileOrderPaymentService,
  verifyRazorpayPaymentService,
  type AuthenticatedPaymentActor,
} from "../lib/services/payment-service";
import {
  cancelOrderByAdminService,
  initiateAdminRefundService,
} from "../lib/services/admin-refund-service";
import {
  generateDevSandboxSignature,
  getServerRazorpayWebhookSecret,
} from "../lib/razorpay";
import { POST as webhookRoutePost } from "../app/api/webhooks/razorpay/route";
import { POST as createOrderRoutePost } from "../app/api/payments/create-order/route";
import { POST as verifyPaymentRoutePost } from "../app/api/payments/verify/route";
import { GET as reconciliationExportGet } from "../app/api/admin/orders/reconciliation/export/route";

interface TestCaseResult {
  section: string;
  name: string;
  passed: boolean;
  detail?: string;
}

function signWebhook(rawBody: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

function makeWebhookRequest(
  rawBody: string,
  signature: string | null,
  eventId?: string
): NextRequest {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (signature !== null) {
    headers["x-razorpay-signature"] = signature;
  }
  if (eventId) {
    headers["x-razorpay-event-id"] = eventId;
  }
  return new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
    method: "POST",
    headers,
    body: rawBody,
  });
}

async function runLiveHttpServerProbes(
  baseUrl: string,
  webhookSecret: string,
  record: (section: string, name: string, cond: boolean, detail?: string) => void
) {
  const section = "4. Live Local Dev Server HTTP Probes";
  console.log(`\n--- ${section} (${baseUrl}) ---`);

  try {
    const pingRes = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(2000) });
    record(
      section,
      "Security headers (CSP + X-Frame-Options + X-Content-Type-Options) present on HTTP responses",
      Boolean(pingRes.headers.get("content-security-policy")) &&
        pingRes.headers.get("x-frame-options") === "DENY" &&
        pingRes.headers.get("x-content-type-options") === "nosniff"
    );

    const unauthCreateRes = await fetch(`${baseUrl}/api/payments/create-order`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ shippingAddress: {} }),
    });
    record(
      section,
      "Unauthenticated HTTP POST /api/payments/create-order rejected (401)",
      unauthCreateRes.status === 401,
      `status=${unauthCreateRes.status}`
    );

    const csrfRes = await fetch(`${baseUrl}/api/payments/verify`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://evil-attacker.example",
        "sec-fetch-site": "cross-site",
      },
      body: JSON.stringify({ orderId: "order_1" }),
    });
    record(
      section,
      "Cross-origin CSRF POST /api/payments/verify blocked (403)",
      csrfRes.status === 403,
      `status=${csrfRes.status}`
    );

    const badWebhookRes = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": "f".repeat(64),
      },
      body: JSON.stringify({ event: "payment.captured" }),
    });
    record(
      section,
      "HTTP POST /api/webhooks/razorpay rejects invalid signature (400)",
      badWebhookRes.status === 400,
      `status=${badWebhookRes.status}`
    );

    // Non-destructive signed webhook ping against test event with dummy unknown order
    const probePayload = JSON.stringify({
      id: `evt_probe_${Date.now()}`,
      event: "order.paid",
      payload: {
        order: { entity: { id: "order_nonexistent_probe_1", amount: 10000, currency: "INR" } },
      },
    });
    const signedWebhookRes = await fetch(`${baseUrl}/api/webhooks/razorpay`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": signWebhook(probePayload, webhookSecret),
      },
      body: probePayload,
    });
    record(
      section,
      "HTTP POST /api/webhooks/razorpay accepts authentic Test-Mode signature safely (200)",
      signedWebhookRes.status === 200,
      `status=${signedWebhookRes.status}`
    );

    const unauthExportRes = await fetch(`${baseUrl}/api/admin/orders/reconciliation/export`, {
      method: "GET",
    });
    record(
      section,
      "Unauthenticated GET /api/admin/orders/reconciliation/export blocked (401)",
      unauthExportRes.status === 401,
      `status=${unauthExportRes.status}`
    );
  } catch (err) {
    console.log(
      `  ℹ️  INFO: Local dev server not reachable at ${baseUrl} (${
        err instanceof Error ? err.message : "offline"
      }). Skipping TCP socket probes; route handlers are still exercised in-process below.`
    );
  }
}

async function runRazorpaySecuritySuite() {
  console.log("=================================================================");
  console.log("  KANHAIYA COLLECTION — RAZORPAY TEST-MODE SECURITY VERIFICATION");
  console.log("=================================================================\n");

  const results: TestCaseResult[] = [];
  function check(section: string, name: string, passed: boolean, detail?: string) {
    results.push({ section, name, passed, detail });
    const icon = passed ? "✅ PASS" : "❌ FAIL";
    console.log(`  ${icon}: ${name}${detail ? ` (${detail})` : ""}`);
  }

  // Ensure Test Mode & webhook secret before probing live server or running isolated suite
  const webhookSecret = getServerRazorpayWebhookSecret();
  const baseUrl = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

  // ---------------------------------------------------------------
  // Run Optional Live Dev Server HTTP Probes (non-destructive)
  // ---------------------------------------------------------------
  await runLiveHttpServerProbes(baseUrl, webhookSecret, check);

  // Isolate sandbox store so live Supabase or storefront JSON is never polluted
  const origSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origStoreData = getLocalStoreData();
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://placeholder-project.supabase.co";

  const userA: AuthenticatedPaymentActor = {
    userId: "sec-test-user-a",
    email: "usera@example.com",
    isAdmin: false,
    isDemoActor: true,
  };
  const userB: AuthenticatedPaymentActor = {
    userId: "sec-test-user-b",
    email: "userb@example.com",
    isAdmin: false,
    isDemoActor: true,
  };
  const userC: AuthenticatedPaymentActor = {
    userId: "sec-test-user-c",
    email: "userc@example.com",
    isAdmin: false,
    isDemoActor: true,
  };
  const adminUser: AuthenticatedPaymentActor = {
    userId: "sec-test-admin",
    email: "admin@kanhaiyacollection.com",
    isAdmin: true,
    isDemoActor: true,
  };

  const mainProduct: Product = {
    id: `sec-prod-main-${Date.now()}`,
    category_id: "cat-1",
    name: "Test Mode Panchaloha Krishna Idol",
    slug: `test-mode-panchaloha-krishna-${Date.now()}`,
    description: "Test fixture item",
    brand: "Kanhaiya Collection",
    base_price: 2499,
    compare_at_price: 2999,
    stock_quantity: 10,
    sold_count: 0,
    is_active: true,
    is_featured_top_seller: false,
    image_url: "/images/hero-murti.jpg",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    images: [{ image_url: "/images/hero-murti.jpg", display_order: 1, is_primary: true }],
    variants: [],
  };

  const limitedProduct: Product = {
    ...mainProduct,
    id: `sec-prod-limited-${Date.now()}`,
    name: "Limited Edition 1-Piece Brass Shankh",
    slug: `limited-brass-shankh-${Date.now()}`,
    base_price: 2100,
    stock_quantity: 1,
  };

  const validAddress: AddressSnapshot = {
    full_name: "Priya Chatterjee",
    phone: "9830011223",
    address_line1: "14 Park Mansion",
    city: "Kolkata",
    state: "West Bengal",
    postal_code: "700016",
    country: "India",
  };

  try {
    getDemoCartStore().clear();
    getDemoOrdersStore().clear();
    getDemoWebhookEventsStore().clear();

    saveLocalStoreData({
      ...origStoreData,
      products: [mainProduct, limitedProduct, ...(origStoreData.products || [])],
    });

    // ===============================================================
    // 1. TAMPERING & SIGNATURE SECURITY TESTS
    // ===============================================================
    const sec1 = "1. Tampering & Signature Security";
    console.log(`\n--- ${sec1} ---`);

    // 1.1 Amount tampering rejected via server-side pricing
    getDemoCartStore().set(userA.userId, [
      {
        id: "cart-tamp-1",
        user_id: userA.userId,
        product_id: mainProduct.id,
        variant_id: null,
        quantity: 2, // 2 x 2499 = ₹4998 (499800 paise)
        added_at: new Date().toISOString(),
      },
    ]);

    const trustedCartA = await getUserCart(userA.userId);
    const expectedAmountPaise = Math.round(trustedCartA.total * 100);

    const tamperedCreateRes = await createRazorpayOrderService(
      userA,
      {
        shippingAddress: validAddress,
        useSameBilling: true,
        // Attacker attempts to inject fake total/discount/price
        total: 1,
        subtotal: 1,
        discount: 99999,
        shipping_fee: 0,
      } as any,
      "ip-user-a-1"
    );

    check(
      sec1,
      "Server ignores tampered frontend price/discount and computes trusted INR paise",
      Boolean(tamperedCreateRes.ok && tamperedCreateRes.data?.amount === expectedAmountPaise),
      `computed=${tamperedCreateRes.data?.amount} expected=${expectedAmountPaise}`
    );

    const orderA = tamperedCreateRes.data!;

    // 1.2 Route-level unauthorized actor + Service-level missing, malformed, and forged HMAC signatures rejected
    const missingSigServiceRes = await verifyRazorpayPaymentService(userA, {
      orderId: orderA.orderId,
      razorpayOrderId: orderA.razorpayOrderId,
      razorpayPaymentId: "pay_test_12345",
    });
    check(
      sec1,
      "Service rejects missing signature with 400",
      !missingSigServiceRes.ok && missingSigServiceRes.status === 400,
      `status=${missingSigServiceRes.status}`
    );

    const routeUnauthorizedOrBadRes = await verifyPaymentRoutePost(
      new NextRequest("http://localhost:3000/api/payments/verify", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({
          orderId: orderA.orderId,
          razorpayOrderId: orderA.razorpayOrderId,
          razorpayPaymentId: "pay_test_12345",
        }),
      })
    );
    check(
      sec1,
      "Route rejects unauthorized/missing signature request (400/401/403)",
      routeUnauthorizedOrBadRes.status === 400 ||
        routeUnauthorizedOrBadRes.status === 401 ||
        routeUnauthorizedOrBadRes.status === 403,
      `status=${routeUnauthorizedOrBadRes.status}`
    );

    const malformedSigRes = await verifyRazorpayPaymentService(userA, {
      orderId: orderA.orderId,
      razorpayOrderId: orderA.razorpayOrderId,
      razorpayPaymentId: "pay_malformed_1",
      razorpaySignature: "not-a-valid-64-char-hex-sig",
    });
    check(
      sec1,
      "Service rejects malformed signature (non-hex) and keeps order unfulfilled",
      !malformedSigRes.ok &&
        malformedSigRes.status === 400 &&
        (await getOrderById(orderA.orderId, userA.userId))?.status === "pending"
    );

    const forgedSigRes = await verifyRazorpayPaymentService(userA, {
      orderId: orderA.orderId,
      razorpayOrderId: orderA.razorpayOrderId,
      razorpayPaymentId: "pay_forged_123456",
      razorpaySignature: "c".repeat(64),
    });
    const orderAfterForge = await getOrderById(orderA.orderId, userA.userId);
    check(
      sec1,
      "Service rejects forged 64-hex HMAC signature and leaves order unfulfilled",
      !forgedSigRes.ok &&
        forgedSigRes.status === 400 &&
        orderAfterForge?.status === "pending" &&
        !isPaymentSettled(orderAfterForge?.payment_status)
    );

    // 1.3 Cross-user IDOR check
    const payA = `pay_auth_a_${Date.now()}`;
    const validSigA = generateDevSandboxSignature(orderA.razorpayOrderId, payA);

    const idorVerify = await verifyRazorpayPaymentService(userB, {
      orderId: orderA.orderId,
      razorpayOrderId: orderA.razorpayOrderId,
      razorpayPaymentId: payA,
      razorpaySignature: validSigA,
    });
    const idorRead = await getOrderById(orderA.orderId, userB.userId);
    check(
      sec1,
      "IDOR blocked: User B cannot verify or read User A's order",
      !idorVerify.ok && idorVerify.status === 403 && idorRead === null
    );

    // 1.4 Client-spoofed razorpayOrderId rejected even with signature
    const spoofedOrderIdRes = await verifyRazorpayPaymentService(userA, {
      orderId: orderA.orderId,
      razorpayOrderId: "order_spoofed_999999",
      razorpayPaymentId: payA,
      razorpaySignature: validSigA,
    });
    check(
      sec1,
      "Rejects client-spoofed razorpay_order_id against server-stored razorpay_order_id",
      !spoofedOrderIdRes.ok && spoofedOrderIdRes.status === 400
    );

    // 1.5 Unauthenticated route call check
    const unauthCreate = await createOrderRoutePost(
      new NextRequest("http://localhost:3000/api/payments/create-order", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://attacker.example",
          "sec-fetch-site": "cross-site",
        },
        body: JSON.stringify({ shippingAddress: validAddress }),
      })
    );
    check(
      sec1,
      "Route enforces CSRF/Origin checks on payment endpoints (403)",
      unauthCreate.status === 403
    );

    // 1.6 Valid HMAC signature succeeds & transitions to 'captured' + 'confirmed'
    const validVerifyA = await verifyRazorpayPaymentService(userA, {
      orderId: orderA.orderId,
      razorpayOrderId: orderA.razorpayOrderId,
      razorpayPaymentId: payA,
      razorpaySignature: validSigA,
    });
    const settledOrderA = await getOrderById(orderA.orderId, userA.userId);
    const cartAfterA = await getUserCart(userA.userId);
    check(
      sec1,
      "Valid HMAC-SHA256 signature captures payment, confirms fulfillment, and clears cart",
      Boolean(
        validVerifyA.ok &&
          settledOrderA?.payment_status === "captured" &&
          settledOrderA?.status === "confirmed" &&
          cartAfterA.items.length === 0
      )
    );

    // 1.7 Route-level unauthenticated admin reconciliation export test
    const unauthExport = await reconciliationExportGet(
      new NextRequest("http://localhost:3000/api/admin/orders/reconciliation/export")
    );
    check(
      sec1,
      "Reconciliation export rejects non-admin demo actor or unauthorized caller",
      unauthExport.status === 401 || unauthExport.status === 403
    );

    // ===============================================================
    // 2. WEBHOOK IDEMPOTENCY & EDGE-CASE TESTS (via real /api/webhooks/razorpay route)
    // ===============================================================
    const sec2 = "2. Webhook Idempotency & Edge-Cases";
    console.log(`\n--- ${sec2} ---`);

    // Invalid webhook signature -> 400
    const badWhResp = await webhookRoutePost(
      makeWebhookRequest(JSON.stringify({ event: "payment.captured" }), "0".repeat(64))
    );
    check(
      sec2,
      "Webhook route rejects invalid X-Razorpay-Signature (400)",
      badWhResp.status === 400
    );

    // Create order B for webhook lifecycle tests
    getDemoCartStore().set(userB.userId, [
      {
        id: "cart-wh-b",
        user_id: userB.userId,
        product_id: mainProduct.id,
        variant_id: null,
        quantity: 1,
        added_at: new Date().toISOString(),
      },
    ]);
    const orderB = (await createRazorpayOrderService(userB, {
      shippingAddress: validAddress,
      useSameBilling: true,
    })).data!;

    // 2.1 payment.authorized keeps fulfillment at 'pending' (separates authorized vs captured)
    const whPayB = `pay_wh_b_${Date.now()}`;
    const authPayload = JSON.stringify({
      id: `evt_sec_auth_${Date.now()}`,
      event: "payment.authorized",
      payload: {
        payment: {
          entity: {
            id: whPayB,
            order_id: orderB.razorpayOrderId,
            amount: orderB.amount,
            currency: "INR",
            method: "upi",
            status: "authorized",
          },
        },
      },
    });
    const authWhResp = await webhookRoutePost(
      makeWebhookRequest(authPayload, signWebhook(authPayload, webhookSecret))
    );
    const afterAuthB = await getOrderById(orderB.orderId, userB.userId);
    check(
      sec2,
      "Webhook payment.authorized updates payment_status='authorized' while fulfillment stays 'pending'",
      authWhResp.status === 200 &&
        afterAuthB?.payment_status === "authorized" &&
        afterAuthB?.status === "pending"
    );

    // 2.2 payment.captured settles order + captures method/fee/tax
    const capEvtId = `evt_sec_cap_${Date.now()}`;
    const capPayload = JSON.stringify({
      id: capEvtId,
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: whPayB,
            order_id: orderB.razorpayOrderId,
            amount: orderB.amount,
            currency: "INR",
            method: "upi",
            fee: 5900,
            tax: 900,
            status: "captured",
          },
        },
      },
    });
    const capSig = signWebhook(capPayload, webhookSecret);
    const capWhResp = await webhookRoutePost(makeWebhookRequest(capPayload, capSig));
    const afterCapB = await getOrderById(orderB.orderId, userB.userId);
    const stockRightAfterCap =
      getLocalStoreData().products.find((p) => p.id === mainProduct.id)?.stock_quantity ?? 0;

    check(
      sec2,
      "Webhook payment.captured settles payment, records fee/tax, and confirms order",
      capWhResp.status === 200 &&
        afterCapB?.payment_status === "captured" &&
        afterCapB?.status === "confirmed" &&
        afterCapB?.gateway_fee_paise === 5900 &&
        afterCapB?.gateway_tax_paise === 900
    );

    // 2.3 Duplicate webhook replay (exact same event_id)
    const dupWhResp = await webhookRoutePost(makeWebhookRequest(capPayload, capSig));
    const dupJson = await dupWhResp.json();
    const stockAfterDupReplay =
      getLocalStoreData().products.find((p) => p.id === mainProduct.id)?.stock_quantity ?? 0;
    check(
      sec2,
      "Duplicate webhook replay (same event_id) acknowledged idempotently without re-decrementing stock",
      dupWhResp.status === 200 &&
        dupJson.status === "idempotent_duplicate_ignored" &&
        stockAfterDupReplay === stockRightAfterCap
    );

    // 2.4 Out-of-order payment.failed after capture does NOT downgrade settled order
    const lateFailPayload = JSON.stringify({
      id: `evt_sec_late_fail_${Date.now()}`,
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: whPayB,
            order_id: orderB.razorpayOrderId,
            amount: orderB.amount,
            currency: "INR",
            status: "failed",
          },
        },
      },
    });
    const lateFailResp = await webhookRoutePost(
      makeWebhookRequest(lateFailPayload, signWebhook(lateFailPayload, webhookSecret))
    );
    const afterLateFailB = await getOrderById(orderB.orderId, userB.userId);
    check(
      sec2,
      "Out-of-order payment.failed after payment.captured is ignored safely",
      lateFailResp.status === 200 && afterLateFailB?.payment_status === "captured"
    );

    // 2.5 Valid order.paid webhook & payment.failed on fresh pending order
    getDemoCartStore().set(userC.userId, [
      {
        id: "cart-wh-c",
        user_id: userC.userId,
        product_id: mainProduct.id,
        variant_id: null,
        quantity: 1,
        added_at: new Date().toISOString(),
      },
    ]);
    const orderC = (await createRazorpayOrderService(userC, {
      shippingAddress: validAddress,
      useSameBilling: true,
    })).data!;

    const failPayloadC = JSON.stringify({
      id: `evt_sec_fail_c_${Date.now()}`,
      event: "payment.failed",
      payload: {
        payment: {
          entity: {
            id: `pay_fail_c_${Date.now()}`,
            order_id: orderC.razorpayOrderId,
            amount: orderC.amount,
            currency: "INR",
            status: "failed",
          },
        },
      },
    });
    await webhookRoutePost(
      makeWebhookRequest(failPayloadC, signWebhook(failPayloadC, webhookSecret))
    );
    const afterFailC = await getOrderById(orderC.orderId, userC.userId);

    const paidPayloadC = JSON.stringify({
      id: `evt_sec_orderpaid_c_${Date.now()}`,
      event: "order.paid",
      payload: {
        order: {
          entity: {
            id: orderC.razorpayOrderId,
            amount: orderC.amount,
            currency: "INR",
            status: "paid",
          },
        },
        payment: {
          entity: {
            id: `pay_ok_c_${Date.now()}`,
            order_id: orderC.razorpayOrderId,
            amount: orderC.amount,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });
    await webhookRoutePost(
      makeWebhookRequest(paidPayloadC, signWebhook(paidPayloadC, webhookSecret))
    );
    const afterPaidC = await getOrderById(orderC.orderId, userC.userId);
    check(
      sec2,
      "Webhook payment.failed marks failed; subsequent authentic order.paid recovers order to captured",
      afterFailC?.payment_status === "failed" &&
        afterPaidC?.payment_status === "captured" &&
        afterPaidC?.status === "confirmed"
    );

    // ===============================================================
    // 3. CONCURRENCY, LIFECYCLE & REFUND TESTS
    // ===============================================================
    const sec3 = "3. Concurrency, Lifecycle & Refunds";
    console.log(`\n--- ${sec3} ---`);

    // 3.1 Concurrent checkout race on limited stock (stock = 1 across 3 buyers)
    for (const actor of [userA, userB, userC]) {
      getDemoCartStore().set(actor.userId, [
        {
          id: `cart-conc-${actor.userId}`,
          user_id: actor.userId,
          product_id: limitedProduct.id,
          variant_id: null,
          quantity: 1,
          added_at: new Date().toISOString(),
        },
      ]);
    }

    const concurrentAttempts = await Promise.all([
      createRazorpayOrderService(userA, { shippingAddress: validAddress, useSameBilling: true }, "conc-a"),
      createRazorpayOrderService(userB, { shippingAddress: validAddress, useSameBilling: true }, "conc-b"),
      createRazorpayOrderService(userC, { shippingAddress: validAddress, useSameBilling: true }, "conc-c"),
    ]);

    const succeededConc = concurrentAttempts.filter((r) => r.ok);
    const conflictConc = concurrentAttempts.filter((r) => !r.ok && r.status === 409);
    const limitedStockAfterRace =
      getLocalStoreData().products.find((p) => p.id === limitedProduct.id)?.stock_quantity ?? -1;

    check(
      sec3,
      "Concurrent checkouts on 1-unit stock permit exactly 1 order and block 2 oversells (409)",
      succeededConc.length === 1 && conflictConc.length === 2 && limitedStockAfterRace === 0,
      `ok=${succeededConc.length} rejected=${conflictConc.length} stock=${limitedStockAfterRace}`
    );

    // 3.2 Pending session expiry reconciliation restores reserved stock back to 1
    const winnerOrder = succeededConc[0].data!;
    const winnerActor = [userA, userB, userC].find((u) =>
      getDemoOrdersStore()
        .get(u.userId)
        ?.some((o) => o.id === winnerOrder.orderId)
    )!;
    const storedWinner = getDemoOrdersStore()
      .get(winnerActor.userId)!
      .find((o) => o.id === winnerOrder.orderId)!;
    storedWinner.expires_at = new Date(Date.now() - 60_000).toISOString();

    const reconRes = await reconcileOrderPaymentService(winnerActor, winnerOrder.orderId);
    const limitedStockAfterExpiry =
      getLocalStoreData().products.find((p) => p.id === limitedProduct.id)?.stock_quantity ?? -1;

    check(
      sec3,
      "Expired pending checkout reconciliation cancels unpaid order and restores reserved stock (0 -> 1)",
      reconRes.ok === true &&
        reconRes.data?.reconciled === true &&
        reconRes.data?.paymentStatus === "cancelled" &&
        limitedStockAfterExpiry === 1,
      `stock=${limitedStockAfterExpiry}`
    );

    // 3.3 Concurrent COD race after stock restored to 1
    for (const actor of [userA, userB]) {
      getDemoCartStore().set(actor.userId, [
        {
          id: `cart-cod-conc-${actor.userId}`,
          user_id: actor.userId,
          product_id: limitedProduct.id,
          variant_id: null,
          quantity: 1,
          added_at: new Date().toISOString(),
        },
      ]);
    }
    const codRace = await Promise.all([
      createCodOrderService(userA, { shippingAddress: validAddress, useSameBilling: true }, "cod-a"),
      createCodOrderService(userB, { shippingAddress: validAddress, useSameBilling: true }, "cod-b"),
    ]);
    check(
      sec3,
      "Concurrent COD checkout on 1-unit stock permits 1 order and blocks oversell (409)",
      codRace.filter((r) => r.ok).length === 1 &&
        codRace.filter((r) => !r.ok && r.status === 409).length === 1
    );

    // Cancel COD winner as admin -> restores stock back to 1
    const codWinnerId = codRace.find((r) => r.ok)!.data!.orderId;
    const codCancelRes = await cancelOrderByAdminService(adminUser, {
      orderId: codWinnerId,
      reason: "Test cleanup cancellation",
    });
    check(
      sec3,
      "Admin cancellation of unpaid COD order restores inventory cleanly",
      codCancelRes.ok === true &&
        codCancelRes.data?.inventoryRestored === true &&
        getLocalStoreData().products.find((p) => p.id === limitedProduct.id)?.stock_quantity === 1
    );

    // 3.4 Partial refund -> webhook confirmation -> second partial refund -> full refund + over-refund check
    const expectedTotalInr = expectedAmountPaise / 100;
    const remainingPaise = expectedAmountPaise - 100000;
    const remainingInr = remainingPaise / 100;

    const partialRef1 = await initiateAdminRefundService(adminUser, {
      orderId: orderA.orderId,
      amountInr: 1000,
      reason: "Partial goodwill refund",
    });
    check(
      sec3,
      `Partial refund (₹1000 of ₹${expectedTotalInr}) starts in 'pending' state`,
      partialRef1.ok === true &&
        partialRef1.data?.refund.status === "pending" &&
        partialRef1.data?.paymentStatus === "captured"
    );

    // Confirm first partial refund via webhook
    const partialRef1Id = partialRef1.data!.refund.refundId;
    const partialWh1 = JSON.stringify({
      id: `evt_part_ref_1_${Date.now()}`,
      event: "refund.processed",
      payload: {
        refund: {
          entity: {
            id: partialRef1Id,
            payment_id: payA,
            order_id: orderA.razorpayOrderId,
            amount: 100000,
          },
        },
      },
    });
    await webhookRoutePost(makeWebhookRequest(partialWh1, signWebhook(partialWh1, webhookSecret)));
    const afterPartial1 = await getOrderById(orderA.orderId, userA.userId);
    check(
      sec3,
      "Processed partial refund preserves payment_status='captured' and records refunded_amount_paise=100000",
      afterPartial1?.payment_status === "captured" &&
        afterPartial1?.refunded_amount_paise === 100000
    );

    // Attempt over-refund (exceeds remaining balance) -> rejected!
    const overRefund = await initiateAdminRefundService(adminUser, {
      orderId: orderA.orderId,
      amountInr: remainingInr + 50,
      reason: "Over-refund violation check",
    });
    check(
      sec3,
      `Over-refund exceeding remaining captured balance (₹${remainingInr + 50} > ₹${remainingInr}) is strictly rejected`,
      !overRefund.ok && overRefund.status === 400
    );

    // Second refund for exact remaining balance -> full refund confirmed via webhook
    const stockBeforeFinalRefund =
      getLocalStoreData().products.find((p) => p.id === mainProduct.id)?.stock_quantity ?? 0;
    const partialRef2 = await initiateAdminRefundService(adminUser, {
      orderId: orderA.orderId,
      amountInr: remainingInr,
      reason: "Remaining balance refund",
    });
    const partialRef2Id = partialRef2.data!.refund.refundId;
    const partialWh2 = JSON.stringify({
      id: `evt_part_ref_2_${Date.now()}`,
      event: "refund.processed",
      payload: {
        refund: {
          entity: {
            id: partialRef2Id,
            payment_id: payA,
            order_id: orderA.razorpayOrderId,
            amount: remainingPaise,
          },
        },
      },
    });
    await webhookRoutePost(makeWebhookRequest(partialWh2, signWebhook(partialWh2, webhookSecret)));
    const afterFullRefund = await getOrderById(orderA.orderId, userA.userId);
    const stockAfterFinalRefund =
      getLocalStoreData().products.find((p) => p.id === mainProduct.id)?.stock_quantity ?? 0;

    check(
      sec3,
      "Final remaining refund transitions order to 'refunded' and restores item stock (+2 qty)",
      afterFullRefund?.payment_status === "refunded" &&
        afterFullRefund?.status === "refunded" &&
        afterFullRefund?.refunded_amount_paise === expectedAmountPaise &&
        stockAfterFinalRefund === stockBeforeFinalRefund + 2,
      `stock=${stockBeforeFinalRefund}->${stockAfterFinalRefund}`
    );
  } finally {
    // Always restore original local store & env vars so live data is untouched
    getDemoCartStore().clear();
    getDemoOrdersStore().clear();
    getDemoWebhookEventsStore().clear();
    saveLocalStoreData(origStoreData);
    process.env.NEXT_PUBLIC_SUPABASE_URL = origSupabaseUrl;
  }

  // Final Report Summary
  const passedCount = results.filter((r) => r.passed).length;
  const failedResults = results.filter((r) => !r.passed);

  console.log("\n=================================================================");
  console.log(`  TEST SUMMARY: ${passedCount} / ${results.length} CHECKS PASSED`);
  console.log("=================================================================");

  if (failedResults.length > 0) {
    console.error("\nFailed Cases:");
    for (const f of failedResults) {
      console.error(`  - [${f.section}] ${f.name} ${f.detail || ""}`);
    }
    process.exit(1);
  }
}

runRazorpaySecuritySuite().catch((err) => {
  console.error("Fatal error running Razorpay security test suite:", err);
  process.exit(1);
});
