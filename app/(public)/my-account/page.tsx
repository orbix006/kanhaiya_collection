import { redirect } from "next/navigation";

export default function MyAccountIndexPage() {
  redirect("/my-account/orders");
}
