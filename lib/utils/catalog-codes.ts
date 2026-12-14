/**
 * Lightweight, client-safe SKU and Batch Number generators.
 * Extracted from admin-store.ts so client modals avoid bundling mock datasets
 * or parsing localStorage JSON on every modal render.
 */

export function generateProductSku(categorySlugOrName?: string | null): string {
  let catPrefix = "PRD";
  if (categorySlugOrName) {
    const clean = categorySlugOrName.toUpperCase().replace(/[^A-Z]/g, "");
    if (
      clean.includes("IDOL") ||
      clean.includes("MURTI") ||
      clean.includes("KRISHNA") ||
      clean.includes("GOPAL")
    ) {
      catPrefix = "IDL";
    } else if (
      clean.includes("POOJA") ||
      clean.includes("THALI") ||
      clean.includes("DIYA") ||
      clean.includes("BELL")
    ) {
      catPrefix = "PJA";
    } else if (
      clean.includes("AROMA") ||
      clean.includes("DHOOP") ||
      clean.includes("CHANDAN") ||
      clean.includes("SAMBRANI")
    ) {
      catPrefix = "ARM";
    } else if (
      clean.includes("BRASS") ||
      clean.includes("TEMPLE") ||
      clean.includes("KALASH")
    ) {
      catPrefix = "BRS";
    } else if (
      clean.includes("DECOR") ||
      clean.includes("AASAN") ||
      clean.includes("TEXTILE") ||
      clean.includes("POSHAK")
    ) {
      catPrefix = "DCR";
    } else if (clean.length >= 3) {
      catPrefix = clean.substring(0, 3);
    }
  }

  const timeTail = String(Date.now()).slice(-4);
  const randTail = Math.floor(10 + Math.random() * 90);
  return `KC-${catPrefix}-${timeTail}${randTail}`;
}

export function generateProductBatchNumber(): string {
  const date = new Date();
  const yyyymm = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}`;
  const timeTail = String(Date.now()).slice(-4);
  return `BATCH-${yyyymm}-${timeTail}`;
}
