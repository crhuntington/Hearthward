export type SystemCatalogItem = {
  key: string;
  name: string;
  short: string;
  category: string;
  defaultEnabled: boolean;
  onboarding?: boolean;
  onboardingGroup?: string;
};

export type TaskTemplate = {
  systemKey: string;
  title: string;
  description: string;
  season: string;
  frequency: string;
  dueInDays: number;
  diyOrPro: "DIY" | "Pro";
  frequencyDays: number;
  reminderLeadDays: number;
};

export const HOME_SYSTEMS: SystemCatalogItem[] = [
  { key: "ac", name: "Air Conditioning", short: "AC", category: "HVAC & Climate", defaultEnabled: true },
  { key: "furnace", name: "Furnace", short: "FN", category: "HVAC & Climate", defaultEnabled: true },
  { key: "filter", name: "Air Filters", short: "AF", category: "HVAC & Climate", defaultEnabled: true },
  { key: "waterheater", name: "Water Heater", short: "WH", category: "Water & Plumbing", defaultEnabled: true },
  { key: "roof", name: "Roof", short: "RF", category: "Structure & Exterior", defaultEnabled: true },
  { key: "gutters", name: "Gutters", short: "GT", category: "Structure & Exterior", defaultEnabled: true },
  { key: "chimney", name: "Chimney & Fireplace", short: "CH", category: "Structure & Exterior", defaultEnabled: false },
  { key: "sprinkler", name: "Sprinkler & Irrigation", short: "SP", category: "Structure & Exterior", defaultEnabled: false },
  { key: "windows", name: "Windows", short: "WN", category: "Structure & Exterior", defaultEnabled: true },
  { key: "smoke", name: "Smoke Detectors", short: "SD", category: "Home Safety", defaultEnabled: true },
  { key: "co", name: "CO Detectors", short: "CO", category: "Home Safety", defaultEnabled: true },
  { key: "extinguisher", name: "Fire Extinguisher", short: "FE", category: "Home Safety", defaultEnabled: true },
  { key: "fridge", name: "Refrigerator", short: "RG", category: "Appliances", defaultEnabled: true },
  { key: "washerdryer", name: "Washer / Dryer", short: "WD", category: "Appliances", defaultEnabled: true },
  { key: "heatpump", name: "Heat pump", short: "HP", category: "HVAC & Climate", defaultEnabled: false, onboarding: true, onboardingGroup: "Heating & Cooling" },
  { key: "minisplit", name: "Mini-split", short: "MS", category: "HVAC & Climate", defaultEnabled: false, onboarding: true, onboardingGroup: "Heating & Cooling" },
  { key: "swamp", name: "Swamp cooler", short: "SW", category: "HVAC & Climate", defaultEnabled: false, onboarding: true, onboardingGroup: "Heating & Cooling" },
  { key: "tankless", name: "Tankless water heater", short: "TL", category: "Water & Plumbing", defaultEnabled: false, onboarding: true, onboardingGroup: "Water & Plumbing" },
  { key: "softener", name: "Water softener", short: "WS", category: "Water & Plumbing", defaultEnabled: false, onboarding: true, onboardingGroup: "Water & Plumbing" },
  { key: "sump", name: "Sump pump", short: "SU", category: "Water & Plumbing", defaultEnabled: false, onboarding: true, onboardingGroup: "Water & Plumbing" },
  { key: "well", name: "Well", short: "WL", category: "Water & Plumbing", defaultEnabled: false, onboarding: true, onboardingGroup: "Water & Plumbing" },
  { key: "deck", name: "Deck", short: "DK", category: "Structure & Exterior", defaultEnabled: false, onboarding: true, onboardingGroup: "Exterior & Structure" },
  { key: "pool", name: "Pool / hot tub", short: "PL", category: "Structure & Exterior", defaultEnabled: false, onboarding: true, onboardingGroup: "Exterior & Structure" },
  { key: "radon", name: "Radon system", short: "RD", category: "Home Safety", defaultEnabled: false, onboarding: true, onboardingGroup: "Safety & Air" },
];

export const SYSTEM_CATEGORIES = [
  "HVAC & Climate",
  "Water & Plumbing",
  "Structure & Exterior",
  "Home Safety",
  "Appliances",
] as const;

