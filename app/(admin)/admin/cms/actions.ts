"use server";

import { revalidatePath as nextRevalidatePath } from "next/cache";
import { verifyAdminCaller } from "@/lib/auth/admin";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import {
  type PolicyType,
  mapPolicyTypeToDatabase,
  SUPPORTED_DB_POLICY_TYPES,
} from "@/lib/data/cms";

function revalidatePath(path: string, type?: "layout" | "page") {
  try {
    nextRevalidatePath(path, type);
  } catch {
    // Safely ignore static generation store missing errors when run outside HTTP context
  }
}

// -----------------------------------------------------------------------------
// 1. Homepage Sections Actions
// -----------------------------------------------------------------------------

export async function updateHomepageSectionsAction(
  sections: { key: string; is_enabled: boolean; display_order: number }[]
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { updateMockHomepageSections } = await import("@/lib/mock-data/admin-store");
    const res = updateMockHomepageSections(sections);
    if (!res.success) {
      return { error: res.error || "Failed to update homepage sections." };
    }
    revalidatePath("/");
    revalidatePath("/admin/cms/homepage");
    return { success: true, message: "Homepage section order & enablement saved successfully." };
  }

  const { supabase } = auth;
  for (const s of sections) {
    const { error } = await supabase
      .from("homepage_sections")
      .upsert(
        {
          key: s.key,
          is_enabled: Boolean(s.is_enabled),
          display_order: Number(s.display_order),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" }
      );

    if (error) {
      return { error: `Failed to update section '${s.key}': ${error.message}` };
    }
  }

  revalidatePath("/");
  revalidatePath("/admin/cms/homepage");
  return { success: true, message: "Homepage section order & enablement saved successfully." };
}

// -----------------------------------------------------------------------------
// 2. Banner Actions
// -----------------------------------------------------------------------------

export interface BannerPayload {
  id?: string;
  image_url: string;
  image_path?: string | null;
  mobile_image_url?: string | null;
  mobile_image_path?: string | null;
  focal_x?: number | null;
  focal_y?: number | null;
  desktop_width?: number | null;
  desktop_height?: number | null;
  mobile_width?: number | null;
  mobile_height?: number | null;
  title?: string | null;
  link_url?: string | null;
  display_order: number;
  is_active: boolean;
}

export async function saveBannerAction(payload: BannerPayload) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  const imageUrl = payload.image_url?.trim();
  if (!imageUrl) {
    return { error: "Banner image URL is required." };
  }

  if (auth.isDemo) {
    const { saveMockBanner } = await import("@/lib/mock-data/admin-store");
    const res = saveMockBanner(payload);
    if (!res.success) {
      return { error: res.error || "Failed to save banner." };
    }
    revalidatePath("/");
    revalidatePath("/admin/cms/banners");
    return {
      success: true,
      message: `Banner '${payload.title || "Hero Banner"}' saved successfully.`,
      banner: res.banner,
    };
  }

  const clampFocal = (val: number | null | undefined): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 50;
    return Math.max(0, Math.min(100, Math.round(n)));
  };
  const positiveInt = (val: number | null | undefined): number | null => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  };

  const { supabase } = auth;
  const baseRecord: Record<string, any> = {
    image_url: imageUrl,
    title: payload.title?.trim() || null,
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active),
    updated_at: new Date().toISOString(),
  };

  if (payload.image_path) {
    baseRecord.image_path = payload.image_path;
  }

  const optionalHeroFields: Record<string, any> = {
    mobile_image_url: payload.mobile_image_url?.trim() || null,
    mobile_image_path: payload.mobile_image_path?.trim() || null,
    focal_x: clampFocal(payload.focal_x),
    focal_y: clampFocal(payload.focal_y),
    desktop_width: positiveInt(payload.desktop_width),
    desktop_height: positiveInt(payload.desktop_height),
    mobile_width: positiveInt(payload.mobile_width),
    mobile_height: positiveInt(payload.mobile_height),
  };

  // Execute write helper
  const executeWrite = async (dataPayload: Record<string, any>) => {
    if (payload.id) {
      return await supabase
        .from("hero_banners")
        .update(dataPayload)
        .eq("id", payload.id)
        .select()
        .single();
    } else {
      return await supabase
        .from("hero_banners")
        .insert(dataPayload)
        .select()
        .single();
    }
  };

  // Only include link_url if destination URL was actually provided
  const cleanLink = payload.link_url?.trim();
  const dataPayload: Record<string, any> = {
    ...baseRecord,
    ...optionalHeroFields,
  };
  if (cleanLink) {
    dataPayload.link_url = cleanLink;
  }

  let { data, error } = await executeWrite(dataPayload);

  // Gracefully retry if optional responsive/link columns haven't been migrated yet
  if (
    error &&
    (error.message?.includes("link_url") ||
      error.message?.includes("mobile_image_url") ||
      error.message?.includes("focal_x") ||
      error.message?.includes("desktop_width") ||
      error.code === "PGRST204" ||
      error.code === "42703")
  ) {
    const retryPayload: Record<string, any> = { ...dataPayload };
    if (error.message?.includes("link_url")) {
      delete retryPayload.link_url;
    }
    const missingOptionalCols = [
      "mobile_image_url",
      "mobile_image_path",
      "focal_x",
      "focal_y",
      "desktop_width",
      "desktop_height",
      "mobile_width",
      "mobile_height",
    ];
    if (
      missingOptionalCols.some((col) => (error?.message || "").includes(col)) ||
      error.code === "PGRST204" ||
      error.code === "42703"
    ) {
      console.warn(
        "[saveBannerAction] Responsive hero columns missing in hero_banners; retrying base payload:",
        error.message
      );
      for (const col of missingOptionalCols) delete retryPayload[col];
    }
    const retryRes = await executeWrite(retryPayload);
    data = retryRes.data;
    error = retryRes.error;
  }

  if (error) {
    return { error: `Failed to save banner: ${error.message}` };
  }

  revalidatePath("/", "page");
  revalidatePath("/admin/cms/banners");
  revalidatePath("/admin/cms/homepage");
  return {
    success: true,
    message: payload.id ? "Banner updated successfully." : "Banner created successfully.",
    banner: data,
  };
}

