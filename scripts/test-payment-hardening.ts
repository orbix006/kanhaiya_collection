import fs from "fs";
import path from "path";
import crypto from "crypto";
import { getDemoCartStore, getUserCart } from "../lib/data/cart";
import { addToCartAction } from "../app/(public)/cart/actions";
import { getLocalStoreData, saveLocalStoreData, type Product } from "../lib/store";
import {
  canTransitionPaymentStatus,
  getDemoOrdersStore,
  getDemoWebhookEventsStore,
  getOrderById,
  isPaymentSettled,
  type AddressSnapshot,
} from "../lib/data/orders";
import {
  createRazorpayOrderService,
  processRazorpayWebhookService,
  reconcileOrderPaymentService,
  verifyRazorpayPaymentService,
  type AuthenticatedPaymentActor,
} from "../lib/services/payment-service";
import {
  generateDevSandboxSignature,
  getServerRazorpayWebhookSecret,
} from "../lib/razorpay";
import {
  applyPaymentRateLimit,
  detectProhibitedPaymentInstrumentFields,
  sanitizeInputValue,
} from "../lib/security/payment-guard";
import {
  cancelOrderByAdminService,
  initiateAdminRefundService,
} from "../lib/services/admin-refund-service";
import { maskEmail, maskPhone, redactLogMetadata } from "../lib/security/logger";
import { escapeCsvCell } from "../app/api/admin/orders/reconciliation/export/route";
import { buildContentSecurityPolicy } from "../next.config";

function signWebhookBody(rawBody: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
}

