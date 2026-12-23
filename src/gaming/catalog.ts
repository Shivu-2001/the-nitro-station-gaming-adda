import { GameItem } from '../../shared/types';

// 01. HERO — Dedicated illustrated AAA fantasy gaming-world compositions (used ONLY in Hero)
import heroFantasyWideImg from '../assets/images/hero_fantasy_universe_wide_1796883026425.jpg';
import heroFantasyMobileImg from '../assets/images/hero_fantasy_universe_mobile_1796883011843.jpg';

// 02. EXPERIENCES — Dedicated unique environment artwork (used ONLY in Experiences)
import expPs5DedicatedImg from '../assets/images/exp_ps5_dedicated_1796883012742.jpg';
import expRacingDedicatedImg from '../assets/images/exp_racing_dedicated_1796883014095.jpg';
import expVrDedicatedImg from '../assets/images/exp_vr_dedicated_1796883017823.jpg';

// 04. THE REAL STORE — Authentic Hubballi store photography (used EXCLUSIVELY in The Real Store)
import heroShowroomImg from '../assets/images/hero_nitro_showroom_1795117423782.jpg';
import ps5ShowroomImg from '../assets/images/exp_ps5_showroom_1795117427188.jpg';
import racingShowroomImg from '../assets/images/exp_racing_showroom_1795117426581.jpg';
import vrShowroomImg from '../assets/images/exp_vr_showroom_1795117472793.jpg';

export const STORE_INFO = {
  brandName: 'THE NITRO STATION',
  subBrand: 'GAMING ADDA',
  cityLine: 'Vidya Nagar, Hubballi',
  addressLines: [
    'Channamma Arcade, Prashant Colony,',
    'Vidya Nagar,',
    'Hubballi, Karnataka – 580031.',
  ],
  fullAddress:
    'Channamma Arcade, Prashant Colony, Vidya Nagar, Hubballi, Karnataka – 580031.',
  openingHours: '11:00 AM onwards',
  googleMapsUrl: 'https://maps.app.goo.gl/Mhix2xPwmZmnmw6E7',
  googleMapsEmbedUrl:
    'https://maps.google.com/maps?q=Channamma+Arcade,+Prashant+Colony,+Vidya+Nagar,+Hubballi,+Karnataka+580031&t=&z=16&ie=UTF8&iwloc=&output=embed',
  defaultPhone: '8088147099',
  instagramHandle: '@the_nitro_station',
  instagramUrl: 'https://instagram.com/the_nitro_station',
} as const;

/**
 * 01. Hero artwork — NEVER reused anywhere else on the page.
 */
export const HERO_ART = {
  desktop: heroFantasyWideImg,
  mobile: heroFantasyMobileImg,
} as const;

/**
 * 02. Dedicated Experience visuals — each experience owns one unique image.
 */
export const EXPERIENCE_ART = {
  ps5: expPs5DedicatedImg,
  racing: expRacingDedicatedImg,
  vr: expVrDedicatedImg,
} as const;

/**
 * 04. Authentic photographs of the real physical Hubballi store — used EXCLUSIVELY in Section 04.
 */
export const SUPPLIED_PHOTOS = {
  showroomHero: heroShowroomImg,
  ps5: ps5ShowroomImg,
  racing: racingShowroomImg,
  vr: vrShowroomImg,
} as const;

export const STORE_GALLERY_FRAMES = [
  {
    id: 'main-arena',
    index: '01',
    title: 'Main Gaming Floor',
    caption:
      'Custom architectural lighting, acoustic comfort, and dedicated console lounges inside Channamma Arcade.',
    image: heroShowroomImg,
  },
  {
    id: 'ps5-bays',
    index: '02',
    title: 'PlayStation 5 Bays',
    caption:
      '4K HDR displays paired with DualSense wireless controllers tuned for solo epics and 4-player squad clashes.',
    image: ps5ShowroomImg,
  },
  {
    id: 'sim-bay',
    index: '03',
    title: 'Racing Simulator Cockpit',
    caption:
      'Motorsport bucket seating, force-feedback steering, and progressive pedals calibrated for every circuit.',
    image: racingShowroomImg,
  },
  {
    id: 'vr-zone',
    index: '04',
    title: 'Room-Scale VR Arena',
    caption:
      'Unrestricted 360-degree virtual reality zone with crisp spatial audio and full motion tracking.',
    image: vrShowroomImg,
  },
] as const;

