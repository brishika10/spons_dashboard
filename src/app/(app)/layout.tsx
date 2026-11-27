import { Suspense } from "react";
import { AppProvider } from "@/components/AppContext";
import AppShell from "@/components/AppShell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-10"><div className="skeleton h-10 w-64" /></div>}>
      <AppProvider><AppShell>{children}</AppShell></AppProvider>
    </Suspense>
  );
}
