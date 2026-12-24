import { verifyAdminCaller } from "@/lib/auth/admin";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import { getLocalSession } from "@/lib/auth/local-auth";
import { isUserAdmin } from "@/lib/auth/role-check";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminRoute } from "@/components/admin/admin-route";
import { getContactSubmissionsAdmin, getLeadsAdmin } from "@/lib/data/cms";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let userEmail = "";
  let profile: {
    full_name?: string | null;
    avatar_url?: string | null;
    role?: string;
  } = {
    full_name: "Administrator",
    role: "admin",
    avatar_url: null,
  };

  if (isSupabaseConfigured()) {
    try {
      const auth = await verifyAdminCaller();
      if (!auth.user) {
        redirect("/login?redirect=/admin");
      }

      const profileData = auth.profile;
      const isAdmin = auth.authorized;

      // Enforce strict RBAC: allow access only if role === 'admin'
      if (!isAdmin || (profileData && profileData.role !== "admin" && !isAdmin)) {
        redirect("/403");
      }

      userEmail = profileData?.email || auth.user.email || "";
      profile = {
        full_name:
          profileData?.full_name ||
          auth.user.user_metadata?.full_name ||
          auth.user.email ||
          "Administrator",
        role: "admin",
        avatar_url:
          profileData?.avatar_url ||
          auth.user.user_metadata?.avatar_url ||
          auth.user.user_metadata?.picture ||
          null,
      };
    } catch (err: any) {
      if (err?.message?.includes("NEXT_REDIRECT") || err?.digest?.includes("NEXT_REDIRECT")) {
        throw err;
      }
      redirect("/login?redirect=/admin");
    }
  } else {
    // Local / Offline development authorization check
    const session = await getLocalSession();
    if (!session) {
      redirect("/login?redirect=/admin");
    }
    if (!isUserAdmin(session)) {
      redirect("/403");
    }

    userEmail = session.email;
    profile = {
      full_name: session.full_name || session.email || "Demo Administrator",
      role: "admin",
      avatar_url: null,
    };
  }

  let unreadInboxCount = 0;
  try {
    const [submissions, leads] = await Promise.all([
      getContactSubmissionsAdmin(),
      getLeadsAdmin(),
    ]);
    unreadInboxCount =
      submissions.filter((s) => (s.status || "new").toLowerCase() === "new").length +
      leads.filter((l) => (l.status || "new").toLowerCase() === "new").length;
  } catch {
    unreadInboxCount = 0;
  }

  return (
    <AdminRoute userEmail={userEmail} role={profile.role}>
      <AdminShell
        userEmail={userEmail}
        profile={profile}
        unreadInboxCount={unreadInboxCount}
      >
        {children}
      </AdminShell>
    </AdminRoute>
  );
}