export const EXPERIENCE_CHAPTERS = [
  {
    id: 'exp_ps5',
    category: 'ps5' as const,
    number: '01',
    label: 'PS5 GAMING',
    headline: 'PLAY BEYOND LIMITS.',
    description:
      'Private next-generation console lounges built around razor-sharp 4K HDR screens, adaptive DualSense haptics, and electric couch rivalries.',
    specs: [
      '4K HDR 120Hz Cinema Screens',
      'DualSense Adaptive Triggers',
      'Solo & 4-Player Squad Seating',
    ],
    image: expPs5DedicatedImg,
    accent: '#F59E0B',
  },
  {
    id: 'exp_racing_sim',
    category: 'racing' as const,
    number: '02',
    label: 'RACING SIMULATOR',
    headline: 'FEEL EVERY TURN.',
    description:
      'Settle into a carbon-fiber bucket seat behind a direct-drive force-feedback wheel and progressive pedals where every kerb and drift runs through your hands.',
    specs: [
      'Direct-Drive Force Feedback',
      'Progressive 3-Pedal Telemetry',
      'Gran Turismo · Forza Horizon 5 · F1',
    ],
    image: expRacingDedicatedImg,
    accent: '#F97316',
  },
  {
    id: 'exp_vr',
    category: 'vr' as const,
    number: '03',
    label: 'VR GAMING',
    headline: 'STEP INTO ANOTHER WORLD.',
    description:
      'Leave four walls behind inside a 360-degree room-scale arena with 6DOF hand tracking and spatial surround audio that puts you inside the scene.',
    specs: [
      '360° Room-Scale Movement',
      '6DOF Motion Controllers',
      'Spatial Surround Audio',
    ],
    image: expVrDedicatedImg,
    accent: '#38BDF8',
  },
] as const;

export const PRICING_CATALOG = [
  {
    id: 'exp_ps5',
    index: '01',
    name: 'PS5 GAMING',
    rate: '₹120',
    unit: '/ hour',
    note: '4K HDR PlayStation 5 lounge with DualSense wireless controllers.',
    accent: '#F59E0B',
    glowRgba: 'rgba(245, 158, 11, 0.16)',
  },
  {
    id: 'exp_racing_sim',
    index: '02',
    name: 'RACING SIMULATOR',
    rate: '₹199',
    unit: '/ hour',
    note: 'Full motorsport cockpit with force-feedback steering and pedal rig.',
    accent: '#F97316',
    glowRgba: 'rgba(249, 115, 22, 0.16)',
  },
  {
    id: 'exp_vr',
    index: '03',
    name: 'VR GAMING',
    rate: '₹150',
    unit: '/ 30 min',
    note: 'Room-scale virtual reality zone with full 360° motion tracking.',
    accent: '#38BDF8',
    glowRgba: 'rgba(56, 189, 248, 0.16)',
  },
] as const;

export interface ShowcaseGameMeta extends GameItem {
  coverAccent: string;
  coverSecondary: string;
  studioLine: string;
  editionTag: string;
}

interface CuratedGameSeed {
  matchTokens: string[];
  coverAccent: string;
  coverSecondary: string;
  studioLine: string;
  editionTag: string;
  fallback: GameItem;
}

const NOW_ISO = '2026-10-01T00:00:00.000Z';