export const APPLIANCE_CATEGORIES = [
  "HVAC & Climate",
  "Water & Plumbing",
  "Structure & Exterior",
  "Home Safety",
  "Appliances",
  "Outdoor & Landscaping",
  "Electrical",
  "Other",
] as const;

export const ONBOARDING_SYSTEM_GROUPS: { group: string; items: { key: string; name: string; mapsTo: string[] }[] }[] = [
  {
    group: "Heating & Cooling",
    items: [
      { key: "furnace", name: "Furnace", mapsTo: ["furnace"] },
      { key: "ac", name: "Central A/C", mapsTo: ["ac"] },
      { key: "heatpump", name: "Heat pump", mapsTo: ["heatpump"] },
      { key: "minisplit", name: "Mini-split", mapsTo: ["minisplit"] },
      { key: "swamp", name: "Swamp cooler", mapsTo: ["swamp"] },
    ],
  },
  {
    group: "Water & Plumbing",
    items: [
      { key: "waterheater", name: "Water heater", mapsTo: ["waterheater"] },
      { key: "tankless", name: "Tankless water heater", mapsTo: ["tankless"] },
      { key: "softener", name: "Water softener", mapsTo: ["softener"] },
      { key: "sump", name: "Sump pump", mapsTo: ["sump"] },
      { key: "well", name: "Well", mapsTo: ["well"] },
    ],
  },
  {
    group: "Exterior & Structure",
    items: [
      { key: "roof", name: "Roof", mapsTo: ["roof"] },
      { key: "gutters", name: "Gutters", mapsTo: ["gutters"] },
      { key: "deck", name: "Deck", mapsTo: ["deck"] },
      { key: "pool", name: "Pool / hot tub", mapsTo: ["pool"] },
      { key: "sprinkler", name: "Sprinkler", mapsTo: ["sprinkler"] },
    ],
  },
  {
    group: "Safety & Air",
    items: [
      { key: "chimney", name: "Chimney", mapsTo: ["chimney"] },
      { key: "extinguisher", name: "Fire extinguisher", mapsTo: ["extinguisher"] },
      { key: "radon", name: "Radon system", mapsTo: ["radon"] },
      { key: "washerdryer", name: "Washer / Dryer", mapsTo: ["washerdryer"] },
    ],
  },
];

export const BACKGROUND_CORE_KEYS = ["filter", "windows", "smoke", "co", "fridge"];

function t(
  systemKey: string,
  title: string,
  description: string,
  season: string,
  frequency: string,
  dueInDays: number,
  diyOrPro: "DIY" | "Pro",
  frequencyDays: number,
  reminderLeadDays: number,
): TaskTemplate {
  return { systemKey, title, description, season, frequency, dueInDays, diyOrPro, frequencyDays, reminderLeadDays };
}

