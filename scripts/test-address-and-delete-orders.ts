import { normalizeAddressSnapshot } from "../lib/data/orders";
import { deleteOrderAction } from "../app/(admin)/admin/orders/actions";
import { getDemoOrdersStore } from "../lib/data/orders";

async function runTests() {
  console.log("==============================================================================");
  console.log("       ORDER ADDRESS NORMALIZATION & DELETE ACTION VERIFICATION");
  console.log("==============================================================================\n");

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    total++;
    if (condition) {
      console.log(`✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${testName} - ${detail || "Condition not met"}`);
    }
  }

  // ---------------------------------------------------------------------------
  // 1. ADDRESS NORMALIZATION TESTS
  // ---------------------------------------------------------------------------
  console.log("[SECTION 1] Address Normalization Tests");

  // A. Database place_order format (line1, line2)
  const dbAddress = {
    full_name: "Radha Raman Das",
    phone: "+91 9876543210",
    line1: "Flat 402, Vrindavan Dham Apartments",
    line2: "Near ISKCON Temple, Raman Reti",
    city: "Mathura",
    state: "Uttar Pradesh",
    postal_code: "281121",
    country: "India",
  };
  const normalized1 = normalizeAddressSnapshot(dbAddress);
  assert(
    normalized1.address_line1 === "Flat 402, Vrindavan Dham Apartments",
    "Maps 'line1' to 'address_line1'"
  );
  assert(
    normalized1.address_line2 === "Near ISKCON Temple, Raman Reti",
    "Maps 'line2' to 'address_line2'"
  );
  assert(
    normalized1.full_name === "Radha Raman Das" && normalized1.phone === "+91 9876543210",
    "Preserves full_name and phone"
  );
  assert(
    normalized1.city === "Mathura" && normalized1.state === "Uttar Pradesh" && normalized1.postal_code === "281121",
    "Preserves city, state, postal code"
  );

  // B. Extended format with landmark, house_no, street, locality
  const extendedAddress = {
    name: "Gopal Sharma",
    mobile: "9123456780",
    house_no: "House #12",
    locality: "Banke Bihari Colony",
    landmark: "Opposite Prem Mandir",
    district: "Vrindavan",
    province: "UP",
    pin: "281121",
  };
  const normalized2 = normalizeAddressSnapshot(extendedAddress);
  assert(
    normalized2.full_name === "Gopal Sharma",
    "Maps 'name' to 'full_name'"
  );
  assert(
    normalized2.phone === "9123456780",
    "Maps 'mobile' to 'phone'"
  );
  assert(
    normalized2.address_line1 === "House #12",
    "Maps 'house_no' to 'address_line1'"
  );
  assert(
    normalized2.address_line2 === "Banke Bihari Colony",
    "Maps 'locality' to 'address_line2'"
  );
  assert(
    normalized2.landmark === "Opposite Prem Mandir",
    "Captures landmark correctly"
  );
  assert(
    normalized2.city === "Vrindavan" && normalized2.state === "UP" && normalized2.postal_code === "281121",
    "Maps district, province, pin to city, state, postal_code"
  );

  // C. Stringified JSON snapshot
  const stringified = JSON.stringify({
    full_name: "Devotee",
    phone: "9876500000",
    line1: "Main Bazaar",
    line2: "Shop 4",
    city: "Ayodhya",
    state: "Uttar Pradesh",
    postal_code: "224123",
  });
  const normalized3 = normalizeAddressSnapshot(stringified);
  assert(
    normalized3.address_line1 === "Main Bazaar" && normalized3.address_line2 === "Shop 4",
    "Parses stringified JSON addresses cleanly"
  );

  // D. Null/undefined safety
  const emptyNormalized = normalizeAddressSnapshot(null);
  assert(
    emptyNormalized.address_line1 === "" && emptyNormalized.country === "India",
    "Handles null address safely without throws"
  );

  // ---------------------------------------------------------------------------
  // 2. DELETE ORDER ACTION TESTS
  // ---------------------------------------------------------------------------
  console.log("\n[SECTION 2] Delete Order Action Tests");

  // A. Empty order ID rejection
  const emptyRes = await deleteOrderAction("");
  assert(
    emptyRes.error !== undefined && emptyRes.error.includes("Missing required order ID"),
    "Rejects empty order ID"
  );

  // B. Demo store order deletion
  const store = getDemoOrdersStore();
  const testOrderId = "test-ord-del-" + Date.now();
  const testOrderNum = "KC-DEL-999";
  store.set("test_user", [
    {
      id: testOrderId,
      user_id: "test_user",
      order_number: testOrderNum,
      status: "pending",
      payment_status: "pending",
      payment_method: "cod",
      razorpay_order_id: null,
      razorpay_payment_id: null,
      razorpay_signature: null,
      subtotal: 500,
      discount: 0,
      shipping_fee: 50,
      tax: 0,
      total: 550,
      shipping_address: normalized1,
      billing_address: normalized1,
      placed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      items: [],
      can_cancel: true,
    },
  ]);

  const delRes = await deleteOrderAction(testOrderId);
  assert(
    delRes.success === true && Boolean(delRes.message?.includes(testOrderNum)),
    "Successfully executes deleteOrderAction"
  );

  const afterList = store.get("test_user") || [];
  const foundAfter = afterList.find((o) => o.id === testOrderId);
  assert(!foundAfter, "Order is completely removed from store after delete");

  console.log(`\n==============================================================================`);
  console.log(`Test Execution Completed: ${passed} / ${total} assertions PASSED`);
  console.log(`==============================================================================`);

  if (passed !== total) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
