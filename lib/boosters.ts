export type Booster = {
  id: string;
  rank: number;
  name: string;
  category: "exterior" | "kitchen" | "bath" | "energy" | "interior";
  roi: string;
  cost: number;
  valueAdded: number;
  detail: string;
};

export const BOOSTERS: Booster[] = [
  {
    id: "garage",
    rank: 1,
    name: "Garage door replacement",
    category: "exterior",
    roi: "~194% ROI",
    cost: 4500,
    valueAdded: 8730,
    detail:
      "The highest-ROI project nationally, year after year. A new insulated steel door improves curb appeal, energy efficiency, and security at a relatively low cost.",
  },
  {
    id: "kitchen",
    rank: 2,
    name: "Minor kitchen refresh",
    category: "kitchen",
    roi: "~113% ROI",
    cost: 28000,
    valueAdded: 31640,
    detail:
      "Cabinet refacing, new countertops, and updated hardware return more than full remodels at a fraction of the cost.",
  },
  {
    id: "door",
    rank: 3,
    name: "Steel entry door replacement",
    category: "exterior",
    roi: "~101% ROI",
    cost: 2400,
    valueAdded: 2424,
    detail: "Your front door is your home's handshake. A new steel door improves security, energy efficiency, and curb appeal.",
  },
  {
    id: "bath",
    rank: 4,
    name: "Mid-range bathroom remodel",
    category: "bath",
    roi: "~80% ROI",
    cost: 26000,
    valueAdded: 20800,
    detail: "A clean remodel with updated fixtures, a double vanity, walk-in shower, and fresh tile improves buyer perception and daily livability.",
  },
  {
    id: "windows",
    rank: 5,
    name: "Energy-efficient windows",
    category: "energy",
    roi: "~68% ROI",
    cost: 22000,
    valueAdded: 14960,
    detail: "New double-pane vinyl windows lower utility bills, reduce drafts, and signal a well-maintained home.",
  },
  {
    id: "stone",
    rank: 6,
    name: "Manufactured stone veneer",
    category: "exterior",
    roi: "~153% ROI",
    cost: 11000,
    valueAdded: 16830,
    detail: "Adding stone veneer to the front of your home creates an upscale look that improves curb appeal.",
  },
  {
    id: "deck",
    rank: 7,
    name: "Deck or patio addition",
    category: "exterior",
    roi: "~67% ROI",
    cost: 18000,
    valueAdded: 12060,
    detail: "A well-built deck or patio expands usable square footage and gives buyers a reason to pay more.",
  },
  {
    id: "siding",
    rank: 8,
    name: "Vinyl siding replacement",
    category: "exterior",
    roi: "~80% ROI",
    cost: 20000,
    valueAdded: 16000,
    detail: "Replacing worn siding instantly refreshes the exterior and reassures buyers the home has been maintained.",
  },
  {
    id: "basement",
    rank: 9,
    name: "Basement finishing",
    category: "interior",
    roi: "~71% ROI",
    cost: 52000,
    valueAdded: 36920,
    detail: "Finishing an unfinished basement converts unused storage into livable square footage.",
  },
  {
    id: "paint",
    rank: 10,
    name: "Fresh exterior paint",
    category: "exterior",
    roi: "~55% ROI",
    cost: 4500,
    valueAdded: 2475,
    detail: "Paint is the cheapest upgrade with the highest visual payoff before listing.",
  },
];
