"use server";

import { revalidatePath as nextRevalidatePath } from "next/cache";
import { verifyAdminCaller } from "@/lib/auth/admin";
import { createServiceClient, isSupabaseServiceConfigured } from "@/lib/supabase/service";

function revalidatePath(path: string, type?: "layout" | "page") {
  try {
    nextRevalidatePath(path, type);
  } catch {
    // Ignore static generation store missing error outside request context (e.g. tests)
  }
}

function mapUiStatusToDbLeadStatus(status: string): "unread" | "read" | "responded" {
  switch (status) {
    case "unread":
    case "new":
      return "unread";
    case "responded":
    case "resolved":
    case "converted":
    case "closed":
      return "responded";
    default:
      return "read";
  }
}

export async function updateContactStatusAction(
  id: string,
  status: "new" | "in_progress" | "resolved"
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { updateMockContactStatus } = await import("@/lib/mock-data/admin-store");
    const res = updateMockContactStatus(id, status);
    if (!res.success) return { error: res.error || "Failed to update inquiry status." };
    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/contact");
    return { success: true, message: `Inquiry status updated to '${status.replace("_", " ")}'.`, submission: res.submission };
  }

  const { error } = await auth.supabase
    .from("contact_submissions")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);

  if (error) {
    return { error: `Failed to update status: ${error.message}` };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/contact");
  return { success: true, message: `Inquiry status changed to '${status}'.` };
}

export async function deleteContactSubmissionAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { deleteMockContactSubmission } = await import("@/lib/mock-data/admin-store");
    const res = deleteMockContactSubmission(id);
    if (!res.success) return { error: res.error || "Failed to delete submission." };
    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/contact");
    return { success: true, message: "Contact submission deleted successfully." };
  }

  const { error } = await auth.supabase
    .from("contact_submissions")
    .delete()
    .eq("id", id);

  if (error) {
    return { error: `Failed to delete submission: ${error.message}` };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/contact");
  return { success: true, message: "Contact submission deleted successfully." };
}

export async function updateLeadStatusAction(
  id: string,
  status: string
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { updateMockLeadStatus } = await import("@/lib/mock-data/admin-store");
    const res = updateMockLeadStatus(id, status as any);
    if (!res.success) return { error: res.error || "Failed to update lead status." };
    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/leads");
    return { success: true, message: `Lead status updated to '${status}'.`, lead: res.lead };
  }

  const dbStatus = mapUiStatusToDbLeadStatus(status);
  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;

  const updatePayload: Record<string, any> = {
    status: dbStatus,
    updated_at: new Date().toISOString(),
  };
  if (dbStatus === "responded") {
    updatePayload.responded_at = new Date().toISOString();
    updatePayload.responded_by = auth.user?.id || null;
  } else if (dbStatus === "unread") {
    updatePayload.responded_at = null;
  }

  const { error } = await (dbClient as any)
    .from("leads")
    .update(updatePayload)
    .eq("id", id);

  if (error) {
    return { error: `Failed to update lead status: ${error.message}` };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/leads");
  return { success: true, dbStatus, message: `Lead status updated to '${dbStatus}'.` };
}

export async function deleteLeadAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { deleteMockLead } = await import("@/lib/mock-data/admin-store");
    const res = deleteMockLead(id);
    if (!res.success) return { error: res.error || "Failed to delete lead." };
    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/leads");
    return { success: true, message: "Lead record removed successfully." };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const { error } = await (dbClient as any)
    .from("leads")
    .delete()
    .eq("id", id);

  if (error) {
    return { error: `Failed to delete lead: ${error.message}` };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/leads");
  return { success: true, message: "Lead record removed successfully." };
}

export async function addResponseNoteAction(
  inquiryId: string,
  entityType: "contact_submission" | "lead",
  note: string,
  responder: string = "Admin (Amber)"
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  const { addMockResponseNote } = await import("@/lib/mock-data/admin-store");
  const res = addMockResponseNote(inquiryId, entityType, note, responder);
  if (!res.success) return { error: res.error || "Failed to record response note." };

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/contact");
  revalidatePath("/admin/inbox/leads");
  return { success: true, message: "Response note recorded in local workflow.", note: res.note };
}