export const TASK_TEMPLATES: TaskTemplate[] = [
  t("ac", "Annual AC tune-up", "Schedule a professional inspection before peak cooling season.", "Spring", "Annually", 40, "Pro", 365, 30),
  t("ac", "Clean or replace air filter", "Swap the AC filter and confirm airflow direction.", "All year", "Every 90 days", 12, "DIY", 90, 7),
  t("ac", "Clean condenser coils", "Clear debris around the outdoor unit and gently rinse the coils.", "Spring", "Annually", 25, "DIY", 365, 30),
  t("ac", "Check refrigerant levels", "Have a technician confirm refrigerant charge and look for leaks.", "Spring", "Annually", 48, "Pro", 365, 30),
  t("furnace", "Replace furnace filter", "Swap the furnace filter and confirm the airflow direction.", "Fall", "Every 90 days", 12, "DIY", 90, 7),
  t("furnace", "Annual furnace tune-up", "Have a technician inspect burners, ignition, and the heat exchanger.", "Fall", "Annually", 70, "Pro", 365, 30),
  t("furnace", "Inspect heat exchanger", "Look for cracks, rust, or soot that could signal a failing heat exchanger.", "Fall", "Annually", 74, "Pro", 365, 30),
  t("furnace", "Test carbon monoxide levels", "Confirm CO detectors work and check around the furnace closet.", "Fall", "Annually", 68, "DIY", 365, 30),
  t("filter", "Replace air filter", "Replace 20x25x1 MERV-11 filters and check both return vents.", "All year", "Every 90 days", -8, "DIY", 90, 7),
  t("filter", "Check filter rating (MERV)", "Confirm the installed filter matches the HVAC system's recommended MERV rating.", "All year", "Annually", 90, "DIY", 365, 30),
  t("waterheater", "Flush sediment from tank", "Drain sediment from the tank to improve efficiency and lifespan.", "Spring", "Annually", 35, "DIY", 365, 30),
  t("waterheater", "Test pressure relief valve", "Lift the T&P valve briefly and confirm it reseats without leaking.", "All year", "Annually", 90, "DIY", 365, 30),
  t("waterheater", "Inspect anode rod", "Have a plumber inspect or replace the anode rod to slow tank corrosion.", "Spring", "Annually", 110, "Pro", 365, 30),
  t("waterheater", "Check for leaks around fittings", "Look for drips, corrosion, or moisture at supply lines and the drain valve.", "All year", "Annually", 22, "DIY", 365, 7),
  t("roof", "Inspect roof for damage", "Look for missing shingles, lifted flashing, and granule loss.", "Fall", "Annually", 55, "Pro", 365, 30),
  t("roof", "Professional roof inspection", "Schedule a roofer to inspect the roof, flashing, and attic ventilation.", "Fall", "Custom days", 200, "Pro", 730, 30),
  t("roof", "Check flashing and seals", "Inspect chimney, vent, and valley flashing for gaps or lifted edges.", "Fall", "Annually", 58, "Pro", 365, 30),
  t("roof", "Remove debris from roof", "Clear leaves and branches so water can drain freely.", "Fall", "Annually", 18, "DIY", 365, 30),
  t("gutters", "Clean gutters and downspouts", "Remove debris and confirm water drains away from the foundation.", "Fall", "Annually", -4, "DIY", 365, 14),
  t("gutters", "Check for sagging or damage", "Look for loose hangers, separated seams, and standing water.", "Fall", "Annually", 16, "DIY", 365, 14),
  t("gutters", "Inspect downspout drainage", "Confirm downspouts discharge at least 4 feet from the foundation.", "Spring", "Annually", 28, "DIY", 365, 30),
  t("windows", "Inspect caulking and seals", "Check seals, tracks, and weep holes for drafts or water intrusion.", "Fall", "Annually", 44, "DIY", 365, 30),
  t("windows", "Re-caulk as needed", "Replace cracked exterior caulk around frames before winter.", "Fall", "Annually", 50, "DIY", 365, 30),
  t("windows", "Clean window tracks and weep holes", "Vacuum tracks and clear weep holes so condensation can drain.", "Spring", "Annually", 20, "DIY", 365, 14),
  t("windows", "Check for fogged or failed seals", "Look for moisture between panes that signals a failed insulated glass seal.", "All year", "Annually", 80, "DIY", 365, 30),
  t("smoke", "Test smoke detector", "Press the test button on every unit and replace weak batteries.", "All year", "Every 30 days", 6, "DIY", 30, 3),
  t("smoke", "Replace batteries", "Install fresh batteries in every smoke detector.", "All year", "Annually", 40, "DIY", 365, 7),
  t("smoke", "Replace entire unit", "Replace smoke detectors that are 10 years old or fail a test.", "All year", "Custom days", 400, "DIY", 3650, 30),
  t("smoke", "Vacuum detector vents", "Gently vacuum dust from detector vents so sensors stay responsive.", "All year", "Annually", 36, "DIY", 365, 30),
  t("co", "Test CO detector", "Test each carbon monoxide detector and confirm placement near sleeping areas.", "All year", "Every 30 days", 6, "DIY", 30, 3),
  t("co", "Replace batteries", "Install fresh batteries in every CO detector.", "All year", "Annually", 40, "DIY", 365, 7),
  t("co", "Replace entire unit", "Replace CO detectors at the end of the manufacturer's listed lifespan.", "All year", "Custom days", 420, "DIY", 2555, 30),
  t("extinguisher", "Visual inspection", "Confirm the gauge is in the green and the pin is intact.", "All year", "Every 30 days", 20, "DIY", 30, 3),
  t("extinguisher", "Annual professional inspection", "Have a certified tech inspect, tag, and recharge if needed.", "All year", "Annually", 60, "Pro", 365, 30),
  t("extinguisher", "Hydrostatic test or replace", "Schedule hydrostatic testing or replace the extinguisher when due.", "All year", "Custom days", 500, "Pro", 3650, 30),
  t("fridge", "Vacuum condenser coils", "Unplug the unit if needed and vacuum dust from condenser coils.", "Spring", "Annually", 28, "DIY", 365, 14),
  t("fridge", "Replace water filter", "Swap the refrigerator water filter and flush a few gallons.", "All year", "Annually", 14, "DIY", 365, 7),
  t("fridge", "Clean door gaskets", "Wipe door gaskets and confirm they seal tightly all the way around.", "All year", "Annually", 32, "DIY", 365, 14),
  t("fridge", "Inspect and level unit", "Confirm the fridge is level and the doors close without help.", "All year", "Annually", 70, "DIY", 365, 30),
  t("washerdryer", "Clean lint trap", "Empty the lint trap and wipe the housing.", "All year", "Every 30 days", 3, "DIY", 30, 3),
  t("washerdryer", "Clean dryer vent duct", "Clear lint from the vent hose and exterior flap to reduce fire risk.", "All year", "Annually", 50, "Pro", 365, 30),
  t("washerdryer", "Run washer cleaning cycle", "Run a hot cleaning cycle with washer cleaner or vinegar.", "All year", "Every 30 days", 8, "DIY", 30, 3),
  t("washerdryer", "Inspect washer hoses for cracks", "Check fill hoses for bulges, cracks, or corrosion at the fittings.", "All year", "Annually", 24, "DIY", 365, 14),
  t("chimney", "Annual chimney inspection", "Inspect the flue, damper, cap, and crown before heating season.", "Fall", "Annually", 48, "Pro", 365, 30),
  t("chimney", "Chimney sweep / cleaning", "Remove creosote buildup and confirm the damper opens fully.", "Fall", "Annually", 62, "Pro", 365, 30),
  t("chimney", "Check damper opens & closes fully", "Operate the damper and confirm it seals when closed.", "Fall", "Annually", 46, "DIY", 365, 30),
  t("chimney", "Inspect chimney cap & crown", "Look for cracks, missing mortar, or a damaged rain cap.", "Fall", "Annually", 52, "DIY", 365, 30),
  t("sprinkler", "Spring startup & head inspection", "Turn the system on, check heads for blockage, and repair leaks.", "Spring", "Annually", 18, "DIY", 365, 30),
  t("sprinkler", "Test all zones & adjust coverage", "Run every irrigation zone and aim heads away from pavement.", "Summer", "Every 90 days", 9, "DIY", 90, 14),
  t("sprinkler", "Adjust timer for season", "Update watering times for current weather and local restrictions.", "Summer", "Every 90 days", 11, "DIY", 90, 14),
  t("sprinkler", "Winterize / blow out system", "Blow out lines and shut off the backflow preventer before freeze.", "Fall", "Annually", 80, "Pro", 365, 30),
];

