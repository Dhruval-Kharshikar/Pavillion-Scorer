import { User } from 'firebase/auth';
import batsmanDriveImg from '../assets/images/avatar_batsman_drive_1798220153813.jpg';
import fastBowlerImg from '../assets/images/avatar_fast_bowler_1798220133995.jpg';
import keeperCaptainImg from '../assets/images/avatar_wicketkeeper_captain_1798220135294.jpg';
import goldenWillowImg from '../assets/images/avatar_golden_willow_1798220137428.jpg';
import stadiumCrestImg from '../assets/images/avatar_stadium_crest_1798220136457.jpg';
import redCherryImg from '../assets/images/avatar_red_cherry_1798220137202.jpg';

export type AvatarSource = 'google' | 'preset' | 'upload';

export interface RecommendedAvatarPreset {
  id: string;
  label: string;
  role: string;
  src: string;
}

export interface UserProfileData {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  photoURL: string;
  avatarSource: AvatarSource;
  avatarPresetId?: string;
  customAvatarData?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export const RECOMMENDED_AVATARS: RecommendedAvatarPreset[] = [
  {
    id: 'batsman_drive',
    label: 'Opening Batsman',
    role: 'Top Order',
    src: batsmanDriveImg,
  },
  {
    id: 'fast_bowler',
    label: 'Pace Spearhead',
    role: 'Fast Bowler',
    src: fastBowlerImg,
  },
  {
    id: 'wicketkeeper_captain',
    label: 'Keeper Captain',
    role: 'Skipper',
    src: keeperCaptainImg,
  },
  {
    id: 'golden_willow',
    label: 'Willow Crest',
    role: 'Club Emblem',
    src: goldenWillowImg,
  },
  {
    id: 'stadium_crest',
    label: 'Floodlight Stumps',
    role: 'Night Match',
    src: stadiumCrestImg,
  },
  {
    id: 'red_cherry',
    label: 'Crimson Cherry',
    role: 'Test Seam',
    src: redCherryImg,
  },
];

export function getRecommendedAvatarById(
  presetId?: string | null
): RecommendedAvatarPreset | null {
  if (!presetId) return null;
  return RECOMMENDED_AVATARS.find((item) => item.id === presetId) ?? null;
}

export const USERNAME_ALLOWED_REGEX = /^[a-zA-Z0-9@._]{1,40}$/;
export const USERNAME_DISALLOWED_CHARS_REGEX = /[^a-zA-Z0-9@._]/g;
export const USERNAME_ALLOWED_HINT =
  'Username can only contain letters (a-z, A-Z), numbers (0-9), @, ., and _.';

export function sanitizeUsername(raw: string): string {
  return raw.replace(USERNAME_DISALLOWED_CHARS_REGEX, '').slice(0, 40);
}

export function deriveDefaultUsername(
  displayName?: string | null,
  email?: string | null
): string {
  const fromDisplay = displayName ? sanitizeUsername(displayName) : '';
  if (fromDisplay) return fromDisplay;
  const fromEmail = email ? sanitizeUsername(email) : '';
  if (fromEmail) return fromEmail;
  return 'Scorer';
}

export function validateUsername(raw: string): {
  valid: boolean;
  error?: string;
} {
  if (!raw) {
    return { valid: false, error: 'Username cannot be empty.' };
  }
  if (raw.length > 40) {
    return { valid: false, error: 'Username must be 40 characters or fewer.' };
  }
  if (!USERNAME_ALLOWED_REGEX.test(raw)) {
    return { valid: false, error: USERNAME_ALLOWED_HINT };
  }
  return { valid: true };
}

export function resolveUserDisplayName(
  profile: UserProfileData | null | undefined,
  user: User | null | undefined
): string {
  if (profile?.username && USERNAME_ALLOWED_REGEX.test(profile.username)) {
    return profile.username;
  }
  if (profile?.username) {
    const cleaned = sanitizeUsername(profile.username);
    if (cleaned) return cleaned;
  }
  return deriveDefaultUsername(
    profile?.displayName || user?.displayName,
    profile?.email || user?.email
  );
}

export function resolveUserAvatarUrl(
  profile: UserProfileData | null | undefined,
  user: User | null | undefined
): string | null {
  if (profile?.avatarSource === 'upload' && profile.customAvatarData) {
    return profile.customAvatarData;
  }
  if (profile?.avatarSource === 'preset' && profile.avatarPresetId) {
    const preset = getRecommendedAvatarById(profile.avatarPresetId);
    if (preset) return preset.src;
  }
  const googleUrl = profile?.photoURL?.trim() || user?.photoURL?.trim() || '';
  return googleUrl || null;
}

export function getUserInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'S';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