export async function markInquiryReadAction(
  id: string,
  entityType: "contact_submission" | "lead"
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { markInquiryAsRead } = await import("@/lib/mock-data/admin-store");
    const res = markInquiryAsRead(id, entityType);
    if (!res.success) return { error: res.error || "Failed to mark as read." };

    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/contact");
    revalidatePath("/admin/inbox/leads");
    return { success: true, message: "Record marked as reviewed.", newStatus: res.newStatus };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  if (entityType === "lead") {
    const { error: rpcErr } = await (auth.supabase as any).rpc("admin_update_lead", {
      p_id: id,
      p_status: "read",
    });

    if (rpcErr) {
      const { error: updateErr } = await (dbClient as any)
        .from("leads")
        .update({ status: "read", updated_at: new Date().toISOString() })
        .eq("id", id);
      if (updateErr) {
        return { error: `Failed to mark lead as read: ${updateErr.message}` };
      }
    }
  } else {
    const { error: subErr } = await (dbClient as any)
      .from("contact_submissions")
      .update({ status: "in_progress", updated_at: new Date().toISOString() })
      .eq("id", id);
    if (subErr) {
      return { error: `Failed to mark inquiry as read: ${subErr.message}` };
    }
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/contact");
  revalidatePath("/admin/inbox/leads");
  return {
    success: true,
    message: "Record marked as read.",
    newStatus: entityType === "lead" ? "read" : "in_progress",
  };
}

export async function markLeadUnreadAction(id: string) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { loadMockStore, saveMockStore } = await import("@/lib/mock-data/admin-store");
    const store = loadMockStore();
    const lead = store.leads?.find((l) => l.id === id);
    if (lead) {
      lead.status = "new";
      lead.updated_at = new Date().toISOString();
      saveMockStore(store);
    }
    const sub = store.contactSubmissions?.find((s) => s.id === id);
    if (sub) {
      sub.status = "new";
      sub.updated_at = new Date().toISOString();
      saveMockStore(store);
    }
    revalidatePath("/admin/inbox");
    return { success: true, message: "Record marked as unread." };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const { error: rpcErr } = await (auth.supabase as any)
    .rpc("admin_update_lead", {
      p_id: id,
      p_status: "unread",
    });

  if (rpcErr) {
    const { error: updateErr } = await (dbClient as any)
      .from("leads")
      .update({
        status: "unread",
        responded_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (updateErr) {
      return { error: `Failed to mark lead as unread: ${updateErr.message}` };
    }
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/leads");
  return { success: true, message: "Lead marked as unread." };
}

export async function toggleLeadResponseAction(id: string, markResponded: boolean) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  const targetStatus = markResponded ? "responded" : "read";

  if (auth.isDemo) {
    const { loadMockStore, saveMockStore } = await import("@/lib/mock-data/admin-store");
    const store = loadMockStore();
    const lead = store.leads?.find((l) => l.id === id);
    if (lead) {
      lead.status = markResponded ? "converted" : "new";
      lead.updated_at = new Date().toISOString();
      saveMockStore(store);
    }
    revalidatePath("/admin/inbox");
    return { success: true, message: `Lead marked as ${markResponded ? "responded" : "unresponded"}.` };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const { error: rpcErr } = await (auth.supabase as any).rpc("admin_update_lead", {
    p_id: id,
    p_status: targetStatus,
  });

  if (rpcErr) {
    const { error: updateErr } = await (dbClient as any)
      .from("leads")
      .update({
        status: targetStatus,
        responded_at: markResponded ? new Date().toISOString() : null,
        responded_by: markResponded ? auth.user?.id || null : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (updateErr) {
      return { error: `Failed to update response status: ${updateErr.message}` };
    }
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/leads");
  return { success: true, dbStatus: targetStatus, message: `Lead marked as ${markResponded ? "responded" : "unresponded"}.` };
}

export async function updateUnifiedInquiryStatusAction(
  id: string,
  entityType: "contact_submission" | "lead",
  status: string
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { updateUnifiedInquiryStatus } = await import("@/lib/mock-data/admin-store");
    const res = updateUnifiedInquiryStatus(id, entityType, status);
    if (!res.success) return { error: res.error || "Failed to update status." };

    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/contact");
    revalidatePath("/admin/inbox/leads");
    return { success: true, dbStatus: status, message: `Status updated to '${status.replace("_", " ")}'.` };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;

  if (entityType === "contact_submission") {
    const { error } = await (dbClient as any)
      .from("contact_submissions")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return { error: `Failed to update inquiry status: ${error.message}` };

    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/contact");
    return { success: true, dbStatus: status, message: `Status updated to '${status.replace("_", " ")}'.` };
  }

  const dbStatus = mapUiStatusToDbLeadStatus(status);
  const { error: rpcErr } = await (auth.supabase as any).rpc("admin_update_lead", {
    p_id: id,
    p_status: dbStatus,
  });

  if (rpcErr) {
    const { error: updateErr } = await (dbClient as any)
      .from("leads")
      .update({
        status: dbStatus,
        responded_at: dbStatus === "responded" ? new Date().toISOString() : null,
        responded_by: dbStatus === "responded" ? auth.user?.id || null : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (updateErr) {
      return { error: `Failed to update lead status: ${updateErr.message}` };
    }
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/contact");
  revalidatePath("/admin/inbox/leads");
  return { success: true, dbStatus, message: `Lead status updated to '${dbStatus}'.` };
}

export async function deleteUnifiedInquiryAction(
  id: string,
  entityType: "contact_submission" | "lead"
) {
  const auth = await verifyAdminCaller();
  if (!auth.authorized) {
    return { error: auth.error || "Forbidden: Administrator privileges required." };
  }

  if (auth.isDemo) {
    const { deleteUnifiedInquiry } = await import("@/lib/mock-data/admin-store");
    const res = deleteUnifiedInquiry(id, entityType);
    if (!res.success) return { error: res.error || "Failed to delete record." };

    revalidatePath("/admin/inbox");
    revalidatePath("/admin/inbox/contact");
    revalidatePath("/admin/inbox/leads");
    return { success: true, message: "Inquiry record deleted successfully." };
  }

  const dbClient = isSupabaseServiceConfigured() ? createServiceClient() : auth.supabase;
  const tableName = entityType === "contact_submission" ? "contact_submissions" : "leads";
  const { error } = await (dbClient as any).from(tableName).delete().eq("id", id);

  if (error) {
    return { error: `Failed to delete record: ${error.message}` };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin/inbox/contact");
  revalidatePath("/admin/inbox/leads");
  return { success: true, message: "Inquiry record deleted successfully." };
}