export const EXTRA_TASK_TEMPLATES: TaskTemplate[] = [
  t("heatpump", "Annual heat pump tune-up", "Have a technician inspect coils, refrigerant, and reversing valve.", "Spring", "Annually", 42, "Pro", 365, 30),
  t("heatpump", "Clean heat pump filter", "Replace or wash the indoor filter and clear debris from the outdoor unit.", "All year", "Every 90 days", 14, "DIY", 90, 7),
  t("minisplit", "Clean mini-split filters", "Wash the indoor unit filters and wipe the intake.", "All year", "Every 90 days", 10, "DIY", 90, 7),
  t("minisplit", "Annual mini-split service", "Have a technician clean coils and check refrigerant.", "Spring", "Annually", 44, "Pro", 365, 30),
  t("swamp", "Replace swamp cooler pads", "Install fresh cooler pads before cooling season.", "Spring", "Annually", 30, "DIY", 365, 14),
  t("swamp", "Clean swamp cooler reservoir", "Drain, scrub, and refill the reservoir.", "Summer", "Every 90 days", 16, "DIY", 90, 7),
  t("swamp", "Winterize swamp cooler", "Shut off water, drain lines, and cover the unit.", "Fall", "Annually", 78, "DIY", 365, 14),
  t("tankless", "Flush tankless water heater", "Descale the heat exchanger with a flush kit.", "Spring", "Annually", 38, "DIY", 365, 14),
  t("softener", "Refill water softener salt", "Check the brine tank and add salt as needed.", "All year", "Every 60 days", 15, "DIY", 60, 7),
  t("softener", "Clean brine tank", "Empty and rinse the brine tank to prevent salt mushing.", "Spring", "Annually", 88, "DIY", 365, 14),
  t("sump", "Test sump pump", "Pour water into the pit and confirm the pump starts and discharges.", "Spring", "Every 90 days", 12, "DIY", 90, 7),
  t("well", "Test well water", "Collect a sample and test for bacteria and nitrates.", "Spring", "Annually", 50, "Pro", 365, 30),
  t("deck", "Inspect deck boards and railings", "Look for loose boards, popped fasteners, and wobbly rails.", "Spring", "Annually", 26, "DIY", 365, 14),
  t("pool", "Test pool water chemistry", "Check chlorine, pH, and alkalinity and adjust as needed.", "Summer", "Every 30 days", 4, "DIY", 30, 3),
  t("pool", "Empty skimmer baskets", "Clear leaves and debris from skimmer and pump baskets.", "Summer", "Every 30 days", 5, "DIY", 30, 3),
  t("pool", "Backwash or clean filter", "Backwash the sand filter or rinse cartridges.", "Summer", "Every 90 days", 18, "DIY", 90, 7),
  t("pool", "Seasonal pool opening or closing", "Open or close the pool with covers, chemicals, and equipment checks.", "Spring", "Annually", 34, "Pro", 365, 14),
  t("radon", "Check radon fan operation", "Confirm the radon fan is running and the manometer shows suction.", "All year", "Every 90 days", 9, "DIY", 90, 7),
];