async function runPaymentHardeningSuite() {
  console.log("🔒 Starting Razorpay Payment Hardening Verification Suite...\n");

  let total = 0;
  let passed = 0;

  function assert(condition: boolean, label: string, detail?: string) {
    total++;
    if (condition) {
      console.log(`  ✅ PASS: ${label}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${label}${detail ? ` -> ${detail}` : ""}`);
    }
  }

  // Force offline demo mode for isolated unit/integration execution
  const origSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://placeholder-project.supabase.co";

  const origStoreData = getLocalStoreData();
  const fixtureProduct: Product = {
    id: `prod-hardening-test-${Date.now()}`,
    category_id: "cat-1",
    name: "Hardening Test Brass Idol",
    slug: `hardening-test-brass-idol-${Date.now()}`,
    description: "Test fixture idol",
    brand: "Kanhaiya Collection",
    base_price: 2499,
    compare_at_price: 2999,
    stock_quantity: 20,
    sold_count: 0,
    is_active: true,
    is_featured_top_seller: false,
    image_url: "/images/hero-murti.jpg",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    images: [{ image_url: "/images/hero-murti.jpg", display_order: 1, is_primary: true }],
    variants: [],
  };

  saveLocalStoreData({
    ...origStoreData,
    products: [fixtureProduct, ...(origStoreData.products || [])],
  });

  try {

  const actorA: AuthenticatedPaymentActor = {
    userId: "user-alice-123",
    email: "alice@example.com",
    isAdmin: false,
    isDemoActor: true,
  };
  const actorB: AuthenticatedPaymentActor = {
    userId: "user-bob-456",
    email: "bob@example.com",
    isAdmin: false,
    isDemoActor: true,
  };

  getDemoCartStore().clear();
  getDemoOrdersStore().clear();
  getDemoWebhookEventsStore().clear();

  const validAddress: AddressSnapshot = {
    full_name: "Meera Devi",
    phone: "9876543210",
    address_line1: "42 Temple Street",
    city: "Kolkata",
    state: "West Bengal",
    postal_code: "700001",
    country: "India",
  };

  // -------------------------------------------------------
  // 1. Secret Isolation & Client Bundle Checks
  // -------------------------------------------------------
  console.log("--- 1. Secret & Environment Isolation ---");
  const checkoutViewSource = fs.readFileSync(
    path.join(process.cwd(), "components", "checkout", "checkout-view.tsx"),
    "utf8"
  );
  assert(
    !checkoutViewSource.includes("rzp_test_placeholder_secret"),
    "Client checkout component contains zero hardcoded Razorpay secrets"
  );
  assert(
    !checkoutViewSource.includes('import("crypto")') &&
      !checkoutViewSource.includes("createHmac"),
    "Client checkout component performs zero client-side HMAC signing"
  );
  assert(
    !checkoutViewSource.includes("RAZORPAY_KEY_SECRET") &&
      !checkoutViewSource.includes("RAZORPAY_WEBHOOK_SECRET"),
    "Client checkout component never references server secret env vars"
  );

  // -------------------------------------------------------
  // 2. Sanitization & Server-Side Pricing
  // -------------------------------------------------------
  console.log("\n--- 2. Input Sanitization, Server Pricing & Order Creation ---");
  const dirtyPayload = JSON.parse(
    '{"name":"  Krishna\\u0000  ","$ne":"hack","__proto__":{"polluted":true},"nested":{"$gt":1,"city":"Mathura"}}'
  );
  const sanitized = sanitizeInputValue(dirtyPayload);
  assert(sanitized.name === "Krishna", "Strips null bytes & trims strings");
  assert(!("$ne" in sanitized), "Strips Mongo/NoSQL '$' operator keys");
  assert(!Object.prototype.hasOwnProperty.call(sanitized, "__proto__"), "Strips prototype pollution keys");
  assert(!("$gt" in sanitized.nested) && sanitized.nested.city === "Mathura", "Recursively sanitizes nested objects");

  const product = fixtureProduct;
  getDemoCartStore().set(actorA.userId, [
    {
      id: "ci-1",
      user_id: actorA.userId,
      product_id: product.id,
      variant_id: null,
      quantity: 1,
      added_at: new Date().toISOString(),
    },
  ]);

  const expectedCart = await getUserCart(actorA.userId);
  const createRes = await createRazorpayOrderService(
    actorA,
    {
      shippingAddress: validAddress,
      useSameBilling: true,
      // Attempted client-side price tampering
      total: 1,
      discount: 99999,
      shipping_fee: 0,
    } as any,
    "test-ip-alice"
  );

  assert(
    createRes.ok === true && Boolean(createRes.data),
    "Creates Razorpay order server-side",
    createRes.error
  );
  if (!createRes.ok || !createRes.data) {
    throw new Error(`Aborting after createRazorpayOrderService failure: ${createRes.error}`);
  }
  const createdOrderData = createRes.data!;
  assert(
    createdOrderData.amount === Math.round(expectedCart.total * 100),
    `Server calculates exact INR paise (${createdOrderData.amount}) ignoring tampered client total`
  );
  assert(createdOrderData.currency === "INR", "Enforces INR currency");
  assert(
    !("keySecret" in createdOrderData) && !("webhookSecret" in createdOrderData),
    "Order creation response contains zero secret fields"
  );

  // -------------------------------------------------------
  // 3. IDOR & Signature Tampering Protection
  // -------------------------------------------------------
  console.log("\n--- 3. IDOR Access Control & HMAC Signature Verification ---");
  const validPayId = `pay_H4rd3n_${Date.now()}`;
  const authenticSig = generateDevSandboxSignature(createdOrderData.razorpayOrderId, validPayId);

  const idorAttempt = await verifyRazorpayPaymentService(actorB, {
    orderId: createdOrderData.orderId,
    razorpayOrderId: createdOrderData.razorpayOrderId,
    razorpayPaymentId: validPayId,
    razorpaySignature: authenticSig,
  });
  assert(
    !idorAttempt.ok && idorAttempt.status === 403,
    "Blocks Actor B from verifying Actor A's order (IDOR prevention)"
  );

  const mismatchedRzpOrderAttempt = await verifyRazorpayPaymentService(actorA, {
    orderId: createdOrderData.orderId,
    razorpayOrderId: "order_attacker_spoofed_123",
    razorpayPaymentId: validPayId,
    razorpaySignature: authenticSig,
  });
  assert(
    !mismatchedRzpOrderAttempt.ok && mismatchedRzpOrderAttempt.status === 400,
    "Rejects mismatched client razorpayOrderId against server-stored razorpay_order_id"
  );

  const forgedSigAttempt = await verifyRazorpayPaymentService(actorA, {
    orderId: createdOrderData.orderId,
    razorpayOrderId: createdOrderData.razorpayOrderId,
    razorpayPaymentId: validPayId,
    razorpaySignature: "a".repeat(64),
  });
  assert(
    !forgedSigAttempt.ok && forgedSigAttempt.status === 400,
    "Rejects forged 64-hex HMAC signature"
  );

  const cartBeforeCapture = await getUserCart(actorA.userId);
  assert(cartBeforeCapture.items.length === 1, "Preserves user cart when verification fails");

  // Valid HMAC verification succeeds
  const validVerify = await verifyRazorpayPaymentService(actorA, {
    orderId: createdOrderData.orderId,
    razorpayOrderId: createdOrderData.razorpayOrderId,
    razorpayPaymentId: validPayId,
    razorpaySignature: authenticSig,
  });
  assert(validVerify.ok === true && validVerify.data?.paymentStatus === "captured", "Marks authentic payment as 'captured'");

  // Replay guard: same paymentId returns idempotent success; different paymentId returns 409
  const replaySame = await verifyRazorpayPaymentService(actorA, {
    orderId: createdOrderData.orderId,
    razorpayOrderId: createdOrderData.razorpayOrderId,
    razorpayPaymentId: validPayId,
    razorpaySignature: authenticSig,
  });
  assert(replaySame.ok === true && replaySame.data?.alreadyVerified === true, "Handles idempotent replay cleanly");

  const replayDifferent = await verifyRazorpayPaymentService(actorA, {
    orderId: createdOrderData.orderId,
    razorpayOrderId: createdOrderData.razorpayOrderId,
    razorpayPaymentId: "pay_other_999999",
    razorpaySignature: generateDevSandboxSignature(createdOrderData.razorpayOrderId, "pay_other_999999"),
  });
  assert(!replayDifferent.ok && replayDifferent.status === 409, "Rejects conflicting second payment ID on settled order");

  // -------------------------------------------------------
  // 4. Raw-Body Idempotent Webhook State Machine & Refunds
  // -------------------------------------------------------
  console.log("\n--- 4. Webhook Raw-Body HMAC, Out-of-Order & Refund Events ---");
  const webhookSecret = getServerRazorpayWebhookSecret();

  // Create fresh order for webhook lifecycle tests
  await addToCartAction({ productId: product.id, quantity: 1 });
  // Ensure cart belongs to actorA in demo store
  getDemoCartStore().set(actorA.userId, [
    {
      id: "ci-2",
      user_id: actorA.userId,
      product_id: product.id,
      variant_id: null,
      quantity: 1,
      added_at: new Date().toISOString(),
    },
  ]);
  const whOrderRes = await createRazorpayOrderService(actorA, {
    shippingAddress: validAddress,
    useSameBilling: true,
  });
  const whOrder = whOrderRes.data!;

  // 4a. Oversized webhook rejected (413)
  const hugeRes = await processRazorpayWebhookService({
    rawBody: "x".repeat(300 * 1024),
    signature: "a".repeat(64),
  });
  assert(hugeRes.status === 413, "Rejects oversized webhook payload with HTTP 413");

  // 4b. Bad signature on malformed JSON rejected BEFORE JSON.parse (400)
  const badSigMalformedRes = await processRazorpayWebhookService({
    rawBody: "{not-valid-json",
    signature: "b".repeat(64),
  });
  assert(
    badSigMalformedRes.status === 400 &&
      String(badSigMalformedRes.body.error).includes("Invalid webhook cryptographic signature"),
    "Verifies webhook HMAC signature strictly before JSON parsing"
  );

  // 4c. Tampered amount webhook rejected
  const tamperedAmtBody = JSON.stringify({
    id: "evt_tamper_amt_1",
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: "pay_wh_tamper",
          order_id: whOrder.razorpayOrderId,
          amount: 100, // mismatched!
          currency: "INR",
          status: "captured",
        },
      },
    },
  });
  const tamperedAmtRes = await processRazorpayWebhookService({
    rawBody: tamperedAmtBody,
    signature: signWebhookBody(tamperedAmtBody, webhookSecret),
  });
  assert(tamperedAmtRes.status === 400, "Rejects webhook event whose captured amount disagrees with server order total");

  // 4d. payment.authorized -> authorized (NOT yet confirmed for fulfillment!)
  const authPayId = `pay_wh_auth_${Date.now()}`;
  const authBody = JSON.stringify({
    id: "evt_auth_1",
    event: "payment.authorized",
    payload: {
      payment: {
        entity: {
          id: authPayId,
          order_id: whOrder.razorpayOrderId,
          amount: whOrder.amount,
          currency: "INR",
          status: "authorized",
        },
      },
    },
  });
  const authRes = await processRazorpayWebhookService({
    rawBody: authBody,
    signature: signWebhookBody(authBody, webhookSecret),
  });
  const afterAuthOrder = await getOrderById(whOrder.orderId, actorA.userId);
  assert(
    authRes.status === 200 &&
      afterAuthOrder?.payment_status === "authorized" &&
      afterAuthOrder?.status === "pending",
    "payment.authorized separates authorization state from order fulfillment ('status' stays 'pending')"
  );

  // 4e. payment.captured -> captured + confirmed fulfillment
  const capBody = JSON.stringify({
    id: "evt_cap_1",
    event: "payment.captured",
    payload: {
      payment: {
        entity: {
          id: authPayId,
          order_id: whOrder.razorpayOrderId,
          amount: whOrder.amount,
          currency: "INR",
          status: "captured",
        },
      },
    },
  });
  const capRes = await processRazorpayWebhookService({
    rawBody: capBody,
    signature: signWebhookBody(capBody, webhookSecret),
  });
  const afterCapOrder = await getOrderById(whOrder.orderId, actorA.userId);
  assert(
    capRes.status === 200 &&
      isPaymentSettled(afterCapOrder?.payment_status) &&
      afterCapOrder?.status === "confirmed",
    "payment.captured transitions order to 'captured' + fulfillment 'confirmed'"
  );

  // 4f. Duplicate event_id ignored idempotently
  const dupRes = await processRazorpayWebhookService({
    rawBody: capBody,
    signature: signWebhookBody(capBody, webhookSecret),
  });
  assert(
    dupRes.status === 200 && dupRes.body.status === "idempotent_duplicate_ignored",
    "Deduplicates repeat webhook event_id cleanly"
  );

  // 4g. Out-of-order payment.failed after capture is ignored safely
  const lateFailBody = JSON.stringify({
    id: "evt_late_fail_1",
    event: "payment.failed",
    payload: {
      payment: {
        entity: {
          id: authPayId,
          order_id: whOrder.razorpayOrderId,
          amount: whOrder.amount,
          currency: "INR",
          status: "failed",
        },
      },
    },
  });
  await processRazorpayWebhookService({
    rawBody: lateFailBody,
    signature: signWebhookBody(lateFailBody, webhookSecret),
  });
  const afterLateFail = await getOrderById(whOrder.orderId, actorA.userId);
  assert(
    afterLateFail?.payment_status === "captured",
    "Out-of-order payment.failed never downgrades a captured order"
  );

  // 4h. Refund lifecycle (refund.created -> refund.processed)
  const refundId = `rfnd_${Date.now()}`;
  const refCreatedBody = JSON.stringify({
    id: "evt_ref_created_1",
    event: "refund.created",
    payload: {
      refund: {
        entity: {
          id: refundId,
          payment_id: authPayId,
          order_id: whOrder.razorpayOrderId,
          amount: whOrder.amount,
        },
      },
    },
  });
  await processRazorpayWebhookService({
    rawBody: refCreatedBody,
    signature: signWebhookBody(refCreatedBody, webhookSecret),
  });
  const afterRefCreated = await getOrderById(whOrder.orderId, actorA.userId);
  assert(
    afterRefCreated?.payment_status === "captured" &&
      Boolean(afterRefCreated?.razorpay_refund_ids?.includes(refundId)),
    "refund.created tracks refund ID while waiting for refund.processed"
  );

  const refProcBody = JSON.stringify({
    id: "evt_ref_proc_1",
    event: "refund.processed",
    payload: {
      refund: {
        entity: {
          id: refundId,
          payment_id: authPayId,
          order_id: whOrder.razorpayOrderId,
          amount: whOrder.amount,
        },
      },
    },
  });
  await processRazorpayWebhookService({
    rawBody: refProcBody,
    signature: signWebhookBody(refProcBody, webhookSecret),
  });
  const afterRefProc = await getOrderById(whOrder.orderId, actorA.userId);
  assert(
    afterRefProc?.payment_status === "refunded" &&
      afterRefProc?.status === "refunded" &&
      afterRefProc?.shipping_status === "returned",
    "refund.processed transitions payment, fulfillment & shipping to refunded/returned"
  );

  // -------------------------------------------------------
  // 5. Reconciliation & Rate Limiting
  // -------------------------------------------------------
  console.log("\n--- 5. Reconciliation Expiry, State Machine & Rate Limiting ---");
  assert(canTransitionPaymentStatus("pending", "authorized") === true, "Allows pending -> authorized");
  assert(canTransitionPaymentStatus("captured", "failed") === false, "Blocks captured -> failed");
  assert(canTransitionPaymentStatus("paid", "captured") === false, "Blocks alias bouncing paid <-> captured");

  // Expired order reconciliation
  getDemoCartStore().set(actorA.userId, [
    {
      id: "ci-3",
      user_id: actorA.userId,
      product_id: product.id,
      variant_id: null,
      quantity: 1,
      added_at: new Date().toISOString(),
    },
  ]);
  const expOrderRes = await createRazorpayOrderService(actorA, {
    shippingAddress: validAddress,
    useSameBilling: true,
  });
  const expStoreOrders = getDemoOrdersStore().get(actorA.userId) || [];
  const expOrderObj = expStoreOrders.find((o) => o.id === expOrderRes.data!.orderId);
  if (expOrderObj) {
    expOrderObj.expires_at = new Date(Date.now() - 60_000).toISOString();
  }
  const reconIdor = await reconcileOrderPaymentService(actorB, expOrderRes.data!.orderId);
  assert(!reconIdor.ok && reconIdor.status === 403, "Reconciliation enforces strict ownership");

  const reconExpired = await reconcileOrderPaymentService(actorA, expOrderRes.data!.orderId);
  assert(
    reconExpired.ok === true &&
      reconExpired.data?.reconciled === true &&
      reconExpired.data?.paymentStatus === "cancelled",
    "Reconciliation cancels unpaid expired order after TTL"
  );

  // Rate limit enforcement
  const testRlKey = `rl-test-${Date.now()}`;
  const rl1 = applyPaymentRateLimit("verify-payment", testRlKey, 2, 60_000);
  const rl2 = applyPaymentRateLimit("verify-payment", testRlKey, 2, 60_000);
  const rl3 = applyPaymentRateLimit("verify-payment", testRlKey, 2, 60_000);
  assert(
    rl1.allowed && rl2.allowed && !rl3.allowed && rl3.retryAfterSeconds >= 1,
    "Payment rate limiter blocks excessive requests with Retry-After"
  );

  // -------------------------------------------------------
  // 6. Admin Refund, Cancellation & Inventory Restoration
  // -------------------------------------------------------
  console.log("\n--- 6. Admin Refunds, Cancellation & Inventory Restoration ---");
  const adminActor: AuthenticatedPaymentActor = {
    userId: "admin-root-001",
    email: "admin@kanhaiyacollection.com",
    isAdmin: true,
    isDemoActor: true,
  };

  // Stock started at 20; 2 captured orders above (createdOrderData + whOrder) decremented 2 total -> expect 18 left, or re-create clean fixture check:
  // Specifically inspect stock right before refunding createdOrderData:
  const stockBeforeRefund = getLocalStoreData().products.find((p) => p.id === product.id)?.stock_quantity ?? 0;

  // 6a. Non-admin cannot initiate refund
  const nonAdminRefund = await initiateAdminRefundService(actorA, {
    orderId: createdOrderData.orderId,
    amountInr: 100,
    reason: "Unauthorized attempt",
  });
  assert(!nonAdminRefund.ok && nonAdminRefund.status === 403, "Blocks non-admin user from initiating refunds");

  // 6b. Reject refund amount exceeding captured payment
  const excessiveRefund = await initiateAdminRefundService(adminActor, {
    orderId: createdOrderData.orderId,
    amountInr: 999999,
    reason: "Over-refund anomaly check",
  });
  assert(!excessiveRefund.ok && excessiveRefund.status === 400, "Rejects refund amount exceeding captured payment balance");

  // 6c. Admin initiates full refund -> tracked initially as 'pending' (NOT prematurely refunded!)
  const adminRefundRes = await initiateAdminRefundService(adminActor, {
    orderId: createdOrderData.orderId,
    reason: "Customer requested return",
  });
  assert(
    adminRefundRes.ok === true &&
      adminRefundRes.data?.refund.status === "pending" &&
      adminRefundRes.data?.paymentStatus === "captured",
    "Admin refund starts in 'pending' status while awaiting Razorpay webhook confirmation"
  );

  // 6d. Duplicate refund blocked while pending
  const dupRefundAttempt = await initiateAdminRefundService(adminActor, {
    orderId: createdOrderData.orderId,
    amountInr: 500,
    reason: "Duplicate submission",
  });
  assert(!dupRefundAttempt.ok && dupRefundAttempt.status === 409, "Blocks duplicate refund submission while a refund is pending");

  // 6e. Webhook confirms refund.processed -> flips to refunded + restores inventory
  const adminRefundId = adminRefundRes.data!.refund.refundId;
  const adminRefProcBody = JSON.stringify({
    id: `evt_admin_ref_proc_${Date.now()}`,
    event: "refund.processed",
    payload: {
      refund: {
        entity: {
          id: adminRefundId,
          payment_id: validPayId,
          order_id: createdOrderData.razorpayOrderId,
          amount: createdOrderData.amount,
        },
      },
    },
  });
  await processRazorpayWebhookService({
    rawBody: adminRefProcBody,
    signature: signWebhookBody(adminRefProcBody, webhookSecret),
  });
  const afterAdminRefOrder = await getOrderById(createdOrderData.orderId, actorA.userId);
  const stockAfterRefund = getLocalStoreData().products.find((p) => p.id === product.id)?.stock_quantity ?? 0;
  assert(
    Boolean(
      afterAdminRefOrder?.payment_status === "refunded" &&
        afterAdminRefOrder?.status === "refunded" &&
        afterAdminRefOrder?.refund_records?.some(
          (r) => r.refundId === adminRefundId && r.status === "processed"
        )
    ),
    "Webhook refund.processed transitions admin refund record & order to refunded"
  );
  assert(
    stockAfterRefund === stockBeforeRefund + 1,
    `Restores product stock automatically on processed refund (${stockBeforeRefund} -> ${stockAfterRefund})`
  );

  // 6f. Admin cancellation of captured order blocks without refundCapturedPayment flag, succeeds with it
  getDemoCartStore().set(actorA.userId, [
    {
      id: "ci-cancel-test",
      user_id: actorA.userId,
      product_id: product.id,
      variant_id: null,
      quantity: 1,
      added_at: new Date().toISOString(),
    },
  ]);
  const cancelOrderInit = await createRazorpayOrderService(actorA, {
    shippingAddress: validAddress,
    useSameBilling: true,
  });
  const cancelPayId = `pay_cancel_${Date.now()}`;
  await verifyRazorpayPaymentService(actorA, {
    orderId: cancelOrderInit.data!.orderId,
    razorpayOrderId: cancelOrderInit.data!.razorpayOrderId,
    razorpayPaymentId: cancelPayId,
    razorpaySignature: generateDevSandboxSignature(cancelOrderInit.data!.razorpayOrderId, cancelPayId),
  });
  const stockBeforeAdminCancel = getLocalStoreData().products.find((p) => p.id === product.id)?.stock_quantity ?? 0;

  const cancelBlocked = await cancelOrderByAdminService(adminActor, {
    orderId: cancelOrderInit.data!.orderId,
    refundCapturedPayment: false,
  });
  assert(!cancelBlocked.ok && cancelBlocked.status === 400, "Blocks cancelling captured order unless refund flag is enabled");

  const cancelSuccess = await cancelOrderByAdminService(adminActor, {
    orderId: cancelOrderInit.data!.orderId,
    reason: "Out of dispatch zone",
    refundCapturedPayment: true,
  });
  const stockAfterAdminCancel = getLocalStoreData().products.find((p) => p.id === product.id)?.stock_quantity ?? 0;
  assert(
    cancelSuccess.ok === true &&
      cancelSuccess.data?.status === "cancelled" &&
      cancelSuccess.data?.inventoryRestored === true &&
      stockAfterAdminCancel === stockBeforeAdminCancel + 1,
    "Admin cancellation restores product stock atomically and initiates refund"
  );

  // -------------------------------------------------------
  // 7. PII Hygiene, Prohibited Card Fields & CSV Injection
  // -------------------------------------------------------
  console.log("\n--- 7. Privacy Hygiene, Prohibited Fields & CSV Export Safety ---");
  assert(maskEmail("avaatdesigns@gmail.com") === "a***s@gmail.com", "Masks customer email cleanly");
  assert(maskPhone("+919876543210") === "********3210", "Masks customer phone preserving last 4 digits");

  const scrubbedLog = redactLogMetadata({
    email: "alice@example.com",
    phone: "9876543210",
    key_secret: "rzp_live_top_secret",
    card_number: "4111111111111111",
    cvv: "123",
  });
  assert(
    scrubbedLog.key_secret === "[REDACTED]" &&
      scrubbedLog.card_number === "[REDACTED]" &&
      scrubbedLog.cvv === "[REDACTED]" &&
      scrubbedLog.email === "a***e@example.com",
    "Structured log scrubber redacts secrets/card fields and masks PII"
  );

  assert(
    detectProhibitedPaymentInstrumentFields({ nested: { cvv: "123" } }) === "cvv",
    "Detects prohibited raw CVV/card fields in payloads"
  );
  assert(
    escapeCsvCell("=cmd|' /C calc'!A0") === "'=cmd|' /C calc'!A0",
    "Neutralizes Excel/CSV formula injection prefixes"
  );

  // -------------------------------------------------------
  // 8. Security Headers & Policy/Footer Compliance Checks
  // -------------------------------------------------------
  console.log("\n--- 8. CSP Headers, Config & Storefront Policy Completeness ---");
  const csp = buildContentSecurityPolicy();
  assert(
    csp.includes("https://checkout.razorpay.com") &&
      csp.includes("https://api.razorpay.com") &&
      csp.includes("object-src 'none'"),
    "CSP allows Razorpay Checkout domains while locking object-src"
  );

  const footerSource = fs.readFileSync(
    path.join(process.cwd(), "components", "layout", "footer.tsx"),
    "utf8"
  );
  assert(
    footerSource.includes('href="/terms"') &&
      footerSource.includes('href="/privacy"') &&
      footerSource.includes('href="/shipping"') &&
      footerSource.includes('href="/cancellation"') &&
      footerSource.includes('href="/return"') &&
      footerSource.includes('href="/contact"'),
    "Footer links Terms, Privacy, Shipping, Cancellation, Return/Refund, and Support pages"
  );

  const nextConfigSource = fs.readFileSync(path.join(process.cwd(), "next.config.ts"), "utf8");
  assert(
    nextConfigSource.includes("dangerouslyAllowSVG: false") &&
      nextConfigSource.includes("Strict-Transport-Security") &&
      nextConfigSource.includes("X-Content-Type-Options"),
    "next.config.ts enforces security headers and disables SVG optimization SSRF/XSS vector"
  );

  process.env.NEXT_PUBLIC_SUPABASE_URL = origSupabaseUrl;
  } finally {
    saveLocalStoreData(origStoreData);
    process.env.NEXT_PUBLIC_SUPABASE_URL = origSupabaseUrl;
  }

  console.log("\n==========================================");
  console.log(`Results: ${passed} / ${total} tests passed.`);
  console.log("==========================================");

  if (passed !== total) {
    process.exit(1);
  }
}

runPaymentHardeningSuite().catch((err) => {
  console.error("Payment Hardening Suite crashed:", err);
  process.exit(1);
});
