export const TIP_SOURCES = {
  saver: ['U.S. Department of Energy: Energy Saver guide', 'https://www.energy.gov/sites/default/files/2022-08/energy-saver-guide-2022.pdf'],
  heat: ['U.S. Department of Energy: Home Heating and Cooling', 'https://www.energy.gov/sites/default/files/2021-08/ES-HomeHeatingandCooling_081221.pdf'],
  storm: ['U.S. Department of Energy: Storm windows', 'https://www.energy.gov/sites/prod/files/2015/10/f27/Window_Attachments-Webinar-Oct_28_2015_PNNL-SA-114072.pdf'],
  heat68: ['U.S. Department of Energy: Guide to Home Heating and Cooling', 'https://www.energy.gov/sites/prod/files/guide_to_home_heating_cooling.pdf'],
  cool: ['U.S. Department of Energy: Home Cooling 101', 'https://www.energy.gov/sites/prod/files/HomeCooling101-final.pdf'],
  esMaint: ['ENERGY STAR: Maintenance checklist', 'https://www.energystar.gov/saveathome/heating-cooling/maintenance-checklist'],
  esGuide: ['ENERGY STAR: Guide to Heating and Cooling', 'https://www.energystar.gov/sites/default/files/asset/document/HeatingCoolingGuide%20FINAL_9-4-09_0.pdf'],
  water: ['U.S. Department of Energy: Water Heating', 'https://www1.eere.energy.gov/buildings/publications/pdfs/building_america/26465.pdf'],
  scald: ['Consumer Product Safety Commission: Tap Water Scalds', 'https://www.cpsc.gov/s3fs-public/5098.pdf'],
  nrca: ['National Roofing Contractors Association', 'https://www.nrca.net/roofingguidelines/pdf?id=177676&k=2154502'],
  fema: ['FEMA: Winterizing your home', 'https://www.fema.gov/sites/default/files/documents/fema_dr-4749-il-winterizing-your-home.pdf'],
  smoke: ['National Fire Protection Association: Smoke alarms', 'https://www.nfpa.org/education-and-research/home-fire-safety/smoke-alarms'],
  usfa: ['U.S. Fire Administration: Smoke alarms', 'https://www.usfa.fema.gov/prevention/home-fires/prepare-for-fire/smoke-alarms/'],
  sounds: ['National Fire Protection Association: Learn the sounds', 'https://content.nfpa.org/-/media/Project/Storefront/Catalog/Files/Fire-Prevention-Week/2024/FPW24-Learn-the-Sounds.pdf'],
  co: ['Consumer Product Safety Commission: Carbon monoxide', 'https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Carbon-Monoxide-Information-Center'],
  ext: ['National Fire Protection Association: Fire extinguishers', 'https://nfpa92.nfpa.org/Public-Education/Staying-safe/Safety-equipment/Fire-extinguishers'],
  extck: ['OSHA: Extinguisher checklist', 'https://www.osha.gov/etools/evacuation-plans-procedures/emergency-standards/portable-extinguishers/placement'],
  fridge: ['ENERGY STAR: Refrigerators', 'https://www.energystar.gov/products/refrigerators'],
  fridgeB: ['ENERGY STAR: Appliance tips', 'https://www.energystar.gov/sites/default/files/tools/ENERGY%20STAR%20Appliances%20Brochure_508.pdf'],
  kitchen: ['U.S. Department of Energy: Kitchen appliances', 'https://www.energy.gov/energysaver/appliances-and-electronics/kitchen-appliances'],
  laundry: ['ENERGY STAR: Low- to no-cost tips', 'https://www.energystar.gov/products/recent_program_updates/low-no-cost-tips'],
  dryer: ['U.S. Fire Administration: Dryer fire safety', 'https://www.usfa.fema.gov/downloads/pdf/publications/clothes_dryer_fire_safety_flyer.pdf'],
  dryerN: ['National Fire Protection Association: Dryer safety', 'https://www.nfpa.org/-/media/project/storefront/catalog/files/safety-tip-sheets/dryersafetytips.pdf?rev=8af04b5662ec41ebaed95e6064888f71'],
  wood: ['EPA: Best wood-burning practices', 'https://www.epa.gov/burnwise/best-wood-burning-practices'],
  csia: ['Chimney Safety Institute of America', 'https://web.csia.org/news/newsarticledisplay.aspx?ArticleID=23'],
  turf: ['Utah State University Extension: Basic turfgrass care', 'https://extension.usu.edu/yardandgarden/research/basic-turfgrass-care'],
  turfF: ['Utah State University Extension: Fall lawn care', 'https://extension.usu.edu/answers/articles/how-do-i-take-care-of-my-lawn-in-utah-in-the-fall'],
  ws: ['EPA WaterSense: Home maintenance', 'https://www.epa.gov/watersense/home-maintenance'],
  wsT: ['EPA WaterSense: Outdoor facts and tips', 'https://www.epa.gov/sites/default/files/2021-06/documents/ws-labeled-irrigation-products_facts-and_outdoor-tips.pdf'],
} as const;