export async function toggleBannerStatusAction(id: string, is_active: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { toggleMockBannerStatus } = await import("@/lib/mock-data/admin-store");
    toggleMockBannerStatus(id);
  } else {
    const { error } = await auth.supabase
      .from("hero_banners")
      .update({ is_active, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) return { error: `Failed to toggle banner: ${error.message}` };

    try {
      const { toggleMockBannerStatus } = await import("@/lib/mock-data/admin-store");
      toggleMockBannerStatus(id);
    } catch {}
  }

  revalidatePath("/", "layout");
  revalidatePath("/", "page");
  revalidatePath("/admin/cms/banners");
  revalidatePath("/admin/cms/homepage");
  return { success: true, message: `Banner ${is_active ? "activated" : "hidden"} successfully.` };
}

export async function deleteBannerAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { deleteMockBanner } = await import("@/lib/mock-data/admin-store");
    deleteMockBanner(id);
  } else {
    const { error } = await auth.supabase.from("hero_banners").delete().eq("id", id);
    if (error) return { error: `Failed to delete banner: ${error.message}` };

    try {
      const { deleteMockBanner } = await import("@/lib/mock-data/admin-store");
      deleteMockBanner(id);
    } catch {}
  }

  revalidatePath("/", "layout");
  revalidatePath("/", "page");
  revalidatePath("/admin/cms/banners");
  revalidatePath("/admin/cms/homepage");
  return { success: true, message: "Banner deleted successfully." };
}

// -----------------------------------------------------------------------------
// 3. Testimonial Actions
// -----------------------------------------------------------------------------

export interface TestimonialPayload {
  id?: string;
  customer_name: string;
  designation?: string | null;
  avatar_url?: string | null;
  content: string;
  rating?: number | null;
  display_order: number;
  is_active: boolean;
}

export async function saveTestimonialAction(payload: TestimonialPayload) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  const name = payload.customer_name?.trim();
  const content = payload.content?.trim();

  if (!name) return { error: "Customer name is required." };
  if (!content) return { error: "Testimonial content is required." };

  if (auth.isDemo) {
    const { saveMockTestimonial } = await import("@/lib/mock-data/admin-store");
    const res = saveMockTestimonial(payload as Parameters<typeof saveMockTestimonial>[0]);
    if (!res.success) {
      return { error: res.error || "Failed to save testimonial." };
    }
    revalidatePath("/");
    revalidatePath("/admin/cms/testimonials");
    return {
      success: true,
      message: `Testimonial from '${name}' saved successfully.`,
      testimonial: res.testimonial,
    };
  }

  const { supabase } = auth;
  const record = {
    customer_name: name,
    designation: payload.designation?.trim() || null,
    avatar_url: payload.avatar_url?.trim() || null,
    content,
    rating: payload.rating ? Number(payload.rating) : null,
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active),
    updated_at: new Date().toISOString(),
  };

  if (payload.id) {
    const { data, error } = await supabase
      .from("testimonials")
      .update(record)
      .eq("id", payload.id)
      .select()
      .single();

    if (error) return { error: `Failed to update testimonial: ${error.message}` };
    revalidatePath("/");
    revalidatePath("/admin/cms/testimonials");
    return { success: true, message: "Testimonial updated successfully.", testimonial: data };
  } else {
    const { data, error } = await supabase
      .from("testimonials")
      .insert(record)
      .select()
      .single();

    if (error) return { error: `Failed to create testimonial: ${error.message}` };
    revalidatePath("/");
    revalidatePath("/admin/cms/testimonials");
    return { success: true, message: "Testimonial created successfully.", testimonial: data };
  }
}

export async function toggleTestimonialStatusAction(id: string, is_active: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { toggleMockTestimonialStatus } = await import("@/lib/mock-data/admin-store");
    toggleMockTestimonialStatus(id);
  } else {
    const { error } = await auth.supabase
      .from("testimonials")
      .update({ is_active, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) return { error: `Failed to toggle testimonial: ${error.message}` };
  }

  revalidatePath("/");
  revalidatePath("/admin/cms/testimonials");
  return { success: true, message: `Testimonial ${is_active ? "published" : "hidden"} successfully.` };
}

export async function deleteTestimonialAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { deleteMockTestimonial } = await import("@/lib/mock-data/admin-store");
    deleteMockTestimonial(id);
  } else {
    const { error } = await auth.supabase.from("testimonials").delete().eq("id", id);
    if (error) return { error: `Failed to delete testimonial: ${error.message}` };
  }

  revalidatePath("/");
  revalidatePath("/admin/cms/testimonials");
  return { success: true, message: "Testimonial removed successfully." };
}

