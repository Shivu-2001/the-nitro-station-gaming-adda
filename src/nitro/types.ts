export type FuelProductId = 'premium-petrol' | 'high-performance' | 'diesel' | 'nitro-experience';

export type StationLightingMode = 'midnight-blue' | 'nitro-amber' | 'stealth-carbon';

export interface FuelProduct {
  id: FuelProductId;
  name: string;
  shortName: string;
  grade: string;
  tagline: string;
  description: string;
  accentHex: string;
  accentRgb: string;
  secondaryHex: string;
  specs: {
    ratingLabel: string;
    ratingValue: string;
    flowRate: string;
    efficiencyGain: string;
    depositControl: string;
  };
  particleSpeed: number;
}

export interface StationHotspot {
  id: string;
  title: string;
  category: string;
  summary: string;
  metric: string;
  worldPos: [number, number, number];
}

export interface WhyFeatureItem {
  number: string;
  title: string;
  subtitle: string;
  description: string;
  metric: string;
  accent: 'blue' | 'orange';
}

export interface ChapterMeta {
  id: string;
  index: string;
  label: string;
  start: number;
  end: number;
}

export const NITRO_IMAGES = {
  heroCar: '/src/assets/images/nitro_hero_car_1796380105920.jpg',
  stationArchitecture: '/src/assets/images/nitro_station_architecture_1796380105876.jpg',
  dispenserDetail: '/src/assets/images/nitro_dispenser_detail_1796380108988.jpg',
  highwaySunrise: '/src/assets/images/nitro_highway_sunrise_1796380106117.jpg',
} as const;

export const CHAPTERS: ChapterMeta[] = [
  { id: 'hero', index: '01', label: 'Enter Nitro', start: 0.0, end: 0.13 },
  { id: 'story', index: '02', label: 'The Spark', start: 0.13, end: 0.27 },
  { id: 'station', index: '03', label: 'Station Reveal', start: 0.27, end: 0.42 },
  { id: 'fuels', index: '04', label: 'Nitro Fuels', start: 0.42, end: 0.56 },
  { id: 'fueling', index: '05', label: 'Interactive Bay', start: 0.56, end: 0.70 },
  { id: 'why', index: '06', label: 'Why Nitro', start: 0.70, end: 0.81 },
  { id: 'horizon', index: '07', label: 'Brand Story', start: 0.81, end: 0.92 },
  { id: 'final', index: '08', label: 'Ambition', start: 0.92, end: 1.0 },
];

export const FUEL_PRODUCTS: FuelProduct[] = [
  {
    id: 'premium-petrol',
    name: 'Premium Petrol',
    shortName: 'Premium Petrol',
    grade: '98 RON Refined',
    tagline: 'Clean urban ignition engineered for smooth daily throttle response.',
    description:
      'Triple-filtered low-sulfur petrol formulated with active friction modifiers to keep direct-injection engines whisper-smooth and clean across every commute.',
    accentHex: '#00A8FF',
    accentRgb: '0, 168, 255',
    secondaryHex: '#60D5FF',
    specs: {
      ratingLabel: 'Octane Rating',
      ratingValue: '98 RON',
      flowRate: '42 L/min',
      efficiencyGain: '+4.8% Range',
      depositControl: '99.2% Clean',
    },
    particleSpeed: 1.0,
  },
  {
    id: 'high-performance',
    name: 'High Performance Fuel',
    shortName: 'High Performance',
    grade: '100+ RON Track Blend',
    tagline: 'High-compression combustion built for turbocharged precision.',
    description:
      'High-stability performance chemistry designed for forced-induction and high-revving powertrains, minimizing knock under rapid load transitions.',
    accentHex: '#FF5A1F',
    accentRgb: '255, 90, 31',
    secondaryHex: '#FF9A4D',
    specs: {
      ratingLabel: 'Octane Rating',
      ratingValue: '100+ RON',
      flowRate: '50 L/min',
      efficiencyGain: '+7.2% Torque',
      depositControl: '99.7% Clean',
    },
    particleSpeed: 1.45,
  },
  {
    id: 'diesel',
    name: 'Diesel',
    shortName: 'Diesel',
    grade: '58 Cetane Ultra-Low Sulfur',
    tagline: 'High-torque touring endurance with reduced particulate emissions.',
    description:
      'Elevated cetane formula delivering crisp cold starts, quieter combustion acoustics, and sustained long-distance touring efficiency for grand tourers and SUVs.',
    accentHex: '#10B981',
    accentRgb: '16, 185, 129',
    secondaryHex: '#6EE7B7',
    specs: {
      ratingLabel: 'Cetane Index',
      ratingValue: '58 CN',
      flowRate: '56 L/min',
      efficiencyGain: '+6.4% Touring',
      depositControl: '98.9% Clean',
    },
    particleSpeed: 1.15,
  },
  {
    id: 'nitro-experience',
    name: 'Nitro Performance Experience',
    shortName: 'Nitro Experience',
    grade: '102 RON Flagship Synthesis',
    tagline: 'Signature flagship blend engineered for peak thermal output and instant launch.',
    description:
      'Our pinnacle motorsport-derived fuel formula paired with precision temperature-stabilized dispensing, calibrated for maximum cylinder cooling and instantaneous acceleration.',
    accentHex: '#FF2D55',
    accentRgb: '255, 45, 85',
    secondaryHex: '#00A8FF',
    specs: {
      ratingLabel: 'Octane Rating',
      ratingValue: '102 RON',
      flowRate: '64 L/min',
      efficiencyGain: '+11.4% Output',
      depositControl: '99.9% Clean',
    },
    particleSpeed: 1.9,
  },
];

