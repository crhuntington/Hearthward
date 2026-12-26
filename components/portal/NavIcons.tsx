import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      {children}
    </svg>
  );
}

export function PortalNavIcon({ id }: { id: string }) {
  switch (id) {
    case "today":
      return (
        <Icon>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </Icon>
      );
    case "clients":
    case "users":
      return (
        <Icon>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 20v-1.5A4.5 4.5 0 0 1 7.5 14h3A4.5 4.5 0 0 1 15 18.5V20" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M21 20v-1a3.5 3.5 0 0 0-3-3.45" />
        </Icon>
      );
    case "tips":
      return (
        <Icon>
          <path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6" />
          <path d="M9 17v1a3 3 0 0 0 6 0v-1" />
        </Icon>
      );
    case "messages":
    case "support":
      return (
        <Icon>
          <path d="M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
        </Icon>
      );
    case "dashboard":
      return (
        <Icon>
          <rect x="3" y="3" width="8" height="8" rx="1.5" />
          <rect x="13" y="3" width="8" height="5" rx="1.5" />
          <rect x="13" y="10" width="8" height="11" rx="1.5" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" />
        </Icon>
      );
    case "inquiries":
      return (
        <Icon>
          <path d="M4 5h16v11H8l-4 3V5z" />
          <path d="M8 9h8M8 12h5" />
        </Icon>
      );
    case "customers":
      return (
        <Icon>
          <rect x="4" y="4" width="16" height="16" rx="2" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </Icon>
      );
    case "billing":
      return (
        <Icon>
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M3 10h18M7 15h4" />
        </Icon>
      );
    case "settings":
      return (
        <Icon>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v2.2M12 18.8V21M4.9 6.5l1.6 1.6M17.5 15.9l1.6 1.6M3 12h2.2M18.8 12H21M4.9 17.5l1.6-1.6M17.5 8.1l1.6-1.6" />
        </Icon>
      );
    case "partners":
      return (
        <Icon>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 20v-1.5A4.5 4.5 0 0 1 7.5 14h3A4.5 4.5 0 0 1 15 18.5V20" />
        </Icon>
      );
    case "profile":
      return (
        <Icon>
          <circle cx="12" cy="8" r="4" />
          <path d="M6 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2" />
        </Icon>
      );
    default:
      return (
        <Icon>
          <circle cx="12" cy="12" r="8" />
        </Icon>
      );
  }
}

export function MoreNavIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}
