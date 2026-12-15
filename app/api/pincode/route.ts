import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import rawPincodeStub from "@/data/serviceable-pincodes.json";

interface PincodeConfig {
  unserviceableExactPincodes?: string[];
  exactPincodes?: Record<
    string,
    {
      city?: string;
      state?: string;
      estimatedDaysMin: number;
      estimatedDaysMax: number;
      codAvailable: boolean;
    }
  >;
  prefixZones?: Array<{
    prefixes: string[];
    region: string;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
    codAvailable: boolean;
  }>;
  defaultEstimate?: {
    serviceable: boolean;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
    codAvailable: boolean;
  };
}

function loadPincodeStub(): PincodeConfig {
  try {
    const filePath = path.join(process.cwd(), "data", "serviceable-pincodes.json");
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf8")) as PincodeConfig;
    }
  } catch {
    // fallback to bundled JSON
  }
  return rawPincodeStub as PincodeConfig;
}

/**
 * GET /api/pincode?pincode=281001
 * Clean courier-abstraction endpoint backed by data/serviceable-pincodes.json stub.
 * Swap this body with Shiprocket / Delhivery serviceability API when live keys are connected.
 */
export async function GET(request: NextRequest) {
  const pincode = (request.nextUrl.searchParams.get("pincode") || "").trim();

  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return NextResponse.json(
      {
        serviceable: false,
        error: "Please enter a valid 6-digit Indian pincode.",
      },
      { status: 400 }
    );
  }

  const stub = loadPincodeStub();

  if (stub.unserviceableExactPincodes?.includes(pincode)) {
    return NextResponse.json({
      pincode,
      serviceable: false,
      message: "Currently unserviceable at this pincode.",
    });
  }

  const exact = stub.exactPincodes?.[pincode];
  if (exact) {
    return NextResponse.json({
      pincode,
      serviceable: true,
      location: exact.city ? `${exact.city}${exact.state ? `, ${exact.state}` : ""}` : null,
      estimatedDaysMin: exact.estimatedDaysMin,
      estimatedDaysMax: exact.estimatedDaysMax,
      codAvailable: exact.codAvailable,
      message: `Estimated delivery in ${exact.estimatedDaysMin}–${exact.estimatedDaysMax} business days${exact.city ? ` (${exact.city})` : ""}.`,
    });
  }

  const prefix2 = pincode.slice(0, 2);
  const zone = stub.prefixZones?.find((z) => z.prefixes.includes(prefix2));
  if (zone) {
    return NextResponse.json({
      pincode,
      serviceable: true,
      location: zone.region,
      estimatedDaysMin: zone.estimatedDaysMin,
      estimatedDaysMax: zone.estimatedDaysMax,
      codAvailable: zone.codAvailable,
      message: `Estimated delivery in ${zone.estimatedDaysMin}–${zone.estimatedDaysMax} business days (${zone.region}).`,
    });
  }

  const fallback = stub.defaultEstimate || {
    serviceable: true,
    estimatedDaysMin: 4,
    estimatedDaysMax: 7,
    codAvailable: true,
  };

  return NextResponse.json({
    pincode,
    serviceable: fallback.serviceable,
    location: null,
    estimatedDaysMin: fallback.estimatedDaysMin,
    estimatedDaysMax: fallback.estimatedDaysMax,
    codAvailable: fallback.codAvailable,
    message: `Estimated delivery in ${fallback.estimatedDaysMin}–${fallback.estimatedDaysMax} business days.`,
  });
}