const FEATURED_13_SEEDS: CuratedGameSeed[] = [
  {
    matchTokens: ['fc 26', 'ea sports fc'],
    coverAccent: '#16A34A',
    coverSecondary: '#071F14',
    studioLine: 'EA SPORTS',
    editionTag: '4K HDR · 1–4 PLAYERS',
    fallback: {
      id: 'curated_fc26',
      name: 'FC 26',
      slug: 'ea-sports-fc-26',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2195250/library_600x900.jpg',
      description:
        'Hyper-responsive stadium football built for heated 1v1 and 2v2 rivalries on 4K HDR screens.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 4,
      genre: 'Sports / Football',
      sortOrder: 1,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['nba 2k26', 'nba 2k'],
    coverAccent: '#EA580C',
    coverSecondary: '#200D06',
    studioLine: '2K SPORTS',
    editionTag: '4K HDR · 1–4 PLAYERS',
    fallback: {
      id: 'curated_nba2k26',
      name: 'NBA 2K26',
      slug: 'nba-2k26',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2878980/library_600x900.jpg',
      description:
        'Next-gen hardwood authenticity with fast-break multiplayer matchups and crisp DualSense feedback.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 4,
      genre: 'Sports / Basketball',
      sortOrder: 2,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['tekken 8', 'tekken'],
    coverAccent: '#E11D48',
    coverSecondary: '#22060E',
    studioLine: 'BANDAI NAMCO',
    editionTag: '60FPS · 1–2 PLAYERS',
    fallback: {
      id: 'curated_tekken8',
      name: 'TEKKEN 8',
      slug: 'tekken-8',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1778820/library_600x900.jpg',
      description:
        'High-impact 3D fighting clashes engineered for intense local tournaments and precision combos.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 2,
      genre: 'Fighting / Competitive',
      sortOrder: 3,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['gta v', 'grand theft auto v'],
    coverAccent: '#F59E0B',
    coverSecondary: '#1B1406',
    studioLine: 'ROCKSTAR GAMES',
    editionTag: 'PS5 ENHANCED',
    fallback: {
      id: 'curated_gtav',
      name: 'GTA V',
      slug: 'gta-v',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/271590/library_600x900.jpg',
      description:
        'Open-world Los Santos freedom enhanced with 60fps performance and instant PS5 loading.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Open-World Action',
      sortOrder: 4,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ["astro's playroom", 'astro'],
    coverAccent: '#2563EB',
    coverSecondary: '#07132B',
    studioLine: 'TEAM ASOBI',
    editionTag: 'DUALSENSE SHOWCASE',
    fallback: {
      id: 'curated_astro',
      name: "ASTRO'S PLAYROOM",
      slug: 'astros-playroom',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image: '',
      description:
        'Playful tactile showcase highlighting every trigger tension and surface vibration of DualSense.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: '3D Platformer',
      sortOrder: 5,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['god of war'],
    coverAccent: '#38BDF8',
    coverSecondary: '#081822',
    studioLine: 'SANTA MONICA STUDIO',
    editionTag: 'PLAYSTATION STUDIOS',
    fallback: {
      id: 'curated_gow',
      name: 'GOD OF WAR',
      slug: 'god-of-war',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1593500/library_600x900.jpg',
      description: 'Mythic Nordic combat and cinematic storytelling across brutal realms.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Action Adventure',
      sortOrder: 6,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['uncharted'],
    coverAccent: '#D97706',
    coverSecondary: '#1E1407',
    studioLine: 'NAUGHTY DOG',
    editionTag: 'LEGACY OF THIEVES',
    fallback: {
      id: 'curated_uncharted',
      name: 'UNCHARTED',
      slug: 'uncharted',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1659420/library_600x900.jpg',
      description:
        'Blockbuster treasure-hunting set pieces with fluid traversal and cinematic action.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Action Adventure',
      sortOrder: 7,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['spider-man 2', 'spider-man'],
    coverAccent: '#DC2626',
    coverSecondary: '#200608',
    studioLine: 'INSOMNIAC GAMES',
    editionTag: 'PS5 EXCLUSIVE',
    fallback: {
      id: 'curated_spiderman2',
      name: 'SPIDER-MAN 2',
      slug: 'marvels-spider-man-2',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2651280/library_600x900.jpg',
      description:
        'High-speed web-swinging across New York with dual heroes and explosive symbiote combat.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Superhero Action',
      sortOrder: 8,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['last of us'],
    coverAccent: '#84CC16',
    coverSecondary: '#141B0A',
    studioLine: 'NAUGHTY DOG',
    editionTag: 'REBUILT FOR PS5',
    fallback: {
      id: 'curated_tlou',
      name: 'THE LAST OF US',
      slug: 'the-last-of-us',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1888930/library_600x900.jpg',
      description:
        'Gripping survival drama rebuilt from the ground up with visceral tension and unmatched emotion.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Survival Drama',
      sortOrder: 9,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['red dead redemption 2', 'red dead'],
    coverAccent: '#B91C1C',
    coverSecondary: '#1F0806',
    studioLine: 'ROCKSTAR GAMES',
    editionTag: 'EPIC FRONTIER',
    fallback: {
      id: 'curated_rdr2',
      name: 'RED DEAD REDEMPTION 2',
      slug: 'red-dead-redemption-2',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1174180/library_600x900.jpg',
      description:
        'An epic frontier odyssey packed with atmospheric landscapes, outlaws, and cinematic gunplay.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Open-World Western',
      sortOrder: 10,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['resident evil 4', 'resident evil'],
    coverAccent: '#991B1B',
    coverSecondary: '#160708',
    studioLine: 'CAPCOM',
    editionTag: 'SURVIVAL HORROR',
    fallback: {
      id: 'curated_re4',
      name: 'RESIDENT EVIL 4',
      slug: 'resident-evil-4',
      platform: 'PS5',
      experience: 'ps5',
      experienceId: 'exp_ps5',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/2050650/library_600x900.jpg',
      description:
        'Modernized survival horror intensity with razor-sharp combat pacing and atmospheric dread.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Survival Horror',
      sortOrder: 11,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['forza horizon 5', 'forza'],
    coverAccent: '#FF5412',
    coverSecondary: '#220C04',
    studioLine: 'PLAYGROUND GAMES',
    editionTag: 'RACING RIG READY',
    fallback: {
      id: 'curated_forza5',
      name: 'FORZA HORIZON 5',
      slug: 'forza-horizon-5',
      platform: 'Racing Sim',
      experience: 'racing',
      experienceId: 'exp_racing_sim',
      image:
        'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/1551360/library_600x900.jpg',
      description:
        'Open-world festival racing across sweeping highways built to shine in the force-feedback rig.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 1,
      genre: 'Open-World Racing',
      sortOrder: 12,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
  {
    matchTokens: ['gran turismo'],
    coverAccent: '#D6A845',
    coverSecondary: '#1A1407',
    studioLine: 'POLYPHONY DIGITAL',
    editionTag: 'DIRECT-DRIVE SIM',
    fallback: {
      id: 'curated_gt7',
      name: 'GRAN TURISMO',
      slug: 'gran-turismo-7',
      platform: 'Racing Sim',
      experience: 'racing',
      experienceId: 'exp_racing_sim',
      image:
        'https://upload.wikimedia.org/wikipedia/en/1/14/Gran_Turismo_7_cover_art.jpg',
      description:
        'Precision motorsport physics, iconic circuits, and authentic cockpit force feedback.',
      isActive: true,
      availabilityStatus: 'available',
      maxLocalPlayers: 2,
      genre: 'Motorsport Simulation',
      sortOrder: 13,
      createdAt: NOW_ISO,
      updatedAt: NOW_ISO,
    },
  },
];

/**
 * Merges real active database games with curated visual metadata so BookSlotModal
 * always receives live DB IDs, disabled games never resurrect from static fallbacks,
 * and curated cover artwork remains untouched.
 */
export function buildShowcaseGames(
  dbGames: GameItem[],
  hasLoaded: boolean = false
): ShowcaseGameMeta[] {
  if (!hasLoaded && dbGames.length === 0) {
    return FEATURED_13_SEEDS.map((seed) => ({
      ...seed.fallback,
      coverAccent: seed.coverAccent,
      coverSecondary: seed.coverSecondary,
      studioLine: seed.studioLine,
      editionTag: seed.editionTag,
    }));
  }

  const activeDbGames = dbGames.filter((g) => g.isActive !== false && !g.isArchived);
  const result: ShowcaseGameMeta[] = [];
  const usedDbIds = new Set<string>();

  const findSeedForGame = (g: GameItem) => {
    const lowerName = (g.name || '').toLowerCase();
    const lowerSlug = (g.slug || '').toLowerCase();
    return FEATURED_13_SEEDS.find(
      (seed) =>
        seed.fallback.slug === lowerSlug ||
        seed.matchTokens.some((tok) => lowerName.includes(tok) || lowerSlug.includes(tok))
    );
  };

  // Preserve curated featured ordering first for active matching DB games
  for (const seed of FEATURED_13_SEEDS) {
    const matched = activeDbGames.find((g) => {
      if (usedDbIds.has(g.id)) return false;
      const lowerName = (g.name || '').toLowerCase();
      const lowerSlug = (g.slug || '').toLowerCase();
      return (
        seed.fallback.slug === lowerSlug ||
        seed.matchTokens.some((tok) => lowerName.includes(tok) || lowerSlug.includes(tok))
      );
    });

    if (matched) {
      usedDbIds.add(matched.id);
      const hasCustomUpload = Boolean(matched.image && matched.image.startsWith('/site-images/'));
      result.push({
        ...matched,
        // Automatically show custom Admin lossless uploads; otherwise preserve curated cover art
        image: hasCustomUpload ? matched.image : seed.fallback.image || matched.image,
        coverAccent: seed.coverAccent,
        coverSecondary: seed.coverSecondary,
        studioLine: seed.studioLine,
        editionTag:
          matched.availabilityStatus === 'maintenance'
            ? 'MAINTENANCE'
            : matched.availabilityStatus === 'coming_soon'
              ? 'COMING SOON'
              : seed.editionTag,
      });
    }
  }

  // Append all remaining active DB games (including newly added Admin titles)
  for (const g of activeDbGames) {
    if (!usedDbIds.has(g.id)) {
      const seed = findSeedForGame(g);
      const isVr = g.experience === 'vr';
      const isRacing = g.experience === 'racing';
      const hasCustomUpload = Boolean(g.image && g.image.startsWith('/site-images/'));
      result.push({
        ...g,
        image: hasCustomUpload ? g.image : seed?.fallback.image || g.image,
        coverAccent: seed?.coverAccent || (isVr ? '#38BDF8' : isRacing ? '#FF5412' : '#F5C518'),
        coverSecondary: seed?.coverSecondary || '#0E1526',
        studioLine: seed?.studioLine || (g.platform || 'ARENA').toUpperCase(),
        editionTag:
          g.availabilityStatus === 'maintenance'
            ? 'MAINTENANCE'
            : g.availabilityStatus === 'coming_soon'
              ? 'COMING SOON'
              : `${g.maxLocalPlayers > 1 ? `1–${g.maxLocalPlayers} PLAYERS` : 'SOLO'} / ${g.platform}`,
      });
    }
  }

  return result;
}
