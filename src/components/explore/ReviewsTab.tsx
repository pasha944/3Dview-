import { useState } from 'react';
import { Loader2, Star, Trash2, Edit3 } from 'lucide-react';
import type { ResortLocation } from '../../data/destinations';
import { useFirebase } from '../../firebase/FirebaseProvider';
import {
  computeRatingSummary,
  createReview,
  deleteReview,
  updateReview,
  type ReviewRecord,
} from '../../services/resortService';

interface ReviewsTabProps {
  location: ResortLocation;
  reviews: ReviewRecord[];
  onRefresh: () => Promise<void>;
}

function StarRow({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          style={{ width: size, height: size }}
          className={
            n <= Math.round(rating)
              ? 'fill-[#c5a15b] text-[#c5a15b]'
              : 'text-[#c8bba7]/35'
          }
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function ReviewsTab({ location, reviews, onRefresh }: ReviewsTabProps) {
  const { user, signInWithGoogle, authBusy } = useFirebase();
  const locReviews = reviews.filter((r) => r.locationId === location.id);
  const summary = computeRatingSummary(locReviews);

  const [rating, setRating] = useState<number>(5);
  const [visitType, setVisitType] = useState<'stay' | 'dining' | 'spa' | 'event'>('stay');
  const [restaurantId, setRestaurantId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    let currentUser = user;
    if (!currentUser) {
      currentUser = await signInWithGoogle();
      if (!currentUser) return;
    }

    if (!currentUser.emailVerified) {
      setError('Please sign in with a verified Google account to publish a review.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await updateReview(editingId, { rating, visitType, title, comment });
        setNotice('Your review has been updated.');
      } else {
        await createReview({
          authorUid: currentUser.uid,
          authorName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Guest',
          locationId: location.id,
          restaurantId: visitType === 'dining' ? restaurantId : '',
          visitType,
          rating,
          title,
          comment,
        });
        setNotice('Thank you — your review is now live.');
      }
      setEditingId(null);
      setTitle('');
      setComment('');
      setRating(5);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Could not save review. Please check all fields and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (r: ReviewRecord) => {
    setEditingId(r.id);
    setRating(r.rating);
    setVisitType(r.visitType);
    setRestaurantId(r.restaurantId ?? '');
    setTitle(r.title);
    setComment(r.comment);
    setNotice(null);
    setError(null);
  };

  const handleDelete = async (reviewId: string) => {
    setError(null);
    try {
      await deleteReview(reviewId);
      if (editingId === reviewId) {
        setEditingId(null);
        setTitle('');
        setComment('');
      }
      await onRefresh();
    } catch {
      setError('Unable to delete review right now.');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left summary + review form */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5 sm:p-6">
          <p className="text-[11px] font-medium tracking-[0.18em] text-[#c5a15b]">
            Guest ratings
          </p>
          <div className="mt-3 flex items-baseline gap-3">
            <span className="font-display text-4xl font-extrabold text-[#f3efe5]">
              {summary.count > 0 ? summary.average.toFixed(1) : '—'}
            </span>
            <div className="space-y-1">
              <StarRow rating={summary.average} size={15} />
              <p className="text-xs text-[#c8bba7]">
                {summary.count === 0
                  ? 'No reviews yet — be the first guest to share'
                  : `${summary.count} verified ${summary.count === 1 ? 'review' : 'reviews'}`}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-2 border-t border-[#f3efe5]/10 pt-4">
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = summary.breakdown[star];
              const pct = summary.count > 0 ? Math.round((count / summary.count) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs text-[#c8bba7]">
                  <span className="w-7 tabular-nums">{star}★</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#0b231f]">
                    <div
                      className="h-full bg-[#c5a15b] transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-7 text-right tabular-nums">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Review composer */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-lg font-bold text-[#f3efe5]">
              {editingId ? 'Edit your review' : 'Write a review'}
            </h4>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setTitle('');
                  setComment('');
                }}
                className="text-xs text-[#c8bba7] underline underline-offset-4 hover:text-[#f3efe5]"
              >
                Cancel edit
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#c8bba7]">Your rating</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  aria-label={`Rate ${n} stars`}
                  className="rounded-sm p-1 transition-transform hover:scale-110"
                >
                  <Star
                    className={`h-6 w-6 ${
                      n <= rating ? 'fill-[#c5a15b] text-[#c5a15b]' : 'text-[#c8bba7]/40'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs text-[#c8bba7]">
              <span>Experience type</span>
              <select
                value={visitType}
                onChange={(e) =>
                  setVisitType(e.target.value as 'stay' | 'dining' | 'spa' | 'event')
                }
                className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
              >
                <option value="stay">Hotel Stay</option>
                <option value="dining">Restaurant Dining</option>
                <option value="spa">Spa & Wellness</option>
                <option value="event">Special Occasion</option>
              </select>
            </label>

            {visitType === 'dining' && (
              <label className="space-y-1.5 text-xs text-[#c8bba7]">
                <span>Restaurant</span>
                <select
                  value={restaurantId}
                  onChange={(e) => setRestaurantId(e.target.value)}
                  className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
                >
                  <option value="">General dining</option>
                  {location.restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <label className="block space-y-1.5 text-xs text-[#c8bba7]">
            <span>Headline</span>
            <input
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Summarize your visit"
              className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5 text-xs text-[#c8bba7]">
            <span className="flex items-center justify-between gap-2">
              <span>Your review</span>
              <span
                className={
                  comment.trim().length >= 10 ? 'text-emerald-300/90' : 'text-[#c8bba7]/65'
                }
              >
                {comment.trim().length >= 10
                  ? `${comment.trim().length} / 1000`
                  : `${comment.trim().length} / 10 min chars`}
              </span>
            </span>
            <textarea
              rows={3}
              required
              minLength={10}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share details on architecture, service, rooms, or dining…"
              className="w-full rounded-sm border border-[#f3efe5]/20 bg-[#0b231f] px-3 py-2 text-sm text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
            />
          </label>

          {error && <p className="text-xs text-rose-300">{error}</p>}
          {notice && <p className="text-xs text-emerald-300">{notice}</p>}

          <button
            type="submit"
            disabled={submitting || authBusy}
            className="btn-tactile w-full rounded-sm bg-[#c5a15b] px-5 py-2.5 text-sm font-semibold text-[#141a18] hover:bg-[#f3efe5] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Saving…</span>
              </>
            ) : (
              <span>
                {editingId
                  ? 'Save changes'
                  : user
                    ? 'Publish review'
                    : 'Sign in & publish review'}
              </span>
            )}
          </button>
        </form>
      </div>

      {/* Right live review feed */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex items-center justify-between">
          <h4 className="font-display text-xl font-bold text-[#f3efe5]">
            Reviews for {location.name}
          </h4>
          <span className="text-xs text-[#c8bba7]">{locReviews.length} total</span>
        </div>

        {locReviews.length === 0 ? (
          <div className="rounded-sm border border-dashed border-[#f3efe5]/20 bg-[#0f302b]/60 p-8 text-center text-sm text-[#c8bba7]">
            No guest reviews have been published for {location.name} yet. Share your
            thoughts on the left to start the conversation.
          </div>
        ) : (
          <div className="space-y-3.5">
            {locReviews.map((rev) => {
              const isAuthor = user?.uid === rev.authorUid;
              const restaurantName = rev.restaurantId
                ? location.restaurants.find((r) => r.id === rev.restaurantId)?.name
                : null;
              return (
                <article
                  key={rev.id}
                  className="space-y-2.5 rounded-sm border border-[#f3efe5]/14 bg-[#0f302b] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StarRow rating={rev.rating} />
                        <span className="text-[11px] uppercase tracking-[0.14em] text-[#c5a15b]">
                          {rev.visitType}
                          {restaurantName ? ` · ${restaurantName}` : ''}
                        </span>
                      </div>
                      <h5 className="font-display text-base font-bold text-[#f3efe5]">
                        {rev.title}
                      </h5>
                    </div>

                    {isAuthor && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEdit(rev)}
                          aria-label="Edit review"
                          className="rounded-sm border border-[#f3efe5]/16 p-1.5 text-[#c8bba7] hover:border-[#c5a15b] hover:text-[#f3efe5]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(rev.id)}
                          aria-label="Delete review"
                          className="rounded-sm border border-[#f3efe5]/16 p-1.5 text-[#c8bba7] hover:border-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed text-[#f3efe5]/85">
                    {rev.comment}
                  </p>

                  <p className="text-xs text-[#c8bba7]">
                    {rev.authorName}
                    {rev.createdAt?.toDate
                      ? ` · ${rev.createdAt.toDate().toLocaleDateString()}`
                      : ''}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
