"use client";

import { useEffect, useState } from "react";
import { GOOGLE_REVIEWS_NOTICE, isPlaceIdStale, type PlaceDetails } from "@/lib/places";
import { loadGooglePlaceDetails, refreshGooglePlaceId } from "@/lib/places-client";

function stars(rating: number | null) {
  if (rating == null) return "";
  const filled = Math.round(rating);
  return `${"★".repeat(Math.max(0, Math.min(5, filled)))}${"☆".repeat(Math.max(0, 5 - filled))}`;
}

export function GoogleReviewsCard({
  placeId,
  checkedAt,
  demo,
  sampleData,
  onStale,
  onPlaceIdRefresh,
  onLiveDetails,
}: {
  placeId: string;
  checkedAt?: string | null;
  demo?: boolean;
  sampleData?: boolean;
  onStale?: () => void;
  onPlaceIdRefresh?: (nextId: string) => void;
  onLiveDetails?: (details: PlaceDetails) => void;
}) {
  const [details, setDetails] = useState<PlaceDetails | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "empty" | "unavailable" | "stale" | "demo">("loading");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (demo || placeId.startsWith("demo-place-")) {
        if (!cancelled) setStatus("demo");
        return;
      }
      setStatus("loading");
      let id = placeId;
      if (isPlaceIdStale(checkedAt)) {
        const refreshed = await refreshGooglePlaceId(placeId);
        if (!refreshed) {
          if (!cancelled) {
            setStatus("stale");
            onStale?.();
          }
          return;
        }
        if (refreshed !== placeId) onPlaceIdRefresh?.(refreshed);
        id = refreshed;
      }
      const result = await loadGooglePlaceDetails(id);
      if (cancelled) return;
      if ("demo" in result) {
        setStatus("demo");
        return;
      }
      if ("stale" in result) {
        setStatus("stale");
        onStale?.();
        return;
      }
      if ("unavailable" in result) {
        setStatus("unavailable");
        return;
      }
      setDetails(result);
      onLiveDetails?.(result);
      setStatus(result.reviews.length || result.rating != null ? "ready" : "empty");
    }
    void load();
    return () => {
      cancelled = true;
    };
    // Callbacks are invoked for the current partner page only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId, checkedAt, demo]);

  if (status === "stale") return null;

  return (
    <div className="google-reviews-card">
      <div className="google-reviews-head">
        <div className="bio-label">Google reviews</div>
        {sampleData || status === "demo" ? <span className="sample-data-pill">Sample data</span> : null}
      </div>
      {status === "loading" ? <p className="google-reviews-muted">Loading Google reviews…</p> : null}
      {status === "unavailable" ? <p className="google-reviews-muted">Google reviews aren&apos;t loading right now.</p> : null}
      {status === "demo" ? (
        <p className="google-reviews-muted">
          Demo Mode shows a sample preview only. Live Google ratings and reviews load on a signed-in account.
        </p>
      ) : null}
      {status === "empty" ? <p className="google-reviews-muted">No Google reviews yet</p> : null}
      {status === "ready" && details ? (
        <>
          <div className="google-rating-row">
            <span className="google-rating-stars">{stars(details.rating)}</span>
            {details.rating != null ? <span>{details.rating}</span> : null}
            {details.userRatingCount != null ? <span className="google-reviews-muted">{details.userRatingCount} reviews</span> : null}
          </div>
          {details.reviews.length === 0 ? <p className="google-reviews-muted">No Google reviews yet</p> : null}
          {details.reviews.map((review, index) => (
            <article key={`${review.authorName}-${index}`} className="google-review">
              <div className="google-review-top">
                {review.authorPhotoUri ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={review.authorPhotoUri} alt="" className="google-review-photo" />
                ) : (
                  <div className="google-review-photo google-review-photo-fallback">{review.authorName.slice(0, 1)}</div>
                )}
                <div>
                  <div className="google-review-name">{review.authorName}</div>
                  <div className="google-review-meta">
                    {stars(review.rating)} {review.relativeTime}
                  </div>
                </div>
              </div>
              {review.text ? <p className="google-review-text">{review.text}</p> : null}
              {review.translated ? <p className="google-review-translated">Translated by Google</p> : null}
              {review.googleMapsUri ? (
                <a className="google-review-link" href={review.googleMapsUri} target="_blank" rel="noreferrer">
                  Read on Google Maps
                </a>
              ) : null}
            </article>
          ))}
          {details.googleMapsUri ? (
            <a className="google-review-link" href={details.googleMapsUri} target="_blank" rel="noreferrer">
              See all {details.userRatingCount ?? details.reviews.length} reviews on Google Maps
            </a>
          ) : null}
        </>
      ) : null}
      <div className="google-maps-attr">Google Maps</div>
      <p className="google-reviews-notice">{GOOGLE_REVIEWS_NOTICE}</p>
    </div>
  );
}