// -----------------------------------------------------------------------------
// 4. About Us Section Actions
// -----------------------------------------------------------------------------

export interface AboutSectionPayload {
  id?: string;
  heading?: string | null;
  subheading?: string | null;
  body?: string | null;
  image_url?: string | null;
  display_order: number;
  is_active: boolean;
}

export async function saveAboutSectionAction(payload: AboutSectionPayload) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (!payload.heading?.trim() && !payload.body?.trim()) {
    return { error: "A heading or body text is required for an About section." };
  }

  if (auth.isDemo) {
    const { saveMockAboutSection } = await import("@/lib/mock-data/admin-store");
    const res = saveMockAboutSection(payload);
    if (!res.success) {
      return { error: res.error || "Failed to save About section." };
    }
    revalidatePath("/about");
    revalidatePath("/admin/cms/about");
    return {
      success: true,
      message: `About section '${payload.heading || "Story Section"}' saved successfully.`,
      section: res.section,
    };
  }

  const { supabase } = auth;
  const record = {
    heading: payload.heading?.trim() || null,
    subheading: payload.subheading?.trim() || null,
    body: payload.body?.trim() || null,
    image_url: payload.image_url?.trim() || null,
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active),
    updated_at: new Date().toISOString(),
  };

  if (payload.id) {
    const { data, error } = await supabase
      .from("about_us_sections")
      .update(record)
      .eq("id", payload.id)
      .select()
      .single();

    if (error) return { error: `Failed to update About section: ${error.message}` };
    revalidatePath("/about");
    revalidatePath("/admin/cms/about");
    return { success: true, message: "About section updated successfully.", section: data };
  } else {
    const { data, error } = await supabase
      .from("about_us_sections")
      .insert(record)
      .select()
      .single();

    if (error) return { error: `Failed to create About section: ${error.message}` };
    revalidatePath("/about");
    revalidatePath("/admin/cms/about");
    return { success: true, message: "About section created successfully.", section: data };
  }
}

export async function toggleAboutSectionStatusAction(id: string, is_active: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { toggleMockAboutSectionStatus } = await import("@/lib/mock-data/admin-store");
    const res = toggleMockAboutSectionStatus(id, is_active);
    if (!res.success) return { error: res.error };
    revalidatePath("/about");
    revalidatePath("/admin/cms/about");
    return { success: true, message: `About section ${is_active ? "published" : "hidden"} successfully.` };
  }

  const { error } = await auth.supabase
    .from("about_us_sections")
    .update({ is_active, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: `Failed to toggle section: ${error.message}` };

  revalidatePath("/about");
  revalidatePath("/admin/cms/about");
  return { success: true, message: `About section ${is_active ? "published" : "hidden"} successfully.` };
}

export async function deleteAboutSectionAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { deleteMockAboutSection } = await import("@/lib/mock-data/admin-store");
    const res = deleteMockAboutSection(id);
    if (!res.success) return { error: res.error };
    revalidatePath("/about");
    revalidatePath("/admin/cms/about");
    return { success: true, message: "About section deleted successfully." };
  }

  const { error } = await auth.supabase.from("about_us_sections").delete().eq("id", id);
  if (error) return { error: `Failed to delete section: ${error.message}` };

  revalidatePath("/about");
  revalidatePath("/admin/cms/about");
  return { success: true, message: "About section deleted successfully." };
}

export async function reorderAboutSectionsAction(orderedIds: string[]) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { reorderMockAboutSections } = await import("@/lib/mock-data/admin-store");
    const res = reorderMockAboutSections(orderedIds);
    if (!res.success) return { error: res.error };
    revalidatePath("/about");
    revalidatePath("/admin/cms/about");
    return { success: true, message: "About sections reordered successfully.", sections: res.sections };
  }

  const { supabase } = auth;
  for (let i = 0; i < orderedIds.length; i++) {
    await supabase
      .from("about_us_sections")
      .update({ display_order: i + 1, updated_at: new Date().toISOString() })
      .eq("id", orderedIds[i]);
  }
  revalidatePath("/about");
  revalidatePath("/admin/cms/about");
  return { success: true, message: "About sections reordered successfully." };
}

// -----------------------------------------------------------------------------
// 5. FAQ Actions
// -----------------------------------------------------------------------------

export interface FaqPayload {
  id?: string;
  question: string;
  answer: string;
  category?: string | null;
  display_order: number;
  is_active: boolean;
}

