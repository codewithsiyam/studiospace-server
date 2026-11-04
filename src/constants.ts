export const CATEGORY_SLUGS = [
  "photo-studio",
  "sound-stage",
  "podcast-lounge",
  "music-suite",
  "art-workshop",
] as const;
export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export const CATEGORY_LABELS: Record<CategorySlug, string> = {
  "photo-studio": "Photo Studio",
  "sound-stage": "Film & Sound Stage",
  "podcast-lounge": "Podcast Lounge",
  "music-suite": "Music Suite",
  "art-workshop": "Art Workshop",
};

export const AMENITY_LABELS = {
  "lighting-equipment": "Lighting Equipment",
  "camera-equipment": "Camera Equipment",
  soundproofing: "Soundproofing",
  "green-screen": "Green Screen",
  "cyclorama-wall": "Cyclorama Wall",
  backdrops: "Backdrop Rolls",
  "air-conditioning": "Air Conditioning",
  wifi: "Wi-Fi",
  parking: "Parking",
  "makeup-room": "Makeup Room",
  "dressing-room": "Dressing Room",
  "editing-suite": "Editing Suite",
  "recording-equipment": "Recording Equipment",
  kitchenette: "Kitchenette",
  "power-backup": "Power Backup",
  "accessible-entrance": "Accessible Entrance",
} as const;
export type AmenitySlug = keyof typeof AMENITY_LABELS;
export const AMENITY_SLUGS = Object.keys(AMENITY_LABELS) as [AmenitySlug, ...AmenitySlug[]];

// Creative Studio Match: intended activity -> best matching categories (primary first).
export const ACTIVITY_MATCH = {
  photography: ["photo-studio", "art-workshop"],
  filming: ["sound-stage", "photo-studio"],
  podcasting: ["podcast-lounge", "music-suite"],
  "music-recording": ["music-suite", "podcast-lounge"],
  workshop: ["art-workshop", "photo-studio"],
} as const satisfies Record<string, readonly CategorySlug[]>;
export type ActivitySlug = keyof typeof ACTIVITY_MATCH;
export const ACTIVITY_SLUGS = Object.keys(ACTIVITY_MATCH) as [ActivitySlug, ...ActivitySlug[]];

export const BOOKING_STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const MIN_BOOKING_HOURS = 1;
export const MAX_BOOKING_HOURS = 12;
export const MAX_ADVANCE_DAYS = 180;
