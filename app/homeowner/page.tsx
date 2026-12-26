import { redirect } from "next/navigation";
import { billingQuerySuffix } from "@/lib/billing-plans";

export default async function HomeownerAliasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const billing = typeof params.billing === "string" ? params.billing : "";
  redirect(`/dashboard${billingQuerySuffix(billing ? `billing=${billing}` : "")}`);
}