export async function saveFaqAction(payload: FaqPayload) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  const question = payload.question?.trim();
  const answer = payload.answer?.trim();

  if (!question) return { error: "FAQ question is required." };
  if (!answer) return { error: "FAQ answer is required." };

  if (auth.isDemo) {
    const { saveMockFaq } = await import("@/lib/mock-data/admin-store");
    const res = saveMockFaq(payload);
    if (!res.success) return { error: res.error || "Failed to save FAQ." };
    revalidatePath("/faqs");
    revalidatePath("/faq");
    revalidatePath("/admin/cms/faqs");
    return {
      success: true,
      message: "FAQ saved successfully.",
      faq: res.faq,
    };
  }

  const { supabase } = auth;
  const record = {
    question,
    answer,
    category: payload.category?.trim() || "General",
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active),
    updated_at: new Date().toISOString(),
  };

  if (payload.id) {
    const { data, error } = await supabase
      .from("faqs")
      .update(record)
      .eq("id", payload.id)
      .select()
      .single();

    if (error) return { error: `Failed to update FAQ: ${error.message}` };
    revalidatePath("/faqs");
    revalidatePath("/faq");
    revalidatePath("/admin/cms/faqs");
    return { success: true, message: "FAQ updated successfully.", faq: data };
  } else {
    const { data, error } = await supabase
      .from("faqs")
      .insert(record)
      .select()
      .single();

    if (error) return { error: `Failed to create FAQ: ${error.message}` };
    revalidatePath("/faqs");
    revalidatePath("/faq");
    revalidatePath("/admin/cms/faqs");
    return { success: true, message: "FAQ created successfully.", faq: data };
  }
}

export async function toggleFaqStatusAction(id: string, is_active: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { toggleMockFaqStatus } = await import("@/lib/mock-data/admin-store");
    const res = toggleMockFaqStatus(id, is_active);
    if (!res.success) return { error: res.error };
    revalidatePath("/faqs");
    revalidatePath("/faq");
    revalidatePath("/admin/cms/faqs");
    return { success: true, message: `FAQ ${is_active ? "published" : "hidden"} successfully.` };
  }

  const { error } = await auth.supabase
    .from("faqs")
    .update({ is_active, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: `Failed to toggle FAQ: ${error.message}` };

  revalidatePath("/faqs");
  revalidatePath("/faq");
  revalidatePath("/admin/cms/faqs");
  return { success: true, message: `FAQ ${is_active ? "published" : "hidden"} successfully.` };
}

export async function deleteFaqAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { deleteMockFaq } = await import("@/lib/mock-data/admin-store");
    const res = deleteMockFaq(id);
    if (!res.success) return { error: res.error };
    revalidatePath("/faqs");
    revalidatePath("/faq");
    revalidatePath("/admin/cms/faqs");
    return { success: true, message: "FAQ deleted successfully." };
  }

  const { error } = await auth.supabase.from("faqs").delete().eq("id", id);
  if (error) return { error: `Failed to delete FAQ: ${error.message}` };

  revalidatePath("/faqs");
  revalidatePath("/faq");
  revalidatePath("/admin/cms/faqs");
  return { success: true, message: "FAQ deleted successfully." };
}

export async function reorderFaqsAction(orderedIds: string[]) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    const { reorderMockFaqs } = await import("@/lib/mock-data/admin-store");
    const res = reorderMockFaqs(orderedIds);
    if (!res.success) return { error: res.error };
    revalidatePath("/faqs");
    revalidatePath("/faq");
    revalidatePath("/admin/cms/faqs");
    return { success: true, message: "FAQs reordered successfully.", faqs: res.faqs };
  }

  const { supabase } = auth;
  for (let i = 0; i < orderedIds.length; i++) {
    await supabase
      .from("faqs")
      .update({ display_order: i + 1, updated_at: new Date().toISOString() })
      .eq("id", orderedIds[i]);
  }
  revalidatePath("/faqs");
  revalidatePath("/faq");
  revalidatePath("/admin/cms/faqs");
  return { success: true, message: "FAQs reordered successfully." };
}

// -----------------------------------------------------------------------------
// 6. Policy Pages Actions
// -----------------------------------------------------------------------------

export async function savePolicyAction(
  type: PolicyType,
  title: string,
  content: string,
  display_order?: number,
  isDraft = false
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  const validTitle = title?.trim();
  const validContent = content?.trim();

  if (!validTitle) return { error: "Policy title is required." };
  if (!validContent) return { error: "Policy content is required." };

  if (auth.isDemo) {
    const { saveMockPolicy } = await import("@/lib/mock-data/admin-store");
    const res = saveMockPolicy(type, validTitle, validContent, isDraft);
    if (!res.success) return { error: res.error || "Failed to save policy." };
    revalidatePath(`/${type}`);
    if (type === "refund" || type === "return") {
      revalidatePath("/return");
      revalidatePath("/refund");
    }
    if (type === "privacy") {
      revalidatePath("/privacy");
      revalidatePath("/privacy-policy");
    }
    revalidatePath("/admin/cms/policies");
    revalidatePath("/", "layout");
    return {
      success: true,
      message: isDraft
        ? `Draft for ${validTitle} saved successfully.`
        : `${validTitle} updated and published successfully.`,
      policy: res.policy,
    };
  }

  const dbType = mapPolicyTypeToDatabase(type);
  if (!dbType) {
    return {
      error: `Policy type '${type}' is not recognized (valid types: ${SUPPORTED_DB_POLICY_TYPES.join(", ")}).`,
    };
  }

  const { supabase, user } = auth;

  // Try RPC admin_save_policy first as specified in schema.txt
  const { data: rpcData, error: rpcError } = await (supabase as any).rpc("admin_save_policy", {
    p_type: dbType,
    p_content: validContent,
    p_title: validTitle,
    p_format: "markdown",
  });

  if (!rpcError && rpcData) {
    revalidatePath(`/${type}`);
    if (type === "refund" || type === "return") {
      revalidatePath("/return");
      revalidatePath("/refund");
    }
    if (type === "privacy") {
      revalidatePath("/privacy");
      revalidatePath("/privacy-policy");
    }
    revalidatePath("/terms");
    revalidatePath("/shipping");
    revalidatePath("/cancellation");
    revalidatePath("/admin/cms/policies");
    revalidatePath("/", "layout");
    return { success: true, message: `${validTitle} updated and published successfully.`, policy: rpcData };
  }

  // Fallback to direct update on site_policies table
  const payload: Record<string, unknown> = {
    policy_type: dbType,
    title: validTitle,
    content: validContent,
    content_format: "markdown",
    updated_at: new Date().toISOString(),
    updated_by: user?.id || null,
  };

  const { data, error } = await supabase
    .from("site_policies")
    .upsert(payload, { onConflict: "policy_type" })
    .select()
    .single();

  if (error) {
    // Also try with 'type' column name if running against legacy table format
    const legacyPayload = {
      type: dbType,
      title: validTitle,
      content: validContent,
      updated_at: new Date().toISOString(),
    };
    const { data: legData, error: legErr } = await supabase
      .from("site_policies")
      .upsert(legacyPayload, { onConflict: "type" })
      .select()
      .single();

    if (legErr) {
      return { error: `Failed to save policy: ${rpcError?.message || error.message}` };
    }
    revalidatePath(`/${type}`);
    revalidatePath("/admin/cms/policies");
    return { success: true, message: `${validTitle} updated successfully.`, policy: legData };
  }

  revalidatePath(`/${type}`);
  if (type === "refund" || type === "return") {
    revalidatePath("/return");
    revalidatePath("/refund");
  }
  if (type === "privacy") {
    revalidatePath("/privacy");
    revalidatePath("/privacy-policy");
  }
  revalidatePath("/terms");
  revalidatePath("/shipping");
  revalidatePath("/cancellation");
  revalidatePath("/admin/cms/policies");
  revalidatePath("/", "layout");
  return { success: true, message: `${validTitle} updated and published successfully.`, policy: data };
}

