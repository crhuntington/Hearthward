"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const HOMEOWNER_ITEMS = [
  { href: "/dashboard", label: "Home", icon: HomeIcon },
  { href: "/dashboard/tasks", label: "Tasks", icon: TasksIcon },
  { href: "/dashboard/systems", label: "Systems", icon: SystemsIcon },
  { href: "/dashboard/history", label: "History", icon: HistoryIcon },
  { href: "/dashboard/settings", label: "Profile", icon: ProfileIcon },
];

const AGENT_ITEMS = [
  { href: "/agent", label: "Clients", icon: HomeIcon },
  { href: "/agent/settings", label: "Profile", icon: ProfileIcon },
];

export function BottomNav({ variant }: { variant: "homeowner" | "agent" }) {
  const pathname = usePathname();
  const items = variant === "agent" ? AGENT_ITEMS : HOMEOWNER_ITEMS;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-black/10 bg-offwhite/95 pb-[env(safe-area-inset-bottom,0px)] backdrop-blur">
      <div className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex min-h-11 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-medium ${
                active ? "text-terracotta" : "text-[#8C8478]"
              }`}
            >
              {active ? <span className="absolute top-0 h-[3px] w-6 rounded-b bg-terracotta" /> : null}
              <Icon />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function HomeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M5 12H3l9-9 9 9h-2M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  );
}
function TasksIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}
function SystemsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7 10h3V7L6.5 3.5a6 6 0 0 1 8 8l6 6a2 2 0 0 1-3 3l-6-6a6 6 0 0 1-8-8L7 10" />
    </svg>
  );
}
function HistoryIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5M12 7v5l3 2" />
    </svg>
  );
}
function ProfileIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="8" r="4" />
      <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
    </svg>
  );
}
