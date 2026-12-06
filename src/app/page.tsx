import { BudgetApp } from "@/components/BudgetApp";
import { isCookieAuthenticated } from "@/lib/server-auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authenticated = await isCookieAuthenticated();
  return <BudgetApp initialAuthenticated={authenticated} />;
}