export async function updatePolicyOrderAction(
  policies: { type: PolicyType; display_order: number }[]
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (auth.isDemo) {
    revalidatePath("/admin/cms/policies");
    revalidatePath("/", "layout");
    return { success: true, message: "[Demo Mode] Policy order updated." };
  }

  const { supabase } = auth;
  for (const item of policies) {
    await supabase
      .from("site_policies")
      .update({ display_order: item.display_order, updated_at: new Date().toISOString() })
      .eq("type", item.type);
  }

  revalidatePath("/admin/cms/policies");
  revalidatePath("/", "layout");
  return { success: true, message: "Policy sequence updated successfully." };
}

// -----------------------------------------------------------------------------
// 7. Site Settings Actions
// -----------------------------------------------------------------------------

export async function saveSiteSettingsAction(key: string, value: Record<string, unknown>) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (!key) return { error: "Settings key is required." };

  if (auth.isDemo) {
    const { saveMockSettings } = await import("@/lib/mock-data/admin-store");
    const res = saveMockSettings(key, value);
    if (!res.success) return { error: res.error || "Failed to update site settings." };
    revalidatePath("/", "layout");
    revalidatePath("/admin/cms/settings");
    return { success: true, message: "Site settings updated successfully.", settings: res.settings };
  }

  const { supabase } = auth;
  const { data, error } = await supabase
    .from("site_settings")
    .upsert(
      {
        key,
        value,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    )
    .select()
    .single();

  if (error) return { error: `Failed to save site settings: ${error.message}` };

  revalidatePath("/", "layout");
  revalidatePath("/admin/cms/settings");
  return { success: true, message: "Site settings updated successfully.", settings: data };
}

// -----------------------------------------------------------------------------
// 8. Offer & Discount Announcements Actions (Text-Only Top Ribbon)
// -----------------------------------------------------------------------------

export interface AnnouncementPayload {
  id?: string;
  text: string;
  text_hi?: string | null;
  text_en?: string | null;
  link?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  is_active?: boolean;
  display_order?: number;
}

export async function saveAnnouncementAction(payload: AnnouncementPayload) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  const textEn = payload.text_en?.trim() || "";
  const textHi = payload.text_hi?.trim() || "";
  const text = (payload.text?.trim() || textEn || textHi).trim();
  if (!text) {
    return { error: "Announcement text is required." };
  }

  if (auth.isDemo) {
    return { error: "Live Supabase database is required to save announcements." };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const fullRecord: Record<string, unknown> = {
    text,
    text_hi: textHi || null,
    text_en: textEn || null,
    link: payload.link?.trim() || null,
    starts_at: payload.starts_at || null,
    ends_at: payload.ends_at || null,
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active ?? true),
    updated_at: new Date().toISOString(),
  };
  const baseRecord = {
    text,
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active ?? true),
    updated_at: new Date().toISOString(),
  };

  if (payload.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.id)) {
    let { data, error } = await (dbClient as any)
      .from("announcements")
      .update(fullRecord)
      .eq("id", payload.id)
      .select()
      .single();

    if (error && /column .* does not exist/i.test(error.message || "")) {
      const legacy = await (dbClient as any)
        .from("announcements")
        .update(baseRecord)
        .eq("id", payload.id)
        .select()
        .single();
      data = legacy.data;
      error = legacy.error;
    }

    if (error) return { error: `Failed to update announcement: ${error.message}` };
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/admin/cms/homepage");
    revalidatePath("/admin/offers");
    return { success: true, message: "Announcement updated successfully.", announcement: data };
  } else {
    let { data, error } = await (dbClient as any)
      .from("announcements")
      .insert(fullRecord)
      .select()
      .single();

    if (error && /column .* does not exist/i.test(error.message || "")) {
      const legacy = await (dbClient as any)
        .from("announcements")
        .insert(baseRecord)
        .select()
        .single();
      data = legacy.data;
      error = legacy.error;
    }

    if (error) return { error: `Failed to create announcement: ${error.message}` };
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/admin/cms/homepage");
    revalidatePath("/admin/offers");
    return { success: true, message: "Announcement created successfully.", announcement: data };
  }
}

