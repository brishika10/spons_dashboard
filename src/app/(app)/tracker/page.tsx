import { redirect } from "next/navigation";
// The Live Sponsor Tracker was merged into Overview ("Live sponsors" tab).
export default async function Tracker({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  redirect(`/overview?tab=sponsors${sp.asof ? `&asof=${sp.asof}` : ""}`);
}