export type TipSourceKey = keyof typeof TIP_SOURCES;

export const TP_M = 'Save money';
export const TP_L = 'Make it last';
export const TP_F = 'Stay safe';
export const TP_W = 'Watering';
export const TP_O = 'Mowing';

export const TIPS_FOOTER =
  "General tips. If your owner's manual says something different, follow the manual.";
export const TIPS_LEARN_MORE = 'Learn more:';

export const TIPS_QUERY_PARAM = 'tips';
export const TIPS_OPEN_EVENT = 'toft:open-system-tips';

export const BUILT_IN_TIP_SYSTEM_KEYS = [
  'furnace',
  'ac',
  'filter',
  'waterheater',
  'roof',
  'gutters',
  'windows',
  'smoke',
  'co',
  'extinguisher',
  'fridge',
  'washerdryer',
  'chimney',
  'sprinkler',
] as const;

export type BuiltInTipSystemKey = (typeof BUILT_IN_TIP_SYSTEM_KEYS)[number];

export type SystemTip = {
  title: string;
  body: string;
};

export type SystemTipGroup = {
  heading: string;
  tips: SystemTip[];
};

export type SystemTipsContent = {
  groups: SystemTipGroup[];
  sources: TipSourceKey[];
};

export const SYSTEM_TIPS: Record<BuiltInTipSystemKey, SystemTipsContent> = {
  furnace: {
    groups: [
      {
        heading: TP_M,
        tips: [
          {
            title: "Set it to 68°F while you're awake",
            body: 'Go lower while you sleep or are out. Turning it down 7 to 10 degrees for 8 hours a day can save up to 10% a year on heating and cooling.',
          },
          {
            title: 'Small changes count',
            body: 'Each degree you turn it down for 8 hours saves about 1% on your heating bill.',
          },
          {
            title: 'Have a heat pump?',
            body: 'Big changes can cost you more. Only use a schedule with a thermostat made for heat pumps.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Check the filter every month in winter',
            body: 'Change it when it looks dirty, and at least every 3 months.',
          },
          {
            title: 'Book a tune-up in the fall',
            body: 'Regular maintenance can cut heating and cooling costs by 10% or more and helps the system last.',
          },
        ],
      },
      {
        heading: TP_F,
        tips: [
          {
            title: 'Keep a carbon monoxide alarm near bedrooms',
            body: "Any furnace that burns fuel can make carbon monoxide, which you can't see or smell.",
          },
        ],
      },
    ],
    sources: ['heat68', 'saver', 'heat', 'esGuide', 'co'],
  },
  ac: {
    groups: [
      {
        heading: TP_M,
        tips: [
          {
            title: "Set it as high as you're comfortable with",
            body: "Raise it a few more degrees when you're away, but leave the system on so moisture doesn't build up.",
          },
          {
            title: 'Change the filter',
            body: 'A clean filter can cut the energy your air conditioner uses by 5% to 15%.',
          },
          {
            title: 'Close blinds on sunny windows',
            body: 'Cover south- and west-facing windows during the day to keep heat out.',
          },
          {
            title: 'Seal leaky ducts',
            body: 'Leaks through ducts can account for about 30% of the energy a cooling system uses.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Keep the outdoor unit clean',
            body: "Clear away leaves, grass and dirt so it doesn't overheat.",
          },
          {
            title: 'Book a check-up in spring',
            body: 'Ask them to clean the coils and check the refrigerant. Dirty coils make it run longer and wear out sooner.',
          },
          {
            title: 'Check the drain',
            body: 'A clogged drain line can cause water damage inside the house.',
          },
        ],
      },
    ],
    sources: ['heat', 'cool', 'esMaint', 'saver'],
  },
  filter: {
    groups: [
      {
        heading: TP_M,
        tips: [
          {
            title: 'A clean filter pays for itself',
            body: "It can cut your air conditioner's energy use by 5% to 15%.",
          },
          {
            title: 'Look at it every month',
            body: 'Check most often in winter and summer, when the system works hardest.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Change it at least every 3 months',
            body: 'Sooner if it looks dirty. Dirt is a top cause of heating and cooling breakdowns.',
          },
          {
            title: 'Buy the exact size',
            body: "The size is printed on the edge of the old filter. Check your system's manual before moving to a thicker or higher-rated one, since it can restrict airflow.",
          },
        ],
      },
    ],
    sources: ['cool', 'esGuide'],
  },
  waterheater: {
    groups: [
      {
        heading: TP_M,
        tips: [
          {
            title: 'Set it to 120°F',
            body: 'Hot enough for most homes, and it uses less energy.',
          },
          {
            title: 'Is the tank warm to the touch?',
            body: "An insulating blanket can save 7% to 16% a year on water heating. Follow the maker's directions, and keep it off the thermostat.",
          },
          {
            title: 'Wrap the hot water pipes',
            body: 'Insulating them can save another 3% to 4% a year.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Drain a quart every 3 months',
            body: "It clears out sediment that makes the heater work harder. Follow the maker's directions.",
          },
          {
            title: 'Check the anode rod every 3 to 4 years',
            body: "This part rusts so your tank doesn't. Check it more often if you have a water softener.",
          },
          {
            title: 'Test the pressure relief valve every 6 months',
            body: 'It keeps pressure from building up in the tank. Not sure how? Ask a plumber.',
          },
        ],
      },
      {
        heading: TP_F,
        tips: [
          {
            title: 'Hotter water burns fast',
            body: 'At 140°F it takes about 6 seconds to cause a serious burn. Young children and older adults are most at risk, and even 120°F water can burn over several minutes.',
          },
        ],
      },
    ],
    sources: ['saver', 'water', 'scald'],
  },
  roof: {
    groups: [
      {
        heading: TP_L,
        tips: [
          {
            title: 'Look it over twice a year',
            body: 'Spring and fall are best, and again after a big storm. Use binoculars from the ground.',
          },
          {
            title: 'Know the warning signs',
            body: 'Broken, curled or missing shingles, damaged metal flashing, and debris piled in the valleys.',
          },
          {
            title: 'Check the attic and ceilings',
            body: 'Stains often show up before a leak does.',
          },
          {
            title: 'Trim branches back',
            body: 'Overhanging limbs damage shingles and fill your gutters.',
          },
        ],
      },
      {
        heading: TP_M,
        tips: [
          {
            title: 'Fix small problems early',
            body: 'A few shingles cost far less than water damage inside.',
          },
          {
            title: 'Keep attic heat in',
            body: 'Heat escaping through the roof melts snow, which refreezes at the edge as ice dams. Seal gaps and add insulation.',
          },
        ],
      },
      {
        heading: TP_F,
        tips: [
          {
            title: 'Leave the climbing to a pro',
            body: "Hire a roofer for anything you can't see from the ground.",
          },
        ],
      },
    ],
    sources: ['nrca', 'fema'],
  },
  gutters: {
    groups: [
      {
        heading: TP_L,
        tips: [
          {
            title: 'Clean them in spring and late fall',
            body: 'More often if trees hang over the house.',
          },
          {
            title: 'Clear them before the first freeze',
            body: 'Open gutters let melting snow drain, which helps prevent icicles and ice dams.',
          },
          {
            title: 'Send water away from the house',
            body: 'Downspouts should empty away from the foundation. Add an extension if water pools near the wall.',
          },
          {
            title: 'Watch them in the rain',
            body: "Water spilling over the side means there's a clog.",
          },
        ],
      },
      {
        heading: TP_M,
        tips: [
          {
            title: 'Consider gutter guards',
            body: "They keep leaves out, so you clean less often. You'll still need to check them.",
          },
        ],
      },
      {
        heading: TP_F,
        tips: [
          {
            title: 'Use a steady ladder and a helper',
            body: 'Stay clear of power lines, and call a pro for a second story.',
          },
        ],
      },
    ],
    sources: ['fema', 'nrca'],
  },
  windows: {
    groups: [
      {
        heading: TP_M,
        tips: [
          {
            title: 'Seal the leaks',
            body: 'Caulking and weatherstripping gaps around the home can save 10% to 20% on heating and cooling.',
          },
          {
            title: 'Find drafts with incense',
            body: 'On a windy day, hold a lit stick near the frame, away from curtains. If the smoke blows sideways, air is getting in.',
          },
          {
            title: 'Use the sun',
            body: 'In winter, open south-facing curtains during the day and close them at night. In summer, keep them closed while the sun is on the window.',
          },
          {
            title: 'Lock them',
            body: 'Latching a window pulls it tight and cuts drafts.',
          },
          {
            title: 'Before you replace them',
            body: 'Low-e storm windows cost about a third as much as new windows, with similar energy savings.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Check the caulk every year',
            body: "Replace it where it's cracked or pulling away, before water gets into the wall.",
          },
        ],
      },
    ],
    sources: ['saver', 'storm'],
  },
  smoke: {
    groups: [
      {
        heading: TP_F,
        tips: [
          {
            title: 'Test them every month',
            body: 'Press the button until you hear loud beeps.',
          },
          {
            title: 'Replace the whole alarm after 10 years',
            body: 'The date is on the back. This includes alarms wired into the house.',
          },
          {
            title: 'Put them in the right places',
            body: 'Inside every bedroom, outside each sleeping area, and on every level, including the basement.',
          },
          {
            title: 'Know the sounds',
            body: 'Three loud beeps means smoke or fire. Get out, stay out and call 911. One chirp every 30 to 60 seconds means a low battery.',
          },
          {
            title: 'Still chirping with a new battery?',
            body: 'The alarm is worn out. Replace it.',
          },
          {
            title: 'Link them together',
            body: 'With connected alarms, when one sounds, they all do.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Change 9-volt batteries once a year',
            body: "Alarms with a sealed 10-year battery don't need this.",
          },
          {
            title: 'Never paint them',
            body: 'Paint and stickers can stop them from working.',
          },
        ],
      },
    ],
    sources: ['smoke', 'usfa', 'sounds'],
  },
  co: {
    groups: [
      {
        heading: TP_F,
        tips: [
          {
            title: 'If it sounds, get out',
            body: "Four loud beeps means carbon monoxide. Go outside right away, call 911, and stay out until they say it's safe.",
          },
          {
            title: 'Put one on every level',
            body: 'And one outside each sleeping area. Choose battery power or battery backup, so it works in an outage.',
          },
          {
            title: 'Test them every month',
            body: 'Replace the alarm when it reaches the age printed on it.',
          },
          {
            title: 'Keep generators 20 feet away',
            body: 'Only run one outside, never in a garage or basement, even with the door open.',
          },
          {
            title: 'Know the symptoms',
            body: 'Headache, dizziness, nausea and sleepiness can feel like the flu. If you feel better outside, call for help.',
          },
        ],
      },
    ],
    sources: ['co', 'sounds'],
  },
  extinguisher: {
    groups: [
      {
        heading: TP_F,
        tips: [
          {
            title: 'Get people out first',
            body: "Only fight a small fire that isn't spreading, after someone has called 911. If the room fills with smoke, leave.",
          },
          {
            title: 'Remember PASS',
            body: 'Pull the pin. Aim low, at the base of the fire. Squeeze the handle. Sweep side to side.',
          },
          {
            title: 'Keep it near an exit',
            body: 'Stand with your back to the way out, so you can leave fast.',
          },
          {
            title: 'Never put water on a grease fire',
            body: 'Slide a lid over the pan and turn off the heat.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Check it every month',
            body: 'The needle should be in the green, with nothing blocking the way to it.',
          },
          {
            title: 'Replace or refill it after any use',
            body: 'Even a short spray can let the pressure leak out.',
          },
        ],
      },
    ],
    sources: ['ext', 'extck'],
  },
  fridge: {
    groups: [
      {
        heading: TP_M,
        tips: [
          {
            title: 'Set the fridge to 35 to 38°F',
            body: 'And the freezer to 0°F. Colder than that wastes energy.',
          },
          {
            title: 'Check the door seal',
            body: 'Close the door on a piece of paper. If it slides out easily, the seal may need replacing.',
          },
          {
            title: 'Keep it away from heat',
            body: 'Next to an oven or in direct sun, it works harder.',
          },
          {
            title: 'Open the door less',
            body: "Every time it's open, cold air escapes.",
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Leave a few inches behind it',
            body: 'Air needs to move around the back.',
          },
          {
            title: 'Clean the coils on older models',
            body: 'Unplug it first, then use a coil brush. Your manual shows where they are.',
          },
        ],
      },
    ],
    sources: ['fridge', 'fridgeB', 'kitchen'],
  },
  washerdryer: {
    groups: [
      {
        heading: TP_M,
        tips: [
          {
            title: 'Wash in cold',
            body: 'Heating the water uses about 90% of the energy in a load of wash.',
          },
          {
            title: 'Run full loads',
            body: 'It can save more than 3,400 gallons of water a year.',
          },
          {
            title: 'Clean the lint filter every load',
            body: 'Clothes dry faster, saving up to $34 a year.',
          },
          {
            title: "Don't overdry",
            body: 'Use the moisture sensor instead of a timer, if yours has one.',
          },
        ],
      },
      {
        heading: TP_F,
        tips: [
          {
            title: 'Clean the dryer vent every year',
            body: 'Not cleaning the dryer is the leading cause of dryer fires.',
          },
          {
            title: 'Watch for slow drying',
            body: 'Clothes still damp after a full cycle often means a blocked vent.',
          },
          {
            title: 'Use metal duct, not plastic or foil',
            body: "And make sure it isn't crushed behind the dryer.",
          },
          {
            title: 'Check the outside flap',
            body: 'It should open when the dryer runs. Keep snow off it.',
          },
        ],
      },
    ],
    sources: ['laundry', 'dryer', 'dryerN', 'saver'],
  },
  chimney: {
    groups: [
      {
        heading: TP_F,
        tips: [
          {
            title: 'Have it inspected every year',
            body: 'And cleaned when needed. Creosote, a tar-like buildup from smoke, can catch fire.',
          },
          {
            title: 'Have working alarms',
            body: 'Keep smoke and carbon monoxide alarms on every level.',
          },
          {
            title: 'Never burn trash or treated wood',
            body: 'They give off harmful smoke.',
          },
        ],
      },
      {
        heading: TP_M,
        tips: [
          {
            title: 'Burn dry wood',
            body: 'Dry it at least 6 months, or a year for hardwood. Below 20% moisture, it burns hotter with less smoke.',
          },
          {
            title: 'Test your firewood',
            body: "A moisture meter from the hardware store tells you if it's ready. Dry logs are lighter and sound hollow when knocked together.",
          },
          {
            title: "Close the damper when it's not in use",
            body: 'Wait until the fire is completely out and the ashes are cold.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Stack wood off the ground',
            body: 'Cover only the top, so air can move through the sides.',
          },
        ],
      },
    ],
    sources: ['csia', 'wood'],
  },
  sprinkler: {
    groups: [
      {
        heading: TP_W,
        tips: [
          {
            title: 'Water deeper, less often',
            body: 'Give the lawn half an inch to 1 inch each time instead of a little every day. Roots grow deeper and handle heat better.',
          },
          {
            title: 'Water early in the morning',
            body: 'Avoid 10 AM to 6 PM, when more is lost to the sun and wind.',
          },
          {
            title: 'Seeing puddles or runoff?',
            body: 'Split it into shorter runs, about an hour apart, so the water can soak in.',
          },
          {
            title: 'Change the timer with the seasons',
            body: 'Lawns need less in spring and fall than in summer.',
          },
          {
            title: 'Get a smart controller',
            body: 'A WaterSense model adjusts to the weather and can save thousands of gallons a year.',
          },
        ],
      },
      {
        heading: TP_O,
        tips: [
          {
            title: 'Cut it at about 3 inches',
            body: 'Taller grass grows deeper roots, so it needs less water.',
          },
          {
            title: 'Never cut more than a third at once',
            body: 'If it got long, bring it down over a few mowings.',
          },
          {
            title: 'Leave the clippings',
            body: 'They feed the lawn and help hold in moisture.',
          },
          {
            title: 'Cut the last mow of the year shorter',
            body: 'And pick up those clippings before winter.',
          },
        ],
      },
      {
        heading: TP_L,
        tips: [
          {
            title: 'Check every sprinkler head monthly',
            body: 'One broken head can waste up to 25,000 gallons in a season.',
          },
          {
            title: 'Blow out the lines before it freezes',
            body: 'Water left in the pipes can crack them. Most people hire this out.',
          },
          {
            title: 'Aerate in spring or fall',
            body: 'It loosens packed soil so water reaches the roots.',
          },
        ],
      },
    ],
    sources: ['turf', 'turfF', 'ws', 'wsT'],
  },
};

export function isBuiltInTipSystem(systemKey: string): systemKey is BuiltInTipSystemKey {
  return (BUILT_IN_TIP_SYSTEM_KEYS as readonly string[]).includes(systemKey);
}

export function tipsForSystem(systemKey: string): SystemTipsContent | null {
  return isBuiltInTipSystem(systemKey) ? SYSTEM_TIPS[systemKey] : null;
}

export function countSystemTips(systemKey?: string): number {
  const keys = systemKey ? [systemKey] : [...BUILT_IN_TIP_SYSTEM_KEYS];
  return keys.reduce((total, key) => {
    const content = tipsForSystem(key);
    if (!content) return total;
    return total + content.groups.reduce((sum, group) => sum + group.tips.length, 0);
  }, 0);
}

export function requestOpenSystemTips(systemKey: string) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(TIPS_OPEN_EVENT, { detail: { systemKey } }));
}