export async function saveFreeDeliverySettingsAction(input: {
  free_delivery_enabled: boolean;
  free_shipping_threshold: number | null;
}) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }
  if (auth.isDemo) {
    return { error: "Live Supabase database is required to update delivery settings." };
  }

  const enabled = Boolean(input.free_delivery_enabled);
  const thresholdNum =
    input.free_shipping_threshold !== null && input.free_shipping_threshold !== undefined
      ? Math.round(Number(input.free_shipping_threshold))
      : null;

  if (enabled && (!thresholdNum || !Number.isFinite(thresholdNum) || thresholdNum <= 0)) {
    return { error: "Please enter a valid positive INR threshold when Free Delivery is enabled." };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const { data: existing } = await (dbClient as any)
    .from("store_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  const patch: Record<string, unknown> = {
    free_delivery_enabled: enabled,
    free_shipping_threshold: enabled ? thresholdNum : null,
    updated_at: new Date().toISOString(),
  };

  let error: any = null;
  if (existing?.id) {
    const res = await (dbClient as any)
      .from("store_settings")
      .update(patch)
      .eq("id", existing.id);
    error = res.error;
    if (error && /column .*free_delivery_enabled/i.test(error.message || "")) {
      const legacyRes = await (dbClient as any)
        .from("store_settings")
        .update({ free_shipping_threshold: enabled ? thresholdNum : null })
        .eq("id", existing.id);
      error = legacyRes.error;
    }
  } else {
    const res = await (dbClient as any).from("store_settings").insert(patch);
    error = res.error;
    if (error && /column .*free_delivery_enabled/i.test(error.message || "")) {
      const legacyRes = await (dbClient as any)
        .from("store_settings")
        .insert({ free_shipping_threshold: enabled ? thresholdNum : null });
      error = legacyRes.error;
    }
  }

  if (error) {
    return { error: `Failed to save free delivery settings: ${error.message}` };
  }

  revalidatePath("/", "layout");
  revalidatePath("/cart");
  revalidatePath("/checkout");
  revalidatePath("/combos");
  revalidatePath("/admin/cms/homepage");
  revalidatePath("/admin/offers");
  return {
    success: true,
    message: enabled
      ? `Free delivery threshold updated to ₹${thresholdNum?.toLocaleString("en-IN")}.`
      : "Free delivery offer disabled across storefront, cart, and checkout.",
  };
}

