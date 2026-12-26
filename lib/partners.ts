import type { Partner } from "@/lib/types";

export const TRUSTED_PARTNERS: Partner[] = [
  {
    id: "arctic",
    name: "Arctic Comfort HVAC",
    category: "HVAC",
    initials: "AC",
    phone: "801-555-0142",
    website: "arcticcomfort.com",
    rating: 0,
    reviews: 0,
    discount: "10% off",
    meta: "Licensed · Insured · 24/7",
    about: "Family-owned HVAC since 2004. EPA 608 certified. All work guaranteed 12 months. 24/7 emergencies.",
    endorsement: "I've referred Arctic Comfort to over 40 clients. They show up on time, price fairly, and never upsell.",
    googlePlaceId: "demo-place-arctic",
    sampleData: true,
  },
  {
    id: "flowpro",
    name: "Flow Pro Plumbing",
    category: "Plumber",
    initials: "FP",
    phone: "801-555-0287",
    website: "flowpro.com",
    rating: 0,
    reviews: 0,
    discount: "15% off",
    meta: "Licensed · Master plumber",
    about: "Licensed master plumbers, 18 years experience. Upfront pricing.",
    endorsement: "Flow Pro is who I call when a client has a leak at 9pm.",
    googlePlaceId: "demo-place-flowpro",
    sampleData: true,
  },
  {
    id: "brightline",
    name: "Brightline Electric",
    category: "Electric",
    initials: "BE",
    phone: "801-555-0331",
    website: "brightlineelectric.com",
    rating: 0,
    reviews: 0,
    discount: "10% off",
    meta: "Licensed · Bonded",
    about: "Residential electrical, panel upgrades, EV chargers, and safety inspections.",
    endorsement: "Clean work and clear estimates. I send Brightline for every panel question.",
    googlePlaceId: "demo-place-brightline",
    sampleData: true,
  },
  {
    id: "summit",
    name: "Summit Roofing Co.",
    category: "Roofer",
    initials: "SR",
    phone: "801-555-0394",
    website: "summitroofing.com",
    rating: 0,
    reviews: 0,
    discount: "Free inspection",
    meta: "Licensed · Insured",
    about: "Roof repair, replacement, and storm inspections across the Wasatch Front.",
    endorsement: "Summit documents everything with photos before they leave.",
    googlePlaceId: "demo-place-summit",
    sampleData: true,
  },
  {
    id: "greenleaf",
    name: "Green Leaf Landscaping",
    category: "Landscaper",
    initials: "GL",
    phone: "801-555-0521",
    website: "greenleafslc.com",
    rating: 0,
    reviews: 0,
    discount: null,
    meta: "Landscaper · Irrigation",
    about: "Seasonal cleanups, sprinkler start-up and winterization, and landscape refreshes.",
    endorsement: null,
    addedByMe: true,
    googlePlaceId: null,
    sampleData: true,
    notes: "Seasonal cleanups, sprinkler start-up and winterization, and landscape refreshes.",
  },
];

export const PARTNER_CATEGORIES = ["All", "HVAC", "Plumber", "Electric", "Roofer", "Landscaper"] as const;

export const PARTNER_FORM_CATEGORIES = [
  "HVAC",
  "Plumbing",
  "Electrical",
  "Roofing",
  "Landscaping",
  "Handyman",
  "Pest Control",
  "Cleaning",
  "Painting",
  "Appliances",
  "Inspection",
  "Other",
] as const;

export function partnerInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function mapHomePartnerRow(row: Record<string, unknown>): Partner {
  const name = String(row.name ?? "");
  const category = (row.category as string) || "Other";
  return {
    id: String(row.id ?? ""),
    name,
    category,
    initials: partnerInitials(name),
    phone: (row.phone as string) || "",
    website: "",
    rating: 0,
    reviews: 0,
    discount: null,
    meta: `${category} · Added by me`,
    about: (row.notes as string) || "",
    endorsement: null,
    addedByMe: true,
    googlePlaceId: (row.google_place_id as string) || null,
    googlePlaceIdCheckedAt: (row.google_place_id_checked_at as string) || null,
    notes: (row.notes as string) || "",
  };
}

export function hydrateDemoPartners<T extends Partner>(partners: T[]): T[] {
  return partners.map((partner) => {
    const seed = TRUSTED_PARTNERS.find((item) => item.id === partner.id);
    return {
      ...partner,
      rating: 0,
      reviews: 0,
      googlePlaceId: partner.googlePlaceId ?? seed?.googlePlaceId ?? null,
      sampleData: partner.sampleData ?? Boolean(seed),
      notes: partner.notes ?? partner.about ?? seed?.notes ?? null,
    };
  });
}