export const ALL_TASK_TEMPLATES: TaskTemplate[] = [...TASK_TEMPLATES, ...EXTRA_TASK_TEMPLATES];

export function catalogByKey(key: string): SystemCatalogItem | undefined {
  return HOME_SYSTEMS.find((item) => item.key === key);
}

export function templatesForSystems(enabledKeys: string[]): TaskTemplate[] {
  const enabled = new Set(enabledKeys);
  return ALL_TASK_TEMPLATES.filter((task) => enabled.has(task.systemKey));
}

export function defaultTemplatesForSystem(systemKey: string): TaskTemplate[] {
  return ALL_TASK_TEMPLATES.filter((task) => task.systemKey === systemKey);
}

export function onboardingEnabledKeys(selected: string[]): string[] {
  const keys = new Set<string>(BACKGROUND_CORE_KEYS);
  for (const group of ONBOARDING_SYSTEM_GROUPS) {
    for (const item of group.items) {
      if (selected.includes(item.key)) {
        keys.add(item.key);
        item.mapsTo.forEach((mapped) => keys.add(mapped));
      }
    }
  }
  return [...keys];
}

export function onboardingTaskCount(selected: string[]): number {
  return templatesForSystems(onboardingEnabledKeys(selected)).length;
}

export const FREQUENCY_OPTIONS = [
  { value: "30", label: "30 days", days: 30 },
  { value: "60", label: "60 days", days: 60 },
  { value: "90", label: "90 days", days: 90 },
  { value: "182", label: "Every 6 months", days: 182 },
  { value: "365", label: "Annually", days: 365 },
  { value: "custom", label: "Custom days", days: 0 },
] as const;

export const REMINDER_OPTIONS = [
  { value: 0, label: "On due date" },
  { value: 3, label: "3 days before" },
  { value: 7, label: "7 days before" },
  { value: 14, label: "14 days before" },
  { value: 30, label: "30 days before" },
] as const;

export function frequencyLabel(days: number, custom = false): string {
  if (custom) return `Every ${days} days`;
  if (days === 30) return "Every 30 days";
  if (days === 60) return "Every 60 days";
  if (days === 90) return "Every 90 days";
  if (days === 182) return "Every 6 months";
  if (days === 365) return "Annually";
  return `Every ${days} days`;
}

export function frequencySelectValue(days: number | null | undefined, frequency: string | null | undefined): string {
  if (days === 30 || days === 60 || days === 90 || days === 182 || days === 365) return String(days);
  const value = (frequency ?? "").toLowerCase();
  if (value.includes("6 month")) return "182";
  if (value.includes("30") || value.includes("month")) return "30";
  if (value.includes("60")) return "60";
  if (value.includes("90")) return "90";
  if (value.includes("year") || value.includes("annual")) return "365";
  return "custom";
}
