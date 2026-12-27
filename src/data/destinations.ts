import type { RoomId } from '../three/types';

export type LocationRegion = 'Coastal' | 'Rainforest' | 'Mediterranean' | 'Garden';
export type SlotCode = '1230' | '1400' | '1830' | '2000' | '2130';

export interface DiningTimeSlot {
  code: SlotCode;
  label: string;
  service: 'Lunch' | 'Dinner';
}

export const DINING_TIME_SLOTS: DiningTimeSlot[] = [
  { code: '1230', label: '12:30 PM', service: 'Lunch' },
  { code: '1400', label: '02:00 PM', service: 'Lunch' },
  { code: '1830', label: '06:30 PM', service: 'Dinner' },
  { code: '2000', label: '08:00 PM', service: 'Dinner' },
  { code: '2130', label: '09:30 PM', service: 'Dinner' },
];

export interface RestaurantInfo {
  id: string;
  name: string;
  cuisine: string;
  ambiance: string;
  hours: string;
  description: string;
  dietaryOptions: string[];
  totalTables: number;
  imageUrl: string;
  imageAlt: string;
}

export interface RoomOffer {
  id: RoomId;
  name: string;
  label: string;
  description: string;
  pricePerNight: number;
  maxGuests: number;
  totalRooms: number;
  highlights: string[];
}

export interface FacilityItem {
  id:
    | 'pool'
    | 'spa'
    | 'dining'
    | 'wifi'
    | 'concierge'
    | 'transfer'
    | 'fitness'
    | 'beach'
    | 'parking'
    | 'family';
  label: string;
  detail: string;
}

export interface ResortLocation {
  id: string;
  name: string;
  city: string;
  country: string;
  region: LocationRegion;
  tagline: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  googleMapsUrl: string;
  checkIn: string;
  checkOut: string;
  heroImage: string;
  heroAlt: string;
  facilities: FacilityItem[];
  rooms: RoomOffer[];
  restaurants: RestaurantInfo[];
  /** Baseline editorial note reminding guests that property rates/inventory are sample listings */
  sampleListing: boolean;
}

