export interface RoomCategoryConfig {
  id: 'deluxe' | 'premium' | 'villa' | 'family';
  name: string;
  label: string;
  description: string;
  /** Leave undefined/null until confirmed by the resort owner */
  occupancy?: string;
  /** Leave empty until confirmed by the resort owner */
  amenities?: string[];
  confirmed?: boolean;
}

export interface ExperienceConfig {
  id: 'pool' | 'garden' | 'lounge' | 'dining' | 'spa' | 'viewpoint';
  title: string;
  subtitle: string;
  description: string;
  imageUrl?: string;
  imageAlt?: string;
  confirmed?: boolean;
}

export interface SocialLinksConfig {
  instagram?: string;
  facebook?: string;
  youtube?: string;
  tripadvisor?: string;
}

export interface OpeningInfoConfig {
  checkIn?: string;
  checkOut?: string;
  receptionHours?: string;
  note?: string;
}

export interface ResortConfig {
  name: string;
  tagline: string;
  address: string;
  phone: string;
  whatsapp: string;
  googleMaps: string;
  bookingUrl: string;
  email: string;
  socialLinks: SocialLinksConfig;
  openingInformation: OpeningInfoConfig;
  diningNote: string;
  rooms: RoomCategoryConfig[];
  experiences: ExperienceConfig[];
  gallery: Array<{ url: string; alt: string; caption: string }>;
}

/**
 * Single central resort configuration.
 * Replace placeholder bracketed values with verified business details before launch.
 * No prices, room sizes, ratings, awards, or unconfirmed claims are included.
 */
export const resortConfig: ResortConfig = {
  name: "Pasha's Resort",
  tagline: 'An escape into comfort, nature and unforgettable moments.',
  address: 'Kovalam · Ubud · Ravello · Kyoto',
  phone: '',
  whatsapp: '',
  googleMaps: '',
  bookingUrl: '',
  email: '',
  socialLinks: {},
  openingInformation: {
    checkIn: '3:00 PM',
    checkOut: '11:00 AM',
    receptionHours: '24/7 Front Desk',
    note: 'Select any destination inside Explore for exact property directions, dining hours, and live availability.',
  },
  diningNote:
    'Warm natural materials, handmade stoneware, and open views toward the water and garden.',
  rooms: [
    {
      id: 'deluxe',
      name: 'Deluxe Room',
      label: 'Courtyard Sanctuary',
      description:
        'Ground-level travertine suite opening onto sheltered greenery, designed with warm walnut joinery and natural morning light.',
      confirmed: true,
    },
    {
      id: 'premium',
      name: 'Premium Suite',
      label: 'Elevated Perspective',
      description:
        'Corner pavilion framing wide landscape views through tall sliding glass, balanced with lime plaster walls and soft linen.',
      confirmed: true,
    },
    {
      id: 'villa',
      name: 'Private Villa',
      label: 'Secluded Pavilion',
      description:
        'Detached architectural retreat paired with a quiet plunge pool, shaded timber veranda, and drifting sheer drapery.',
      confirmed: true,
    },
    {
      id: 'family',
      name: 'Family Suite',
      label: 'Two-Bay Residence',
      description:
        'Generously proportioned layout linking twin interiors beneath a deep timber roof overhang beside a private garden court.',
      confirmed: true,
    },
  ],
  experiences: [
    {
      id: 'pool',
      title: 'Infinity Swimming Pool',
      subtitle: 'Water & Horizon',
      description:
        'Reflective teal water edged in honed travertine overlooking the open coastal horizon.',
      imageUrl: '/src/assets/images/resort_infinity_pool_1798259890854.jpg',
      imageAlt: 'Infinity swimming pool lined with travertine stone and walnut loungers at sunrise',
      confirmed: true,
    },
    {
      id: 'garden',
      title: 'Tropical Garden Pathways',
      subtitle: 'Landscape Walk',
      description:
        'Stone stepping paths winding between palms, sculpted boulders, and low bronze garden lanterns.',
      confirmed: true,
    },
    {
      id: 'spa',
      title: 'Spa & Wellness Pavilion',
      subtitle: 'Stillness',
      description:
        'Slatted timber pavilion beside a tranquil lotus basin, conceived for unhurried rest.',
      imageUrl: '/src/assets/images/resort_garden_spa_1798259891085.jpg',
      imageAlt: 'Timber spa pavilion reached by curved stone stepping stones across a lotus pond',
      confirmed: true,
    },
    {
      id: 'dining',
      title: 'Dining & Hospitality',
      subtitle: 'Gathered Table',
      description:
        'Open-air pavilion illuminated by blown-glass pendants, overlooking the pool and palms.',
      imageUrl: '/src/assets/images/resort_dining_pavilion_1798259891249.jpg',
      imageAlt: 'Open-air resort dining pavilion with warm glass pendant lights and walnut tables',
      confirmed: true,
    },
    {
      id: 'lounge',
      title: 'Outdoor Relaxation Terrace',
      subtitle: 'Afternoon Shade',
      description:
        'Shaded pergola seating with linen cushions and carved timber loungers nestled in quiet foliage.',
      confirmed: true,
    },
    {
      id: 'viewpoint',
      title: 'Golden-Hour Viewpoint',
      subtitle: 'Evening Light',
      description:
        'Curved coastal fire-pit terrace positioned to catch the soft amber light settling across the water.',
      confirmed: true,
    },
  ],
  gallery: [
    {
      url: '/src/assets/images/resort_infinity_pool_1798259890854.jpg',
      alt: 'Infinity pool reflecting warm morning sky and resort pavilion',
      caption: 'Infinity Pool',
    },
    {
      url: '/src/assets/images/resort_private_villa_1798259890681.jpg',
      alt: 'Minimalist private villa interior opening to tropical courtyard',
      caption: 'Private Villa Interior',
    },
    {
      url: '/src/assets/images/resort_garden_spa_1798259891085.jpg',
      alt: 'Garden spa pavilion across a quiet lotus reflecting pond',
      caption: 'Spa Pavilion',
    },
    {
      url: '/src/assets/images/resort_dining_pavilion_1798259891249.jpg',
      alt: 'Open-air dining pavilion at dusk with warm brass pendant lighting',
      caption: 'Dining Pavilion',
    },
  ],
};

/** Helper to check whether a configured URL or field is a live value or still a placeholder */
export function isConfiguredValue(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !(trimmed.startsWith('[') && trimmed.endsWith(']'));
}

export function isConfiguredUrl(value?: string | null): boolean {
  if (!isConfiguredValue(value)) return false;
  try {
    const parsed = new URL(value!.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'tel:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}
