
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase";
import GlobalSearch from "./GlobalSearch";

const supabase = createClient();

interface NavItem {
  label: string;
  href: string;
  icon: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const navGroups: NavGroup[] = [
  {
    title: "WORKSPACE",
    items: [
      { label: "Overview", href: "/dashboard", icon: "⌂" },
      { label: "Customers", href: "/customers", icon: "♙" },
      { label: "Customer Insights", href: "/customers/insights", icon: "◉" },
      { label: "Products", href: "/products", icon: "▦" },
      { label: "Inventory", href: "/inventory", icon: "▤" },
      { label: "Orders", href: "/orders", icon: "▣" },
      { label: "Follow-ups", href: "/follow-ups", icon: "◷" },
    ],
  },
  {
    title: "ANALYTICS",
    items: [
      { label: "Reports", href: "/reports", icon: "▥" },
      { label: "Sales Forecast", href: "/forecast", icon: "↗" },
      { label: "Profit & Loss", href: "/profit-loss", icon: "₹" },
    ],
  },
  {
    title: "OPERATIONS",
    items: [
      { label: "Expenses", href: "/expenses", icon: "↘" },
      { label: "Suppliers", href: "/suppliers", icon: "♧" },
      { label: "Purchases", href: "/purchases", icon: "▧" },
      { label: "Returns", href: "/returns", icon: "↩" },
    ],
  },
  {
    title: "ACTIVITY",
    items: [
      { label: "Audit Trail", href: "/audit-logs", icon: "◷" },
    ],
  },
  {
    title: "PREFERENCES",
    items: [
      { label: "Notifications", href: "/notifications", icon: "♧" },
      { label: "Settings", href: "/settings", icon: "⚙" },
    ],
  },
];

export default function Sidebar({ isOpen, onClose }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [user, setUser] = useState<any>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    onClose();
  }, [pathname, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleEscape);

    return () => window.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  useEffect(() => {
    let mounted = true;

    const loadUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (mounted) setUser(user);
    };

    loadUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) setUser(session?.user ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setUnreadCount(0);
      return;
    }

    let mounted = true;

    const fetchUnreadCount = async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("is_read", false);

      if (!error && mounted) setUnreadCount(count ?? 0);
    };

    fetchUnreadCount();

    const channel = supabase
      .channel(`sidebar-notifications-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => fetchUnreadCount()
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("Unable to sign out. Please try again.");
      setLoggingOut(false);
      return;
    }

    router.replace("/");
    router.refresh();
  };

  const userName =
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Account";

  const userEmail = user?.email || "";
  const avatarUrl = user?.user_metadata?.avatar_url;

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toUpperCase())
    .join("");

  const isActive = (href: string) => {
    if (!pathname) return false;

    if (href === "/customers") return pathname === "/customers";
    if (href === "/dashboard") return pathname === "/dashboard";

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      {isOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] lg:hidden"
        />
      )}

      <aside
        id="flow-sidebar"
        aria-label="Main navigation"
        aria-hidden={!isOpen ? undefined : false}
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[280px] shrink-0 flex-col border-r border-[#1C293C] bg-[#0B1424] transition-transform duration-300 ease-in-out lg:sticky lg:top-0 lg:z-40 lg:h-screen lg:w-[248px] lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand and Search */}
        <div className="border-b border-[#1C293C] px-5 pb-4 pt-5">
          {/* Clickable Flow logo - navigates to Dashboard */}
          <div className="flex items-center justify-between">
            <Link
              href="/dashboard"
              onClick={onClose}
              aria-label="Flow home - Dashboard"
              title="Go to Dashboard"
              className="group flex min-w-0 items-center gap-3 rounded-lg outline-none transition-opacity duration-200 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#D4AF37] focus-visible:ring-offset-4 focus-visible:ring-offset-[#0B1424]"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0860DB] shadow-sm transition-all duration-200 group-hover:scale-[1.04] group-hover:bg-[#1472ED] group-hover:shadow-[0_0_18px_rgba(8,96,219,0.3)]">
                <span className="text-[26px] font-extrabold tracking-tight text-white">
                  F.
                </span>
              </div>

              <div className="min-w-0">
                <h1 className="text-[22px] font-bold tracking-tight text-[#F1F5FA] transition-colors duration-200 group-hover:text-white">
                  Flow.
                </h1>

                <p className="mt-0.5 whitespace-nowrap text-[9px] font-medium uppercase tracking-[1.5px] text-[#8190A7]">
                  Business Management
                </p>
              </div>
            </Link>

            {/* Mobile close button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close navigation"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xl text-[#A8B4C7] transition-colors hover:bg-[#1C293C] hover:text-white lg:hidden"
            >
              ×
            </button>
          </div>

          {/* Search row */}
          <div className="mt-5 w-full">
            <GlobalSearch />
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-7 overflow-y-auto overscroll-contain px-3 py-6">
          {navGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-3 px-3 text-[10px] font-semibold tracking-[1.3px] text-[#75849A]">
                {group.title}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = isActive(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex items-center gap-3 rounded-lg px-3 py-[10px] text-[13px] font-medium transition-colors duration-150 ${
                        active
                          ? "bg-[#0860DB] text-white shadow-sm"
                          : "text-[#B0BDCE] hover:bg-[#14243A] hover:text-white"
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center text-[17px] ${
                          active
                            ? "text-white"
                            : "text-[#8798AE] group-hover:text-[#DCE7F5]"
                        }`}
                      >
                        {item.icon}
                      </span>

                      <span className="min-w-0 flex-1 truncate">
                        {item.label}
                      </span>

                      {item.href === "/notifications" &&
                        unreadCount > 0 && (
                          <span className="flex min-w-[19px] items-center justify-center rounded-full bg-[#E34D62] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {unreadCount > 99 ? "99+" : unreadCount}
                          </span>
                        )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom profile section */}
        <div className="border-t border-[#1C293C] p-3">
          {user && (
            <div className="mb-3 flex items-center gap-3 rounded-lg border border-[#202D40] bg-[#101B2B] p-3">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Profile"
                  className="h-9 w-9 shrink-0 rounded-full border border-[#34445B] object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0860DB] text-xs font-bold text-white">
                  {initials || "U"}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-[#E8EDF5]">
                  {userName}
                </p>

                <p className="truncate text-[10px] text-[#8E9DB3]">
                  {userEmail}
                </p>
              </div>

              <span className="h-2 w-2 shrink-0 rounded-full bg-[#19B77A]" />
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[12px] font-medium text-[#A8B4C7] transition-colors hover:bg-red-500/10 hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex h-5 w-5 items-center justify-center text-[17px]">
              ↪
            </span>

            {loggingOut ? "Signing out..." : "Sign out"}
          </button>

          <p className="mt-3 text-center text-[9px] tracking-wide text-[#64748B]">
            FLOW · BUSINESS MANAGEMENT
          </p>
        </div>
      </aside>
    </>
  );
}
