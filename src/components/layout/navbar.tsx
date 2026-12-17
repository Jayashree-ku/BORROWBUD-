"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Repeat,
  Search,
  Shield,
  User as UserIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet } from "@/components/ui/dialog";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";

export interface NavbarUser {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  role: "student" | "admin";
  unreadNotifications: number;
}

const PUBLIC_NAV = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore Resources" },
  { href: "/campus-requests", label: "Campus Requests" },
  { href: "/services", label: "Student Services" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export function Navbar({ user }: { user?: NavbarUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [liveUnread, setLiveUnread] = React.useState<number | null>(null);
  const [signingOut, setSigningOut] = React.useState(false);

  const unreadCount = liveUnread ?? user?.unreadNotifications ?? 0;

  // Realtime unread notifications counter when logged in & configured
  React.useEffect(() => {
    if (!user?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`nav-notifs-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          setLiveUnread((c) => (c ?? user.unreadNotifications ?? 0) + 1);
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${user.id}`,
        },
        async () => {
          const { count } = await supabase
            .from("notifications")
            .select("*", { count: "exact", head: true })
            .eq("user_id", user.id)
            .eq("is_read", false);
          if (typeof count === "number") setLiveUnread(count);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, user?.unreadNotifications]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    router.push(trimmed ? `/explore?q=${encodeURIComponent(trimmed)}` : "/explore");
    setMobileOpen(false);
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      if (isSupabaseConfigured()) {
        const supabase = createClient();
        await Promise.allSettled([
          supabase.auth.signOut(),
          fetch("/api/auth/logout", { method: "POST" }),
        ]);
      }
      window.location.assign("/login");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#B9F12F]/15 bg-[#04141F]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-18 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Logo size="md" />

        {/* Desktop Pill Nav */}
        <nav aria-label="Main navigation" className="hidden items-center gap-1 rounded-full border border-white/10 bg-white/4 p-1 lg:flex">
          {PUBLIC_NAV.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "bb-focus-ring relative rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "bg-[#B9F12F]/14 text-[#B9F12F]"
                    : "text-[#F2F0E9]/80 hover:text-[#F2F0E9]"
                )}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-[#B9F12F]"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Desktop Search + Auth/User Actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          <form onSubmit={handleSearch} className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#F2F0E9]/50"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search resources..."
              aria-label="Search campus resources"
              className="bb-focus-ring h-9 w-44 rounded-full border border-white/14 bg-white/5 pl-8 pr-3 text-xs text-[#F2F0E9] placeholder:text-[#F2F0E9]/45 transition-all focus:w-56 focus:border-[#B9F12F]"
            />
          </form>

          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/requests/new"
                className={buttonVariants({ variant: "primary", size: "sm" })}
              >
                Request Resource
              </Link>
              <Link
                href="/dashboard"
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  pathname === "/dashboard" && "text-[#B9F12F]"
                )}
              >
                <LayoutDashboard className="h-4 w-4" />
                Dashboard
              </Link>

              <Link
                href="/notifications"
                aria-label={`Notifications (${unreadCount} unread)`}
                className="bb-focus-ring relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/5 text-[#F2F0E9]/85 hover:border-[#B9F12F]/50 hover:text-[#B9F12F]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B9F12F] px-1 text-[10px] font-bold text-[#04141F]">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>

              {user.role === "admin" && (
                <Link
                  href="/admin"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <Shield className="h-3.5 w-3.5 text-[#B9F12F]" />
                  Admin
                </Link>
              )}

              <Link
                href="/profile"
                className="bb-focus-ring inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/5 py-1 pl-1 pr-3 text-xs font-semibold text-[#F2F0E9] hover:border-[#B9F12F]/45"
              >
                <Avatar name={user.fullName} src={user.avatarUrl} size="sm" />
                <span className="max-w-24 truncate">{user.fullName.split(" ")[0]}</span>
              </Link>

              <Button
                variant="ghost"
                size="icon"
                aria-label="Sign out"
                onClick={handleSignOut}
                loading={signingOut}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link href="/login" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Login
              </Link>
              <Link href="/register" className={buttonVariants({ variant: "primary", size: "sm" })}>
                Sign Up
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Menu Trigger */}
        <div className="flex items-center gap-2 md:hidden">
          {user && (
            <Link
              href="/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="bb-focus-ring relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/5 text-[#F2F0E9]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B9F12F] px-1 text-[10px] font-bold text-[#04141F]">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
          )}
          <Button
            variant="secondary"
            size="icon"
            aria-label="Open navigation menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
        </div>
      </div>

      <Sheet open={mobileOpen} onClose={() => setMobileOpen(false)} title="Navigation">
        <div className="space-y-5">
          <form onSubmit={handleSearch} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F2F0E9]/50" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search textbooks, calculators..."
              className="bb-focus-ring h-10 w-full rounded-xl border border-white/14 bg-[#04141F]/80 pl-9 pr-3 text-sm text-[#F2F0E9]"
            />
          </form>

          <nav className="flex flex-col gap-1">
            {PUBLIC_NAV.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "rounded-xl px-3 py-2.5 text-sm font-semibold",
                    active
                      ? "bg-[#B9F12F]/15 text-[#B9F12F]"
                      : "text-[#F2F0E9]/85 hover:bg-white/6"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {user ? (
            <div className="space-y-1 border-t border-white/10 pt-4">
              <Link
                href="/dashboard"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#F2F0E9]/90 hover:bg-white/6"
              >
                <LayoutDashboard className="h-4 w-4 text-[#B9F12F]" />
                Dashboard
              </Link>
              <Link
                href="/my-listings"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#F2F0E9]/90 hover:bg-white/6"
              >
                <Package className="h-4 w-4 text-[#B9F12F]" />
                My Listings
              </Link>
              <Link
                href="/my-requests"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#F2F0E9]/90 hover:bg-white/6"
              >
                <Repeat className="h-4 w-4 text-[#B9F12F]" />
                My Requests & Loans
              </Link>
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#F2F0E9]/90 hover:bg-white/6"
              >
                <UserIcon className="h-4 w-4 text-[#B9F12F]" />
                Profile
              </Link>
              {user.role === "admin" && (
                <Link
                  href="/admin"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#B9F12F] hover:bg-white/6"
                >
                  <Shield className="h-4 w-4" />
                  Admin Panel
                </Link>
              )}
              <Button
                variant="danger"
                className="mt-3 w-full"
                onClick={handleSignOut}
                loading={signingOut}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className={buttonVariants({ variant: "outline", size: "md" })}
              >
                Login
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className={buttonVariants({ variant: "primary", size: "md" })}
              >
                Sign Up
              </Link>
            </div>
          )}
        </div>
      </Sheet>
    </header>
  );
}