export const STATION_HOTSPOTS: StationHotspot[] = [
  {
    id: 'canopy',
    title: 'Cantilevered Titanium Canopy',
    category: 'Architecture',
    summary: 'Monolithic 36-meter dark brushed titanium span with integrated weather-adaptive LED light louvers.',
    metric: '18.4 kW Solar Array',
    worldPos: [0, 5.2, 2.2],
  },
  {
    id: 'bays',
    title: 'Precision High-Flow Bays',
    category: 'Performance',
    summary: 'Six thermally stabilized underground tanks feeding zero-vapor dispensers with real-time purity telemetry.',
    metric: '64 L/min Peak Flow',
    worldPos: [-3.1, 1.9, 0.2],
  },
  {
    id: 'lounge',
    title: 'Glass Hospitality Pavilion',
    category: 'Comfort',
    summary: 'Floor-to-ceiling acoustic smoked glass lounge featuring espresso bar, driver rest suites, and arrival concierge.',
    metric: '24/7 Flagship Access',
    worldPos: [6.5, 2.6, -4.5],
  },
  {
    id: 'lighting',
    title: 'Adaptive Bay Illumination',
    category: 'Intelligence',
    summary: 'Approach sensors shift bay lighting from Electric Blue arrival guidance to Nitro Orange fueling confirmation.',
    metric: '0.18s Response',
    worldPos: [3.2, 1.8, 0.4],
  },
];

export const WHY_FEATURES: WhyFeatureItem[] = [
  {
    number: '01',
    title: 'Premium Experience',
    subtitle: 'Architectural Comfort',
    description: 'A modern and comfortable fueling environment crafted with acoustic glass lounges, ventilated bays, and gallery-grade lighting.',
    metric: '6 Dedicated Lounge Bays',
    accent: 'blue',
  },
  {
    number: '02',
    title: 'Performance',
    subtitle: 'Calibrated Chemistry',
    description: 'Fueling solutions designed for different journeys — from refined daily drives to high-compression 102 RON motorsport blends.',
    metric: 'Up to 102 RON Purity',
    accent: 'orange',
  },
  {
    number: '03',
    title: 'Technology',
    subtitle: 'Intelligent Dispensing',
    description: 'A smarter and more modern station experience with automated bay recognition, thermal fuel stabilization, and live flow telemetry.',
    metric: '0.02% Metering Precision',
    accent: 'blue',
  },
  {
    number: '04',
    title: 'Convenience',
    subtitle: 'Effortless Flow',
    description: 'A seamless customer-focused experience featuring contactless bay checkout, rapid high-flow nozzles, and zero-wait lane architecture.',
    metric: 'Under 90s Full Refuel',
    accent: 'orange',
  },
];