export async function toggleAnnouncementStatusAction(id: string, is_active: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  if (auth.isDemo || !isUUID) {
    return { error: "Valid database announcement ID is required." };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const { error } = await (dbClient as any)
    .from("announcements")
    .update({ is_active, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: `Failed to toggle announcement: ${error.message}` };

  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/admin/cms/homepage");
  revalidatePath("/admin/offers");
  return {
    success: true,
    message: `Announcement ${is_active ? "activated" : "deactivated"} successfully.`,
  };
}

export async function deleteAnnouncementAction(id: string) {
  if (!id || typeof id !== "string") {
    return { error: "Valid announcement ID is required." };
  }

  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  if (auth.isDemo || !isUUID) {
    const { loadMockStore, saveMockStore } = await import("@/lib/mock-data/admin-store");
    const store = loadMockStore();
    const item = (store.announcements || []).find((a: any) => a.id === id);
    if (!item) {
      if (isUUID && !auth.isDemo) {
        // Fall through to Supabase
      } else {
        return { error: `Announcement '${id}' was not found.` };
      }
    } else {
      item.is_active = false;
      (item as any).deleted_at = new Date().toISOString();
      saveMockStore(store);
      revalidatePath("/", "layout");
      revalidatePath("/admin/cms/homepage");
      return { success: true, message: "Announcement soft-deleted successfully." };
    }
  }

  const useService = isSupabaseServiceConfigured();
  let dbClient: any = useService ? createServiceClient() : auth.supabase;

  let { data, error } = await dbClient
    .from("announcements")
    .delete()
    .eq("id", id)
    .select("id");

  if (
    error &&
    useService &&
    String(error.message || "").toLowerCase().includes("invalid api key")
  ) {
    console.warn(
      "[deleteAnnouncementAction] Service key rejected (Invalid API key); falling back to authenticated session client."
    );
    const retry = await (auth.supabase as any)
      .from("announcements")
      .delete()
      .eq("id", id)
      .select("id");
    data = retry.data;
    error = retry.error;
  }

  if (error) {
    console.error("[deleteAnnouncementAction] Supabase delete error:", error);
    return {
      error: `Failed to delete announcement: ${error.message}${error.code ? ` (${error.code})` : ""}`,
    };
  }

  if (!Array.isArray(data) || data.length === 0) {
    console.error("[deleteAnnouncementAction] 0 rows deleted for announcement:", id);
    return {
      error:
        "Announcement could not be deleted (0 rows affected — check RLS DELETE policy on public.announcements).",
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/admin/cms/homepage");
  revalidatePath("/admin/offers");
  return { success: true, message: "Announcement deleted permanently." };
}

export async function reorderAnnouncementsAction(orderedIds: string[]) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (isSupabaseConfigured() && !auth.isDemo) {
    const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
    const uuidIds = (orderedIds || []).filter((id) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    );

    await Promise.all(
      uuidIds.map((id, index) =>
        (dbClient as any)
          .from("announcements")
          .update({ display_order: index + 1, updated_at: new Date().toISOString() })
          .eq("id", id)
      )
    );

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/admin/cms/homepage");
    revalidatePath("/admin/offers");
    return { success: true, message: "Announcement sequence updated." };
  }

  const { reorderMockAnnouncements } = await import("@/lib/mock-data/admin-store");
  const res = reorderMockAnnouncements(orderedIds);
  if (!res.success) return { error: res.error || "Failed to reorder announcements." };

  revalidatePath("/", "layout");
  revalidatePath("/admin/cms/homepage");
  return { success: true, message: "Announcement sequence updated.", announcements: res.announcements };
}

// -----------------------------------------------------------------------------
// 9. Festive Discount Campaigns Actions
// -----------------------------------------------------------------------------

export interface FestiveCampaignPayload {
  id?: string;
  name: string;
  description: string;
  image_url?: string | null;
  product_ids: string[];
  discount_tag?: string | null;
  discount_percent?: number | null;
  is_active?: boolean;
  display_order?: number;
}

export async function saveFestiveCampaignAction(payload: FestiveCampaignPayload) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  const name = payload.name?.trim();
  if (!name) {
    return { error: "Campaign name is required." };
  }

  if (auth.isDemo) {
    const { saveMockFestiveCampaign } = await import("@/lib/mock-data/admin-store");
    const res = saveMockFestiveCampaign(payload);
    if (!res.success) {
      return { error: res.error || "Failed to save festive campaign." };
    }

    revalidatePath("/");
    revalidatePath("/admin/cms/homepage");
    return {
      success: true,
      message: `Festive campaign '${payload.name}' saved successfully.`,
      campaign: res.campaign,
    };
  }

  const { supabase } = auth;
  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : supabase;
  const isUUID = payload.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.id);
  const validProductIds = (payload.product_ids || []).filter((id) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  );
  const cleanBannerUrl = payload.image_url?.trim() || "";
  const resolvedDiscount = Number(payload.discount_percent) || 0;

  // Use schema defined admin_save_campaign RPC
  const rpcPayload: Record<string, any> = {
    id: isUUID ? payload.id : undefined,
    name,
    description: payload.description?.trim() || "",
    banner_image_url: cleanBannerUrl,
    discount_percent: resolvedDiscount,
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active ?? true),
    product_ids: validProductIds,
  };

  const { data: rpcData, error: rpcError } = await (supabase.rpc as any)("admin_save_campaign", {
    p: rpcPayload,
  });

  const revalidateCampaignRoutes = () => {
    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/admin/cms/homepage");
    revalidatePath("/admin/offers");
  };

  if (!rpcError && rpcData) {
    const normalizedImage =
      (rpcData as any).image_url || (rpcData as any).banner_image_url || cleanBannerUrl || null;
    revalidateCampaignRoutes();
    return {
      success: true,
      message: `Festive campaign '${name}' saved successfully to Supabase.`,
      campaign: {
        ...rpcData,
        description: (rpcData as any).description ?? (payload.description?.trim() || ""),
        discount_tag: (rpcData as any).discount_tag ?? (payload.discount_tag || null),
        image_url: normalizedImage,
        banner_image_url: normalizedImage,
        product_ids: Array.isArray((rpcData as any).product_ids)
          ? (rpcData as any).product_ids
          : validProductIds,
      },
    };
  }

  // Fallback direct table upsert on festive_campaigns + festive_campaign_products
  const record = {
    name,
    banner_image_url: cleanBannerUrl,
    discount_percent: resolvedDiscount,
    display_order: Number(payload.display_order) || 0,
    is_active: Boolean(payload.is_active ?? true),
    updated_at: new Date().toISOString(),
  };

  let savedRow: any = null;
  if (isUUID) {
    const { data, error } = await (dbClient as any)
      .from("festive_campaigns")
      .update(record)
      .eq("id", payload.id)
      .select()
      .single();

    if (error) return { error: `Failed to update campaign: ${rpcError?.message || error.message}` };
    savedRow = data;
  } else {
    const { data, error } = await (dbClient as any)
      .from("festive_campaigns")
      .insert(record)
      .select()
      .single();

    if (error) return { error: `Failed to create campaign: ${rpcError?.message || error.message}` };
    savedRow = data;
  }

  if (savedRow?.id) {
    await (dbClient as any)
      .from("festive_campaign_products")
      .delete()
      .eq("campaign_id", savedRow.id);

    if (validProductIds.length > 0) {
      await (dbClient as any).from("festive_campaign_products").insert(
        validProductIds.map((pid) => ({
          campaign_id: savedRow.id,
          product_id: pid,
        }))
      );
    }
  }

  const normalizedImage =
    savedRow?.image_url || savedRow?.banner_image_url || cleanBannerUrl || null;
  revalidateCampaignRoutes();
  return {
    success: true,
    message: `Festive campaign '${name}' ${isUUID ? "updated" : "created"} successfully.`,
    campaign: {
      ...savedRow,
      description: payload.description?.trim() || "",
      discount_tag: payload.discount_tag || null,
      image_url: normalizedImage,
      banner_image_url: normalizedImage,
      product_ids: validProductIds,
    },
  };
}

