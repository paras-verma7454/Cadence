import type { ReactNode } from "react";
import { ManagerNav } from "@/components/manager/manager-nav";

export default function ManagerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col">
      <ManagerNav />
      <div className="flex-1">{children}</div>
    </div>
  );
}
