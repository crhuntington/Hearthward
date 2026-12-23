export type SystemCatalogItem = {
  key: string;
  name: string;
  short: string;
  category: string;
  defaultEnabled: boolean;
};

export type TaskTemplate = {
  systemKey: string;
  title: string;
  description: string;
  season: string;
  frequency: string;
  dueInDays: number;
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

export const TASK_TEMPLATES: TaskTemplate[] = [
  { systemKey: "ac", title: "Annual AC tune-up", description: "Schedule a professional inspection before peak cooling season.", season: "Spring", frequency: "Annually", dueInDays: 40 },
  { systemKey: "ac", title: "Clean condenser coils", description: "Clear debris around the outdoor unit and gently rinse the coils.", season: "Spring", frequency: "Annually", dueInDays: 25 },
  { systemKey: "furnace", title: "Annual furnace tune-up", description: "Have a technician inspect burners, ignition, and the heat exchanger.", season: "Fall", frequency: "Annually", dueInDays: 70 },
  { systemKey: "furnace", title: "Replace furnace filter", description: "Swap the furnace filter and confirm the airflow direction.", season: "Fall", frequency: "Every 90 days", dueInDays: 12 },
  { systemKey: "filter", title: "Replace HVAC air filter", description: "Replace 20x25x1 MERV-11 filters and check both return vents.", season: "All year", frequency: "Every 90 days", dueInDays: -8 },
  { systemKey: "waterheater", title: "Flush water heater", description: "Drain sediment from the tank to improve efficiency and lifespan.", season: "Spring", frequency: "Annually", dueInDays: 35 },
  { systemKey: "waterheater", title: "Test pressure relief valve", description: "Lift the T&P valve briefly and confirm it reseats without leaking.", season: "All year", frequency: "Annually", dueInDays: 90 },
  { systemKey: "roof", title: "Inspect roof for damage", description: "Look for missing shingles, lifted flashing, and granule loss.", season: "Fall", frequency: "Annually", dueInDays: 55 },
  { systemKey: "gutters", title: "Clean gutters and downspouts", description: "Remove debris and confirm water drains away from the foundation.", season: "Fall", frequency: "Twice yearly", dueInDays: -4 },
  { systemKey: "chimney", title: "Annual chimney inspection", description: "Inspect the flue, damper, cap, and crown before heating season.", season: "Fall", frequency: "Annually", dueInDays: 48 },
  { systemKey: "chimney", title: "Chimney sweep / cleaning", description: "Remove creosote buildup and confirm the damper opens fully.", season: "Fall", frequency: "Annually", dueInDays: 62 },
  { systemKey: "sprinkler", title: "Inspect sprinkler system", description: "Check heads for blockage and test every irrigation zone.", season: "Spring", frequency: "Annually", dueInDays: 18 },
  { systemKey: "sprinkler", title: "Adjust timer for season", description: "Update watering times for current weather and local restrictions.", season: "Summer", frequency: "Every 90 days", dueInDays: 9 },
  { systemKey: "sprinkler", title: "Winterize irrigation system", description: "Blow out lines and shut off the backflow preventer before freeze.", season: "Fall", frequency: "Annually", dueInDays: 80 },
  { systemKey: "windows", title: "Inspect window caulking", description: "Check seals, tracks, and weep holes for drafts or water intrusion.", season: "Fall", frequency: "Annually", dueInDays: 44 },
  { systemKey: "smoke", title: "Test smoke detectors", description: "Press the test button on every unit and replace weak batteries.", season: "All year", frequency: "Monthly", dueInDays: 6 },
  { systemKey: "co", title: "Test CO detectors", description: "Test each carbon monoxide detector and confirm placement near sleeping areas.", season: "All year", frequency: "Monthly", dueInDays: 6 },
  { systemKey: "extinguisher", title: "Inspect fire extinguisher", description: "Confirm the gauge is in the green and the pin is intact.", season: "All year", frequency: "Monthly", dueInDays: 20 },
  { systemKey: "fridge", title: "Vacuum refrigerator coils", description: "Unplug the unit if needed and vacuum dust from condenser coils.", season: "Spring", frequency: "Every 6 months", dueInDays: 28 },
  { systemKey: "washerdryer", title: "Clean dryer vent duct", description: "Clear lint from the vent hose and exterior flap to reduce fire risk.", season: "All year", frequency: "Annually", dueInDays: 50 },
  { systemKey: "washerdryer", title: "Clean lint trap", description: "Empty the lint trap and wipe the housing.", season: "All year", frequency: "Monthly", dueInDays: 3 },
];

export function catalogByKey(key: string): SystemCatalogItem | undefined {
  return HOME_SYSTEMS.find((item) => item.key === key);
}

export function templatesForSystems(enabledKeys: string[]): TaskTemplate[] {
  const enabled = new Set(enabledKeys);
  return TASK_TEMPLATES.filter((task) => enabled.has(task.systemKey));
}
