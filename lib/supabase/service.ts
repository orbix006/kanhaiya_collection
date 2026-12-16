import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

const SUPABASE_FETCH_TIMEOUT_MS = 15_000;

/**
 * Bounded fetch wrapper for server-side Supabase requests with explicit timeout
 * and keep-alive pooling hints so hung connections fail cleanly instead of stalling requests.
 */
async function boundedSupabaseFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SUPABASE_FETCH_TIMEOUT_MS);

  const callerSignal = init?.signal;
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", () => controller.abort(), { once: true });
    }
  }

  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
      keepalive: true,
    });
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Validates whether the elevated Supabase service-role credentials are actively provisioned
 * with legitimate endpoints rather than unconfigured placeholders or missing variables.
 */
export function isSupabaseServiceConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

  return Boolean(
    url &&
    key &&
    url.trim() !== "" &&
    key.trim() !== "" &&
    url !== "https://placeholder-project.supabase.co" &&
    key !== "placeholder-service-key" &&
    key !== "placeholder-anon-key" &&
    url.startsWith("http")
  );
}

/**
 * Creates an administrative Supabase client using the SUPABASE_SERVICE_ROLE_KEY.
 * Optionally uses pooled connection URL (SUPABASE_POOLED_URL) if provisioned.
 */
export function createServiceClient() {
  const supabaseUrl =
    process.env.SUPABASE_POOLED_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

  if (
    !supabaseUrl ||
    !serviceRoleKey ||
    supabaseUrl.trim() === "" ||
    serviceRoleKey.trim() === "" ||
    supabaseUrl === "https://placeholder-project.supabase.co" ||
    serviceRoleKey === "placeholder-service-key" ||
    serviceRoleKey === "placeholder-anon-key" ||
    !supabaseUrl.startsWith("http")
  ) {
    throw new Error(
      "Missing Supabase service-role credentials. Configure SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_URL in server environment variables."
    );
  }

  return createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: boundedSupabaseFetch,
      headers: {
        Connection: "keep-alive",
      },
    },
  });
}
