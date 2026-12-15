import { getPublicPolicy } from "@/lib/data/cms";
import { PolicyView } from "@/components/public/policy-view";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Terms of Service",
  description: "Terms and conditions of service for Kanhaiya Collection purchases, handcrafted devotional offerings, and orders.",
  alternates: {
    canonical: "/terms",
  },
};

export default async function TermsPage() {
  const policy = await getPublicPolicy("terms");
  return <PolicyView policy={policy} />;
}
