import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type MemberCategory = 'adult' | 'child';

export interface PartyMember {
  name: string;
  category: MemberCategory;
  age: string;
}

export interface GuestPartyProfile {
  fullName: string;
  email: string;
  phone: string;
  idReference: string;
  arrivalNotes: string;
  memberCount: number;
  members: PartyMember[];
  /** Convenience flat list kept in sync for quick UI display */
  memberNames: string[];
  updatedAt: number;
}

const STORAGE_KEY = 'pashas_resort_guest_v1';
const SKIP_KEY = 'pashas_resort_entry_skipped_v1';

interface GuestProfileContextValue {
  guest: GuestPartyProfile | null;
  hasCompletedEntry: boolean;
  entryOpen: boolean;
  openEntryModal: () => void;
  closeEntryModal: () => void;
  skipEntryForSession: () => void;
  saveGuest: (profile: Omit<GuestPartyProfile, 'updatedAt' | 'memberNames'>) => void;
  formatPartyNotes: (maxLength: number, extraNote?: string) => string;
}

const GuestProfileContext = createContext<GuestProfileContextValue | null>(null);

function normalizeMember(raw: unknown, fallbackName: string, isPrimary: boolean): PartyMember {
  if (typeof raw === 'string') {
    return {
      name: (isPrimary ? fallbackName : raw).trim().slice(0, 60) || fallbackName,
      category: 'adult',
      age: '',
    };
  }
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as Partial<PartyMember>;
    const cat: MemberCategory = obj.category === 'child' ? 'child' : 'adult';
    const rawAge = typeof obj.age === 'number' ? String(obj.age) : typeof obj.age === 'string' ? obj.age : '';
    const cleanedAge = rawAge.replace(/[^0-9]/g, '').slice(0, 3);
    return {
      name: (isPrimary ? fallbackName : String(obj.name ?? '')).trim().slice(0, 60) || fallbackName,
      category: isPrimary ? 'adult' : cat,
      age: cleanedAge,
    };
  }
  return { name: fallbackName, category: 'adult', age: '' };
}

function loadStoredGuest(): GuestPartyProfile | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestPartyProfile> & { memberNames?: unknown[] };
    if (typeof parsed.fullName !== 'string' || parsed.fullName.trim().length < 2) {
      return null;
    }
    const primary = parsed.fullName.trim().slice(0, 80);
    const sourceList = Array.isArray(parsed.members)
      ? parsed.members
      : Array.isArray(parsed.memberNames)
        ? parsed.memberNames
        : [primary];

    const count = Math.min(10, Math.max(1, Number(parsed.memberCount) || sourceList.length || 1));
    const members: PartyMember[] = Array.from({ length: count }, (_, idx) =>
      normalizeMember(sourceList[idx], idx === 0 ? primary : `Member ${idx + 1}`, idx === 0),
    );

    return {
      fullName: primary,
      email: typeof parsed.email === 'string' ? parsed.email.trim().slice(0, 160) : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone.trim().slice(0, 32) : '',
      idReference: typeof parsed.idReference === 'string' ? parsed.idReference.trim().slice(0, 60) : '',
      arrivalNotes: typeof parsed.arrivalNotes === 'string' ? parsed.arrivalNotes.trim().slice(0, 200) : '',
      memberCount: count,
      members,
      memberNames: members.map((m) => m.name),
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function formatMemberSummaryLine(m: PartyMember): string {
  const details: string[] = [m.category === 'child' ? 'Child' : 'Adult'];
  if (m.age) details.push(`${m.age}y`);
  return `${m.name} (${details.join(', ')})`;
}

export function GuestProfileProvider({ children }: { children: ReactNode }) {
  const [guest, setGuest] = useState<GuestPartyProfile | null>(() => {
    if (typeof window === 'undefined') return null;
    return loadStoredGuest();
  });

  // Automatically open entry welcome screen on first visit unless already saved or skipped this session
  const [entryOpen, setEntryOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (window.sessionStorage.getItem(SKIP_KEY) === '1') return false;
    } catch {
      // ignore storage restrictions
    }
    return loadStoredGuest() === null;
  });

  const saveGuest = useCallback(
    (profile: Omit<GuestPartyProfile, 'updatedAt' | 'memberNames'>) => {
      const count = Math.min(10, Math.max(1, Math.round(profile.memberCount)));
      const primary = profile.fullName.trim().slice(0, 80);

      const cleanedMembers: PartyMember[] = Array.from({ length: count }, (_, idx) => {
        const src = profile.members[idx];
        const ageClean = (src?.age ?? '').replace(/[^0-9]/g, '').slice(0, 3);
        const category: MemberCategory = idx === 0 ? 'adult' : src?.category === 'child' ? 'child' : 'adult';
        const name = idx === 0 ? primary : (src?.name ?? '').trim().slice(0, 60) || `Member ${idx + 1}`;
        return { name, category, age: ageClean };
      });

      const next: GuestPartyProfile = {
        fullName: primary,
        email: profile.email.trim().slice(0, 160),
        phone: profile.phone.trim().slice(0, 32),
        idReference: profile.idReference.trim().slice(0, 60),
        arrivalNotes: profile.arrivalNotes.trim().slice(0, 200),
        memberCount: count,
        members: cleanedMembers,
        memberNames: cleanedMembers.map((m) => m.name),
        updatedAt: Date.now(),
      };

      setGuest(next);
      setEntryOpen(false);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Fallback when storage is unavailable
      }
    },
    [],
  );

  const openEntryModal = useCallback(() => setEntryOpen(true), []);
  const closeEntryModal = useCallback(() => setEntryOpen(false), []);
  const skipEntryForSession = useCallback(() => {
    setEntryOpen(false);
    try {
      window.sessionStorage.setItem(SKIP_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const formatPartyNotes = useCallback(
    (maxLength: number, extraNote = ''): string => {
      const parts: string[] = [];
      if (guest) {
        const adults = guest.members.filter((m) => m.category === 'adult').length;
        const children = guest.members.length - adults;
        const breakdown = children > 0 ? `${adults} adult${adults === 1 ? '' : 's'}, ${children} child${children === 1 ? '' : 'ren'}` : `${adults} adult${adults === 1 ? '' : 's'}`;
        parts.push(`Party (${guest.memberCount} · ${breakdown}): ${guest.members.map(formatMemberSummaryLine).join(', ')}`);
        if (guest.phone) parts.push(`Phone: ${guest.phone}`);
        if (guest.idReference) parts.push(`ID: ${guest.idReference}`);
        if (guest.arrivalNotes) parts.push(`Arrival: ${guest.arrivalNotes}`);
      }
      const trimmedExtra = extraNote.trim();
      if (trimmedExtra) parts.push(trimmedExtra);
      return parts.join(' | ').slice(0, maxLength);
    },
    [guest],
  );

  const value = useMemo<GuestProfileContextValue>(
    () => ({
      guest,
      hasCompletedEntry: guest !== null,
      entryOpen,
      openEntryModal,
      closeEntryModal,
      skipEntryForSession,
      saveGuest,
      formatPartyNotes,
    }),
    [guest, entryOpen, openEntryModal, closeEntryModal, skipEntryForSession, saveGuest, formatPartyNotes],
  );

  return (
    <GuestProfileContext.Provider value={value}>
      {children}
    </GuestProfileContext.Provider>
  );
}

export function useGuestProfile(): GuestProfileContextValue {
  const ctx = useContext(GuestProfileContext);
  if (!ctx) {
    throw new Error('useGuestProfile must be used inside <GuestProfileProvider>.');
  }
  return ctx;
}