export async function toggleFestiveCampaignStatusAction(id: string, is_active: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  if (auth.isDemo || !isUUID) {
    const { toggleMockFestiveCampaignStatus } = await import("@/lib/mock-data/admin-store");
    const res = toggleMockFestiveCampaignStatus(id);
    if (!res.success) return { error: res.error || "Failed to toggle campaign." };

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/admin/cms/homepage");
    return {
      success: true,
      message: `Festive campaign ${is_active ? "activated" : "deactivated"} successfully.`,
      campaign: res.campaign,
    };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const { error } = await (dbClient as any)
    .from("festive_campaigns")
    .update({ is_active, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) return { error: `Failed to toggle campaign: ${error.message}` };

  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/admin/cms/homepage");
  revalidatePath("/admin/offers");
  return {
    success: true,
    message: `Festive campaign ${is_active ? "activated" : "deactivated"} successfully.`,
  };
}

export async function deleteFestiveCampaignAction(id: string) {
  if (!id || typeof id !== "string") {
    return { error: "Valid festive campaign ID is required." };
  }

  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

  if (auth.isDemo || !isUUID) {
    const { loadMockStore, saveMockStore } = await import("@/lib/mock-data/admin-store");
    const store = loadMockStore();
    const campaign = (store.festiveCampaigns || []).find((c: any) => c.id === id);
    if (!campaign) {
      if (isUUID && !auth.isDemo) {
        // Fall through to Supabase
      } else {
        return { error: `Campaign '${id}' was not found.` };
      }
    } else {
      campaign.is_active = false;
      (campaign as any).deleted_at = new Date().toISOString();
      saveMockStore(store);
      revalidatePath("/", "layout");
      revalidatePath("/");
      revalidatePath("/admin/cms/homepage");
      return { success: true, message: "Festive campaign soft-deleted successfully. Linked products and coupons remain intact." };
    }
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;

  // 1. Clean up child campaign-product links first so FKs cannot block deletion
  const { error: unlinkProductsErr } = await (dbClient as any)
    .from("festive_campaign_products")
    .delete()
    .eq("campaign_id", id);

  if (unlinkProductsErr) {
    const code = String(unlinkProductsErr.code || "");
    const msg = String(unlinkProductsErr.message || "").toLowerCase();
    const tableMissing =
      code === "PGRST205" ||
      code === "42P01" ||
      msg.includes("does not exist");
    if (!tableMissing) {
      return {
        error: `Failed to unlink campaign products: ${unlinkProductsErr.message}${code ? ` (${code})` : ""}`,
      };
    }
  }

  // 2. Clear any seva_events referencing this campaign's URL
  const targetCampaignUrl = `/festive-campaign?campaign=${id}`;
  const { error: clearSevaErr } = await (dbClient as any)
    .from("seva_events")
    .update({ campaign_url: null, campaign_label: null })
    .eq("campaign_url", targetCampaignUrl);

  if (clearSevaErr) {
    const code = String(clearSevaErr.code || "");
    if (code !== "PGRST205" && code !== "42P01" && code !== "42703") {
      console.warn("[deleteFestiveCampaignAction] seva_events cleanup warning:", clearSevaErr.message);
    }
  }

  // 3. Hard-delete the campaign row from festive_campaigns
  const { error: deleteError } = await (dbClient as any)
    .from("festive_campaigns")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return {
      error: `Failed to delete campaign: ${deleteError.message}${deleteError.code ? ` (${deleteError.code})` : ""}`,
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/shop");
  revalidatePath("/festive-campaign");
  revalidatePath("/seva-calendar");
  revalidatePath("/admin");
  revalidatePath("/admin/cms/homepage");
  revalidatePath("/admin/offers");
  revalidatePath("/admin/seva-calendar");
  return { success: true, message: "Campaign deleted successfully. Linked catalog products remain intact." };
}

export async function reorderFestiveCampaignsAction(orderedIds: string[]) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) return { error: auth.error };

  if (isSupabaseConfigured() && !auth.isDemo) {
    const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
    const uuidIds = (orderedIds || []).filter((id) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    );

    await Promise.all(
      uuidIds.map((id, index) =>
        (dbClient as any)
          .from("festive_campaigns")
          .update({ display_order: index + 1, updated_at: new Date().toISOString() })
          .eq("id", id)
      )
    );

    revalidatePath("/", "layout");
    revalidatePath("/");
    revalidatePath("/shop");
    revalidatePath("/admin/cms/homepage");
    revalidatePath("/admin/offers");
    return { success: true, message: "Festive campaign sequence updated." };
  }

  const { reorderMockFestiveCampaigns } = await import("@/lib/mock-data/admin-store");
  const res = reorderMockFestiveCampaigns(orderedIds);
  if (!res.success) return { error: res.error || "Failed to reorder campaigns." };

  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/admin/cms/homepage");
  return { success: true, message: "Festive campaign sequence updated.", campaigns: res.campaigns };
}
