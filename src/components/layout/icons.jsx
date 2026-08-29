/**
 * Thin-line icon set shared by the sidebar and header. Every icon is a plain
 * stroked outline (no fills) so it inherits `currentColor` — callers control
 * color via className (muted green/gray only; see Sidebar.jsx active state).
 */
const BASE_PROPS = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true",
};

export function DashboardIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13" y="3.5" width="7.5" height="4.5" rx="1.5" />
      <rect x="13" y="10.5" width="7.5" height="10" rx="1.5" />
      <rect x="3.5" y="13.5" width="7.5" height="7" rx="1.5" />
    </svg>
  );
}

export function PackageIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M12 3.5 20 8v8l-8 4.5L4 16V8l8-4.5Z" />
      <path d="M4 8l8 4.5L20 8M12 12.5V21" />
    </svg>
  );
}

export function ClipboardCheckIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <rect x="5.5" y="4.5" width="13" height="16" rx="2" />
      <path d="M9 4.5V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v.5M9 13l2 2 4-4.5" />
    </svg>
  );
}

export function UsersIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <circle cx="9" cy="8" r="3.25" />
      <path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
      <path d="M15.5 5.2c1.5.4 2.5 1.7 2.5 3.1s-1 2.7-2.5 3.1M19 14.7c1.8.6 3 2.2 3 4.3" />
    </svg>
  );
}

export function TruckIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <rect x="2.5" y="7" width="11" height="9.5" rx="1.2" />
      <path d="M13.5 10h3.7L20.5 13v3.5h-7" />
      <circle cx="7" cy="18" r="1.8" />
      <circle cx="16.5" cy="18" r="1.8" />
    </svg>
  );
}

export function MapPinIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.4" />
    </svg>
  );
}

export function CreditCardIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
      <path d="M2.5 10h19M6 14.5h4" />
    </svg>
  );
}

export function BarChartIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M4 20V10M12 20V4M20 20v-7" />
      <path d="M2.5 20h19" />
    </svg>
  );
}

export function BellIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9" />
    </svg>
  );
}

export function GearIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13.5a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1h-.2a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.6v-.2a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6h.1a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.6 1h.2a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1Z" />
    </svg>
  );
}

export function BuildingIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <rect x="4.5" y="3" width="10" height="18" rx="1" />
      <path d="M14.5 8.5H19a1 1 0 0 1 1 1V21h-5.5" />
      <path d="M7.5 7h1.5M7.5 10.5h1.5M7.5 14h1.5M7.5 17.5h1.5" />
    </svg>
  );
}

export function ActivityIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M3 12h4l2.2-7 4 14 2-7H21" />
    </svg>
  );
}

export function MessageAlertIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M4 5.5h16v11H9.5L5.5 20v-3.5H4Z" />
      <path d="M12 8.5v3.2" />
      <circle cx="12" cy="14.3" r="0.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function FileTextIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M6.5 2.5h8L19 7v14.5H6.5Z" strokeLinejoin="round" />
      <path d="M14.5 2.5V7H19" />
      <path d="M9 12.5h6M9 16h6" />
    </svg>
  );
}

export function ListCheckIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M9 6h11.5M9 12h11.5M9 18h11.5" />
      <path d="m3 6 1.2 1.2L6.5 5" />
      <path d="m3 12 1.2 1.2 2.3-2.2" />
      <path d="m3 18 1.2 1.2 2.3-2.2" />
    </svg>
  );
}

export function ClockHistoryIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M4.5 9A7.5 7.5 0 1 1 5 15" />
      <path d="M4.5 4.5V9H9" />
      <path d="M12 8.5V12l2.6 1.6" />
    </svg>
  );
}

export function LeafIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M5 19c9 1 14-4 14-14C9 6 4 11 5 19Z" />
      <path d="M5 19c2.5-4.5 5.7-7.5 10.5-10" />
    </svg>
  );
}

export function RupeeIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M6 4.5h12M6 9h12M7 4.5c4 0 6.5 1.4 6.5 4.2S11 13 7 13h-.5l7 8" />
    </svg>
  );
}

export function DotsVerticalIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <circle cx="12" cy="5" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="19" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function ChevronLeftIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="m14.5 5-7 7 7 7" />
    </svg>
  );
}

export function ChevronDownIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="m5 8.5 7 7 7-7" />
    </svg>
  );
}

export function MenuIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

export function CloseIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M6 18 18 6M6 6l12 12" />
    </svg>
  );
}

export function CalendarIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M3.5 9.5h17M8 3v3.5M16 3v3.5" />
    </svg>
  );
}

export function LogoutIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M9 21H5.5A1.5 1.5 0 0 1 4 19.5v-15A1.5 1.5 0 0 1 5.5 3H9" />
      <path d="M16.5 16.5 21 12l-4.5-4.5M21 12H9" />
    </svg>
  );
}

export function CheckCircleIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.25 12.25 2.5 2.5 5-5" />
    </svg>
  );
}

export function AlertCircleIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v4.5" />
      <path d="M12 16h.01" />
    </svg>
  );
}

export function InfoCircleIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function ChatBubbleIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M4 5.5h16v11H9.5L5.5 20v-3.5H4Z" strokeLinejoin="round" />
      <path d="M8 9.5h8M8 12.5h5" />
    </svg>
  );
}

export function SendIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="m4 12 16-8-6 16-2.5-6.5L4 12Z" strokeLinejoin="round" />
    </svg>
  );
}

export function EyeIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function EyeOffIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M3 3l18 18" />
      <path d="M10.6 5.6A10.6 10.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a15.7 15.7 0 0 1-3.4 4.2M6.3 7.3C4 8.9 2.5 12 2.5 12S6 18.5 12 18.5a9.6 9.6 0 0 0 3.4-.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </svg>
  );
}

export function SparklesIcon(props) {
  return (
    <svg {...BASE_PROPS} {...props}>
      <path d="M11 3.5 12.6 8 17 9.6 12.6 11.2 11 15.7 9.4 11.2 5 9.6 9.4 8 11 3.5Z" strokeLinejoin="round" />
      <path d="M17.5 14.5 18.4 17l2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9.9-2.5Z" strokeLinejoin="round" />
    </svg>
  );
}