export const RESORT_LOCATIONS: ResortLocation[] = [
  {
    id: 'kovalam-cliff',
    name: 'Kovalam Cliff Retreat',
    city: 'Kovalam, Kerala',
    country: 'India',
    region: 'Coastal',
    tagline: 'Travertine oceanfront sanctuary above quiet Arabian Sea coves.',
    description:
      'Set across stepped coastal stone terraces, Kovalam Cliff Retreat pairs infinity water basins, open-air teak pavilions, and restorative wellness suites facing the golden horizon.',
    address: 'Lighthouse Ridge Road, Kovalam, Kerala 695527 (Sample)',
    phone: '+91 471 000 0140',
    email: 'kovalam@resort-collection.example',
    googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Kovalam+Beach+Kerala',
    checkIn: '3:00 PM',
    checkOut: '11:00 AM',
    heroImage: '/src/assets/images/resort_infinity_pool_1798259890854.jpg',
    heroAlt: 'Kovalam Cliff Retreat infinity pool reflecting warm sunrise light',
    sampleListing: true,
    facilities: [
      { id: 'pool', label: 'Infinity Pool', detail: 'Ocean-edge saltwater lap pool' },
      { id: 'spa', label: 'Wellness & Spa', detail: 'Ayurveda & herbal steam suites' },
      { id: 'dining', label: '2 Signature Restaurants', detail: 'Live table availability' },
      { id: 'beach', label: 'Private Cove Access', detail: 'Shaded morning loungers' },
      { id: 'wifi', label: 'High-Speed Wi-Fi', detail: 'Across suites & terraces' },
      { id: 'transfer', label: 'Airport Transfer', detail: 'Private chauffeured sedan' },
      { id: 'concierge', label: '24/7 Concierge', detail: 'Excursions & sunset charters' },
      { id: 'parking', label: 'Valet Parking', detail: 'Covered arrival court' },
    ],
    rooms: [
      {
        id: 'deluxe',
        name: 'Deluxe Room',
        label: 'Courtyard Sanctuary',
        description: 'Ground-level travertine suite opening onto sheltered coastal palms and morning light.',
        pricePerNight: 280,
        maxGuests: 2,
        totalRooms: 6,
        highlights: ['Rain shower', 'Private terrace', 'Morning breakfast'],
      },
      {
        id: 'premium',
        name: 'Premium Suite',
        label: 'Sea Horizon',
        description: 'Corner glass pavilion framing wide Arabian Sea views with lime plaster walls and walnut joinery.',
        pricePerNight: 420,
        maxGuests: 3,
        totalRooms: 4,
        highlights: ['Corner sea view', 'Soaking tub', 'Evening turndown'],
      },
      {
        id: 'villa',
        name: 'Private Villa',
        label: 'Clifftop Plunge Pool',
        description: 'Detached architectural retreat paired with a secluded plunge pool and shaded timber veranda.',
        pricePerNight: 690,
        maxGuests: 4,
        totalRooms: 3,
        highlights: ['Private plunge pool', 'Butler desk', 'Outdoor daybed'],
      },
      {
        id: 'family',
        name: 'Family Suite',
        label: 'Two-Bay Residence',
        description: 'Twin interconnecting interiors beneath a deep timber overhang beside a walled garden court.',
        pricePerNight: 560,
        maxGuests: 6,
        totalRooms: 2,
        highlights: ['2 bedrooms', 'Garden lounge', 'Flexible beds'],
      },
    ],
    restaurants: [
      {
        id: 'tide-and-stone',
        name: 'Tide & Stone',
        cuisine: 'Coastal Seafood & Wood-Fire Grill',
        ambiance: 'Open-air terrace overlooking the infinity pool',
        hours: '12:30 PM – 10:30 PM',
        description:
          'Fresh local line-caught seafood, Malabar spice roasts, and charred coastal produce served beneath warm blown-glass pendants.',
        dietaryOptions: ['Seafood', 'Vegetarian', 'Gluten-Free'],
        totalTables: 6,
        imageUrl: '/src/assets/images/resort_dining_pavilion_1798259891249.jpg',
        imageAlt: 'Tide & Stone open-air dining pavilion at dusk',
      },
      {
        id: 'the-lantern-deck',
        name: 'The Lantern Deck',
        cuisine: 'Botanical Small Plates & Tea Room',
        ambiance: 'Quiet lotus courtyard with lantern lighting',
        hours: '12:30 PM – 10:00 PM',
        description:
          'Unrushed plant-forward plates, single-estate southern teas, and seasonal tasting flights alongside still reflecting basins.',
        dietaryOptions: ['Vegan', 'Vegetarian', 'Dairy-Free'],
        totalTables: 4,
        imageUrl: '/src/assets/images/resort_garden_spa_1798259891085.jpg',
        imageAlt: 'The Lantern Deck overlooking calm reflecting pond',
      },
    ],
  },
  {
    id: 'ubud-ridge',
    name: 'Ubud Ridge Sanctuary',
    city: 'Ubud, Bali',
    country: 'Indonesia',
    region: 'Rainforest',
    tagline: 'Handcrafted stone and cedar pavilions tucked into misty jungle valleys.',
    description:
      'Elevated above terraced canopy trees, Ubud Ridge Sanctuary centers on calm lotus basins, slatted timber spa pavilions, and warm golden hospitality shaped around nature.',
    address: 'Jalan Sayan Ridge 18, Ubud, Bali 80571 (Sample)',
    phone: '+62 361 000 0280',
    email: 'ubud@resort-collection.example',
    googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Ubud+Bali+Indonesia',
    checkIn: '3:00 PM',
    checkOut: '12:00 PM',
    heroImage: '/src/assets/images/resort_garden_spa_1798259891085.jpg',
    heroAlt: 'Ubud Ridge Sanctuary slatted timber pavilion across a lotus pond',
    sampleListing: true,
    facilities: [
      { id: 'spa', label: 'Lotus Spa Pavilion', detail: 'Thermal baths & sound rest' },
      { id: 'pool', label: 'Canopy Pool', detail: 'Heated jungle-view water deck' },
      { id: 'dining', label: '2 Forest Restaurants', detail: 'Farm-to-table kitchens' },
      { id: 'fitness', label: 'Yoga & Movement Shala', detail: 'Daily sunrise sessions' },
      { id: 'wifi', label: 'High-Speed Wi-Fi', detail: 'Fiber in all villas' },
      { id: 'transfer', label: 'Private Car Service', detail: 'Airport & ridge shuttles' },
      { id: 'concierge', label: 'Cultural Concierge', detail: 'Guided valley & craft walks' },
      { id: 'family', label: 'Nature Club', detail: 'Botanical sketching & crafts' },
    ],
    rooms: [
      {
        id: 'deluxe',
        name: 'Deluxe Room',
        label: 'Garden Canopy',
        description: 'Warm timber suite with sliding glass framing tropical ferns and mossy stepping stones.',
        pricePerNight: 245,
        maxGuests: 2,
        totalRooms: 6,
        highlights: ['Forest balcony', 'Deep bath', 'Herbal tea bar'],
      },
      {
        id: 'premium',
        name: 'Premium Suite',
        label: 'Valley Overlook',
        description: 'Wide open-plan sanctuary with sheer linen drapery suspended above the tree line.',
        pricePerNight: 390,
        maxGuests: 3,
        totalRooms: 4,
        highlights: ['Panoramic deck', 'Outdoor shower', 'Breakfast included'],
      },
      {
        id: 'villa',
        name: 'Private Villa',
        label: 'Jungle Plunge',
        description: 'Secluded stone-walled villa with private lap plunge pool and floating timber daybed.',
        pricePerNight: 620,
        maxGuests: 4,
        totalRooms: 3,
        highlights: ['Private pool', 'Garden dining', 'Dedicated host'],
      },
      {
        id: 'family',
        name: 'Family Suite',
        label: 'Ridge Compound',
        description: 'Generous two-pavilion residence connected by a covered courtyard walkway.',
        pricePerNight: 510,
        maxGuests: 6,
        totalRooms: 2,
        highlights: ['2 private suites', 'Shared veranda', 'Kids amenities'],
      },
    ],
    restaurants: [
      {
        id: 'canopy-kitchen',
        name: 'Canopy Kitchen',
        cuisine: 'Indonesian Heritage & Harvest',
        ambiance: 'High-ceiling walnut dining hall over the valley',
        hours: '12:30 PM – 10:30 PM',
        description:
          'Slow-braised island dishes, heirloom rice plates, and smoky satays cooked over coconut husk embers.',
        dietaryOptions: ['Halal-Friendly', 'Vegetarian', 'Gluten-Free'],
        totalTables: 7,
        imageUrl: '/src/assets/images/resort_dining_pavilion_1798259891249.jpg',
        imageAlt: 'Canopy Kitchen warm timber interior at evening',
      },
      {
        id: 'moss-and-ember',
        name: 'Moss & Ember',
        cuisine: 'Chef Tasting & Raw Bar',
        ambiance: 'Intimate stone courtyard beside lantern water steps',
        hours: '06:30 PM – 10:30 PM',
        description:
          'Seasonal five-course menus celebrating volcanic-soil herbs, fermented citrus, and small-farm produce.',
        dietaryOptions: ['Vegetarian', 'Vegan', 'Pescatarian'],
        totalTables: 4,
        imageUrl: '/src/assets/images/resort_private_villa_1798259890681.jpg',
        imageAlt: 'Moss & Ember quiet garden dining room',
      },
    ],
  },
  {
    id: 'amalfi-terrace',
    name: 'Amalfi Terrace House',
    city: 'Ravello, Amalfi Coast',
    country: 'Italy',
    region: 'Mediterranean',
    tagline: 'Sun-bleached limestone suites overlooking citrus groves and calm blue sea.',
    description:
      'Anchored along quiet limestone ledges above the Tyrrhenian coast, Amalfi Terrace House blends crisp Italian modernism with warm travertine terraces and long candlelit dinners.',
    address: 'Via della Scogliera 42, Ravello 84010 (Sample)',
    phone: '+39 089 000 0410',
    email: 'amalfi@resort-collection.example',
    googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Ravello+Amalfi+Coast+Italy',
    checkIn: '3:00 PM',
    checkOut: '11:00 AM',
    heroImage: '/src/assets/images/resort_private_villa_1798259890681.jpg',
    heroAlt: 'Amalfi Terrace House airy villa opening onto sunlit garden',
    sampleListing: true,
    facilities: [
      { id: 'pool', label: 'Heated Cliff Pool', detail: 'Sun-drenched travertine edge' },
      { id: 'dining', label: '2 Coastal Restaurants', detail: 'Sea-view cellar dining' },
      { id: 'spa', label: 'Citrus Bathhouse', detail: 'Marble steam & cold plunge' },
      { id: 'wifi', label: 'High-Speed Wi-Fi', detail: 'Full terrace coverage' },
      { id: 'transfer', label: 'Boat & Car Transfers', detail: 'Naples & harbour arrivals' },
      { id: 'concierge', label: 'Private Concierge', detail: 'Vineyard & coastal tours' },
      { id: 'parking', label: 'Garage Valet', detail: 'EV charging available' },
      { id: 'fitness', label: 'Terrace Studio', detail: 'Pilates & open-air stretching' },
    ],
    rooms: [
      {
        id: 'deluxe',
        name: 'Deluxe Room',
        label: 'Lemon Court',
        description: 'Bright plastered suite opening toward fragrant citrus trees and quiet stone walls.',
        pricePerNight: 360,
        maxGuests: 2,
        totalRooms: 5,
        highlights: ['Espresso bar', 'Linen bedding', 'Garden patio'],
      },
      {
        id: 'premium',
        name: 'Premium Suite',
        label: 'Coastal Loggia',
        description: 'Elevated terrace residence catching warm afternoon sun across sweeping sea views.',
        pricePerNight: 540,
        maxGuests: 3,
        totalRooms: 4,
        highlights: ['Private loggia', 'Marble tub', 'Aperitivo hour'],
      },
      {
        id: 'villa',
        name: 'Private Villa',
        label: 'Belvedere House',
        description: 'Detached two-level stone villa with heated plunge pool and shaded dining pergola.',
        pricePerNight: 860,
        maxGuests: 4,
        totalRooms: 2,
        highlights: ['Heated plunge', 'Wine cabinet', 'Sea-view pergola'],
      },
      {
        id: 'family',
        name: 'Family Suite',
        label: 'Grove Residence',
        description: 'Connected twin suites surrounding an enclosed limestone courtyard.',
        pricePerNight: 680,
        maxGuests: 5,
        totalRooms: 2,
        highlights: ['2 bedrooms', 'Living salon', 'Family breakfast'],
      },
    ],
    restaurants: [
      {
        id: 'solis-loggia',
        name: 'Solis Loggia',
        cuisine: 'Modern Mediterranean & Handmade Pasta',
        ambiance: 'Candlelit stone colonnade facing sunset waters',
        hours: '12:30 PM – 11:00 PM',
        description:
          'Hand-rolled citrus tagliolini, Mediterranean sea bass in olive oil, and coastal cellar pairings under open sky.',
        dietaryOptions: ['Vegetarian', 'Seafood', 'Gluten-Free Pasta'],
        totalTables: 6,
        imageUrl: '/src/assets/images/resort_dining_pavilion_1798259891249.jpg',
        imageAlt: 'Solis Loggia warm evening table service',
      },
      {
        id: 'verbena-table',
        name: 'Verbena Table',
        cuisine: 'Wood-Oven Aperitivo & Crudo Bar',
        ambiance: 'Cliffside infinity pool terrace',
        hours: '12:30 PM – 09:30 PM',
        description:
          'Light coastal crudos, heirloom tomato focaccia, and bright botanical spritzes served poolside through golden hour.',
        dietaryOptions: ['Vegetarian', 'Pescatarian', 'Vegan'],
        totalTables: 5,
        imageUrl: '/src/assets/images/resort_infinity_pool_1798259890854.jpg',
        imageAlt: 'Verbena Table overlooking sunlit cliffside pool',
      },
    ],
  },
  {
    id: 'kyoto-cedar',
    name: 'Kyoto Cedar Pavilion',
    city: 'Arashiyama, Kyoto',
    country: 'Japan',
    region: 'Garden',
    tagline: 'Minimalist cedar architecture beside quiet bamboo walks and mineral pools.',
    description:
      'Composed around stillness, filtered morning light, and natural stone, Kyoto Cedar Pavilion invites unhurried stays steps from quiet moss gardens and private soaking baths.',
    address: '92 Sagatenryuji Bamboo Path, Kyoto 616-8385 (Sample)',
    phone: '+81 75 000 0390',
    email: 'kyoto@resort-collection.example',
    googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=Arashiyama+Kyoto+Japan',
    checkIn: '3:00 PM',
    checkOut: '11:00 AM',
    heroImage: '/src/assets/images/resort_dining_pavilion_1798259891249.jpg',
    heroAlt: 'Kyoto Cedar Pavilion glowing lantern dining hall overlooking water',
    sampleListing: true,
    facilities: [
      { id: 'spa', label: 'Private Onsen Baths', detail: 'Mineral cedar soaking tubs' },
      { id: 'dining', label: '2 Dining Rooms', detail: 'Kaiseki & charcoal robata' },
      { id: 'pool', label: 'Thermal Reflecting Pool', detail: 'Warm year-round waters' },
      { id: 'wifi', label: 'High-Speed Wi-Fi', detail: 'Quiet lounge & suites' },
      { id: 'concierge', label: 'Tea & Garden Concierge', detail: 'Private temple entries' },
      { id: 'transfer', label: 'Station Chauffeur', detail: 'Kyoto Station pickups' },
      { id: 'parking', label: 'Private Parking', detail: 'Discreet courtyard bays' },
      { id: 'family', label: 'Family Garden Suites', detail: 'Tatami & Western layouts' },
    ],
    rooms: [
      {
        id: 'deluxe',
        name: 'Deluxe Room',
        label: 'Bamboo Court',
        description: 'Quiet cedar-lined sanctuary with warm shoji-filtered light and deep stone bath.',
        pricePerNight: 330,
        maxGuests: 2,
        totalRooms: 5,
        highlights: ['Stone soaking tub', 'Matcha kit', 'Garden view'],
      },
      {
        id: 'premium',
        name: 'Premium Suite',
        label: 'Moss Terrace',
        description: 'Corner timber pavilion framing raked gravel courts and private outdoor onsen deck.',
        pricePerNight: 495,
        maxGuests: 3,
        totalRooms: 4,
        highlights: ['Outdoor mineral bath', 'Heated floors', 'Seasonal breakfast'],
      },
      {
        id: 'villa',
        name: 'Private Villa',
        label: 'Cedar Tea Residence',
        description: 'Detached sanctuary with private soaking garden, tatami lounge, and timber veranda.',
        pricePerNight: 780,
        maxGuests: 4,
        totalRooms: 2,
        highlights: ['Private garden onsen', 'Tea room', 'Evening kaiseki'],
      },
      {
        id: 'family',
        name: 'Family Suite',
        label: 'Lantern Courtyard',
        description: 'Spacious two-wing timber residence uniting Western comfort with quiet garden living.',
        pricePerNight: 610,
        maxGuests: 5,
        totalRooms: 2,
        highlights: ['2 sleeping bays', 'Deep bath', 'Private courtyard'],
      },
    ],
    restaurants: [
      {
        id: 'kuro-kaiseki',
        name: 'Kuro Kaiseki',
        cuisine: 'Seasonal Kyoto Kaiseki',
        ambiance: 'Low-lit cedar room facing the evening pond',
        hours: '06:30 PM – 10:00 PM',
        description:
          'Delicate multi-course seasonal plates plated on hand-thrown stoneware, celebrating mountain vegetables and coastal dashi.',
        dietaryOptions: ['Pescatarian', 'Vegetarian (48h notice)', 'Gluten-Free'],
        totalTables: 4,
        imageUrl: '/src/assets/images/resort_dining_pavilion_1798259891249.jpg',
        imageAlt: 'Kuro Kaiseki serene evening pavilion',
      },
      {
        id: 'hinoki-grill',
        name: 'Hinoki Grill & Tea',
        cuisine: 'Charcoal Robata & Artisan Tea',
        ambiance: 'Sunlit veranda along bamboo stone paths',
        hours: '12:30 PM – 09:30 PM',
        description:
          'Binchotan-kissed river fish, handmade soba, and roasted hojicha pairings served throughout the afternoon and evening.',
        dietaryOptions: ['Vegetarian', 'Dairy-Free', 'Gluten-Free'],
        totalTables: 5,
        imageUrl: '/src/assets/images/resort_garden_spa_1798259891085.jpg',
        imageAlt: 'Hinoki Grill peaceful garden view',
      },
    ],
  },
];

export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatIsoDate(dt);
}

export function listStayDates(checkIn: string, checkOut: string): string[] {
  const out: string[] = [];
  if (!checkIn || !checkOut || checkOut <= checkIn) return out;
  let cur = checkIn;
  let guard = 0;
  while (cur < checkOut && guard < 30) {
    out.push(cur);
    cur = addDaysIso(cur, 1);
    guard += 1;
  }
  return out;
}

export function findLocationById(id: string): ResortLocation {
  return RESORT_LOCATIONS.find((l) => l.id === id) ?? RESORT_LOCATIONS[0];
}
