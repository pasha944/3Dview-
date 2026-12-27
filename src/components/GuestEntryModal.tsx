import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileText,
  Mail,
  Minus,
  Phone,
  Plus,
  User,
  Users,
  X,
} from 'lucide-react';
import { resortConfig } from '../config/resortConfig';
import {
  useGuestProfile,
  type MemberCategory,
  type PartyMember,
} from '../context/GuestProfileContext';
import { useFirebase } from '../firebase/FirebaseProvider';

const MIN_MEMBERS = 1;
const MAX_MEMBERS = 10;

function makeEmptyMember(): PartyMember {
  return { name: '', category: 'adult', age: '' };
}

export function GuestEntryModal({ visible }: { visible: boolean }) {
  const { guest, hasCompletedEntry, closeEntryModal, skipEntryForSession, saveGuest } =
    useGuestProfile();
  const { user } = useFirebase();

  const [fullName, setFullName] = useState(guest?.fullName ?? '');
  const [email, setEmail] = useState(guest?.email ?? '');
  const [phone, setPhone] = useState(guest?.phone ?? '');
  const [idReference, setIdReference] = useState(guest?.idReference ?? '');
  const [arrivalNotes, setArrivalNotes] = useState(guest?.arrivalNotes ?? '');
  const [memberCount, setMemberCount] = useState(guest?.memberCount ?? 2);
  const [members, setMembers] = useState<PartyMember[]>(() => {
    const base = guest?.members ?? [];
    return Array.from({ length: guest?.memberCount ?? 2 }, (_, i) =>
      base[i] ? { ...base[i] } : makeEmptyMember(),
    );
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    const nextName = guest?.fullName || user?.displayName || '';
    const nextEmail = guest?.email || user?.email || '';
    const nextCount = guest?.memberCount ?? 2;
    const base = guest?.members ?? [];
    setFullName(nextName);
    setEmail(nextEmail);
    setPhone(guest?.phone || '');
    setIdReference(guest?.idReference || '');
    setArrivalNotes(guest?.arrivalNotes || '');
    setMemberCount(nextCount);
    setMembers(
      Array.from({ length: nextCount }, (_, i) => {
        if (i === 0) {
          return {
            name: nextName,
            category: 'adult',
            age: base[0]?.age ?? '',
          };
        }
        return base[i] ? { ...base[i] } : makeEmptyMember();
      }),
    );
    setError(null);
  }, [visible, guest, user]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (hasCompletedEntry) closeEntryModal();
        else skipEntryForSession();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, hasCompletedEntry, closeEntryModal, skipEntryForSession]);

  if (!visible) return null;

  const updateCount = (nextRaw: number) => {
    const next = Math.min(MAX_MEMBERS, Math.max(MIN_MEMBERS, nextRaw));
    setMemberCount(next);
    setMembers((prev) =>
      Array.from({ length: next }, (_, i) => {
        if (i === 0) {
          return { name: fullName, category: 'adult', age: prev[0]?.age ?? '' };
        }
        return prev[i] ?? makeEmptyMember();
      }),
    );
    setError(null);
  };

  const handlePrimaryNameChange = (value: string) => {
    setFullName(value);
    setMembers((prev) => {
      const copy = [...prev];
      copy[0] = { ...(copy[0] ?? makeEmptyMember()), name: value, category: 'adult' };
      return copy;
    });
    if (error) setError(null);
  };

  const updateMemberField = <K extends keyof PartyMember>(
    index: number,
    key: K,
    value: PartyMember[K],
  ) => {
    setMembers((prev) => {
      const copy = [...prev];
      copy[index] = { ...(copy[index] ?? makeEmptyMember()), [key]: value };
      return copy;
    });
    if (error) setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const primary = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (primary.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    const finalMembers: PartyMember[] = Array.from({ length: memberCount }, (_, i) => {
      const m = members[i] ?? makeEmptyMember();
      const cleanedAge = m.age.replace(/[^0-9]/g, '').slice(0, 3);
      return {
        name: i === 0 ? primary : m.name.trim(),
        category: i === 0 ? 'adult' : m.category,
        age: cleanedAge,
      };
    });

    const missingIndex = finalMembers.findIndex((m) => m.name.length < 2);
    if (missingIndex !== -1) {
      setError(
        missingIndex === 0
          ? 'Please enter the primary guest name.'
          : `Please enter the name for Member ${missingIndex + 1}.`,
      );
      return;
    }

    const invalidAgeIndex = finalMembers.findIndex((m) => {
      if (!m.age) return false;
      const n = Number(m.age);
      return Number.isNaN(n) || n < 0 || n > 120;
    });
    if (invalidAgeIndex !== -1) {
      setError(`Please enter a valid age (0–120) for Member ${invalidAgeIndex + 1}.`);
      return;
    }

    saveGuest({
      fullName: primary,
      email: trimmedEmail,
      phone: trimmedPhone,
      idReference: idReference.trim(),
      arrivalNotes: arrivalNotes.trim(),
      memberCount,
      members: finalMembers,
    });
  };

  const adultCount = members.filter((m, i) => i === 0 || m.category === 'adult').length;
  const childCount = Math.max(0, memberCount - adultCount);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061513]/88 p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Enter guest details for ${resortConfig.name}`}
    >
      <div className="max-h-[92svh] w-full max-w-3xl overflow-y-auto rounded-sm border border-[#c5a15b]/30 bg-[#0f302b] p-5 text-[#f3efe5] shadow-2xl sm:p-8">
        <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#f3efe5]/12 pb-4">
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#c5a15b]">
              Welcome to {resortConfig.name}
            </p>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#f3efe5] sm:text-3xl">
              {hasCompletedEntry ? 'Update your party details' : 'Enter your guest details'}
            </h2>
            <p className="text-xs leading-relaxed text-[#c8bba7] sm:text-sm">
              Save your contact info, member names, ages, and arrival notes once for instant
              one-step hotel and restaurant bookings.
            </p>
          </div>

          <button
            type="button"
            onClick={hasCompletedEntry ? closeEntryModal : skipEntryForSession}
            aria-label={hasCompletedEntry ? 'Close guest details modal' : 'Browse resort first'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[#f3efe5]/20 text-[#f3efe5] hover:border-[#c5a15b]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Primary Guest Contact */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <label className="space-y-1 text-xs text-[#c8bba7] sm:col-span-3">
              <span className="flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                Primary guest full name *
              </span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                autoFocus
                value={fullName}
                onChange={(e) => handlePrimaryNameChange(e.target.value)}
                placeholder="e.g., Gouse Pasha"
                className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3.5 py-2.5 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/45 focus:border-[#c5a15b] focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs text-[#c8bba7] sm:col-span-2">
              <span className="flex items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                Email address *
              </span>
              <input
                type="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="you@example.com"
                className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3.5 py-2.5 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/45 focus:border-[#c5a15b] focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs text-[#c8bba7]">
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                Phone number
              </span>
              <input
                type="tel"
                maxLength={32}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3.5 py-2.5 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/45 focus:border-[#c5a15b] focus:outline-none"
              />
            </label>
          </div>

          {/* Member Count Stepper + Names, Adult/Child & Age */}
          <div className="space-y-4 rounded-sm border border-[#f3efe5]/14 bg-[#0b231f]/70 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="flex items-center gap-2 text-sm font-semibold text-[#f3efe5]">
                  <Users className="h-4 w-4 text-[#c5a15b]" aria-hidden="true" />
                  Members ({adultCount} {adultCount === 1 ? 'adult' : 'adults'}
                  {childCount > 0 ? `, ${childCount} ${childCount === 1 ? 'child' : 'children'}` : ''})
                </p>
                <p className="text-xs text-[#c8bba7]">
                  Add each member&apos;s name, whether adult or child, and age.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { label: 'Solo', count: 1 },
                    { label: 'Couple', count: 2 },
                    { label: 'Family 4', count: 4 },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateCount(preset.count)}
                    className={`hidden rounded-sm border px-2.5 py-1.5 text-[11px] font-medium transition-colors sm:inline-flex ${
                      memberCount === preset.count
                        ? 'border-[#c5a15b] bg-[#c5a15b] text-[#141a18]'
                        : 'border-[#f3efe5]/18 bg-[#0f302b] text-[#c8bba7] hover:border-[#c5a15b] hover:text-[#f3efe5]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}

                <div className="inline-flex items-center gap-2 rounded-sm border border-[#f3efe5]/20 bg-[#0f302b] p-1">
                  <button
                    type="button"
                    onClick={() => updateCount(memberCount - 1)}
                    disabled={memberCount <= MIN_MEMBERS}
                    aria-label="Decrease member count"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#f3efe5] hover:bg-[#164740] disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span
                    data-testid="member-count"
                    className="w-9 text-center font-display text-lg font-bold tabular-nums text-[#f3efe5]"
                  >
                    {memberCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCount(memberCount + 1)}
                    disabled={memberCount >= MAX_MEMBERS}
                    aria-label="Increase member count"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#f3efe5] hover:bg-[#164740] disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#f3efe5]/10 pt-3.5">
              {Array.from({ length: memberCount }, (_, idx) => {
                const isPrimary = idx === 0;
                const m = members[idx] ?? makeEmptyMember();
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-sm border border-[#f3efe5]/10 bg-[#0f302b]/80 p-2.5 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="sm:col-span-6">
                      <label className="sr-only" htmlFor={`member-name-${idx}`}>
                        Member {idx + 1} name
                      </label>
                      <input
                        id={`member-name-${idx}`}
                        type="text"
                        required
                        minLength={2}
                        maxLength={60}
                        value={isPrimary ? fullName : m.name}
                        onChange={(e) =>
                          isPrimary
                            ? handlePrimaryNameChange(e.target.value)
                            : updateMemberField(idx, 'name', e.target.value)
                        }
                        placeholder={
                          isPrimary
                            ? 'Member 1 (Primary guest name)'
                            : `Member ${idx + 1} full name *`
                        }
                        className="w-full rounded-sm border border-[#f3efe5]/18 bg-[#0b231f] px-3 py-2 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/40 focus:border-[#c5a15b] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center gap-2 sm:col-span-4">
                      {isPrimary ? (
                        <span className="w-full rounded-sm border border-[#c5a15b]/35 bg-[#164740] px-2.5 py-2 text-center text-xs font-medium text-[#c5a15b]">
                          Adult · Primary
                        </span>
                      ) : (
                        <select
                          aria-label={`Member ${idx + 1} category`}
                          value={m.category}
                          onChange={(e) =>
                            updateMemberField(
                              idx,
                              'category',
                              e.target.value as MemberCategory,
                            )
                          }
                          className="w-full rounded-sm border border-[#f3efe5]/18 bg-[#0b231f] px-2.5 py-2 text-xs text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                        >
                          <option value="adult">Adult</option>
                          <option value="child">Child</option>
                        </select>
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <label className="sr-only" htmlFor={`member-age-${idx}`}>
                        Member {idx + 1} age
                      </label>
                      <input
                        id={`member-age-${idx}`}
                        type="number"
                        min={0}
                        max={120}
                        inputMode="numeric"
                        value={m.age}
                        onChange={(e) =>
                          updateMemberField(
                            idx,
                            'age',
                            e.target.value.replace(/[^0-9]/g, '').slice(0, 3),
                          )
                        }
                        placeholder="Age"
                        className="w-full rounded-sm border border-[#f3efe5]/18 bg-[#0b231f] px-2.5 py-2 text-xs text-[#f3efe5] placeholder:text-[#c8bba7]/40 focus:border-[#c5a15b] focus:outline-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ID Reference & Special Arrival Notes */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-[#c8bba7]">
              <span className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[#c5a15b]" aria-hidden="true" />
                ID reference (optional, kept on device)
              </span>
              <input
                type="text"
                maxLength={60}
                value={idReference}
                onChange={(e) => setIdReference(e.target.value)}
                placeholder="e.g., Passport / License last 4 digits"
                className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3.5 py-2.5 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/45 focus:border-[#c5a15b] focus:outline-none"
              />
            </label>

            <label className="space-y-1 text-xs text-[#c8bba7]">
              <span>Special arrival notes (optional)</span>
              <input
                type="text"
                maxLength={200}
                value={arrivalNotes}
                onChange={(e) => setArrivalNotes(e.target.value)}
                placeholder="Early check-in, pickup, celebration, allergies…"
                className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3.5 py-2.5 text-sm text-[#f3efe5] placeholder:text-[#c8bba7]/45 focus:border-[#c5a15b] focus:outline-none"
              />
            </label>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-sm border border-amber-400/35 bg-amber-950/45 p-3 text-xs text-amber-100">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[#f3efe5]/12 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-[#c8bba7]/80">
              Book instantly without sign-in. Stored locally and editable anytime.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={hasCompletedEntry ? closeEntryModal : skipEntryForSession}
                className="rounded-sm border border-[#f3efe5]/20 px-4 py-3 text-xs font-medium text-[#f3efe5] hover:border-[#c5a15b]"
              >
                {hasCompletedEntry ? 'Cancel' : 'Browse first'}
              </button>
              <button
                type="submit"
                className="btn-tactile flex-1 rounded-sm bg-[#f3efe5] px-6 py-3 text-sm font-semibold text-[#123c36] hover:bg-[#c5a15b] hover:text-[#141a18] sm:flex-initial"
              >
                <span>
                  {hasCompletedEntry ? 'Save party details' : `Enter ${resortConfig.name}`}
                </span>
                <ArrowRight className="btn-arrow h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
