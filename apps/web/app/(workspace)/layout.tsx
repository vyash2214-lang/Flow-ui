
"use client";

import { useCallback, useState } from "react";
import Sidebar from "../components/Sidebar";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  return (
    <div className="flex min-h-screen w-full bg-[#0B1426] text-[#E8EDF5]">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={closeSidebar}
      />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-[#1C293C] bg-[#0B1426]/95 px-4 backdrop-blur-md lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={sidebarOpen}
              aria-controls="flow-sidebar"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#26364D] bg-[#14233B] text-xl text-[#E8EDF5] transition-colors hover:bg-[#1E3150]"
            >
              ☰
            </button>

            <span className="text-lg font-bold tracking-tight text-[#F1F5FA]">
              Flow<span className="text-[#2581F5]">.</span>
            </span>
          </div>

          <span className="text-[10px] font-medium uppercase tracking-[1.2px] text-[#8190A7]">
            Workspace
          </span>
        </header>

        {/* Page content */}
        <main className="min-w-0 flex-1 bg-[#0B1426]">
          {children}
        </main>
      </div>
    </div>
  );
}
