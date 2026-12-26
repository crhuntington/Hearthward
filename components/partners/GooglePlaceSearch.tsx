"use client";

import { useEffect, useId, useRef, useState } from "react";
import { looksLikePlaceUrl, type PlaceSuggestion } from "@/lib/places";
import { searchGooglePlaces } from "@/lib/places-client";

export type LinkedPlace = {
  placeId: string;
  name: string;
  city: string;
  category: string | null;
};

export function GooglePlaceSearch({
  linked,
  city,
  state,
  demo,
  onLinked,
  onUnlink,
}: {
  linked: LinkedPlace | null;
  city?: string | null;
  state?: string | null;
  demo?: boolean;
  onLinked: (place: LinkedPlace) => void;
  onUnlink: () => void;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [searched, setSearched] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [busy, setBusy] = useState(false);
  const sessionToken = useRef(crypto.randomUUID());
  const pastedUrl = looksLikePlaceUrl(query);

  useEffect(() => {
    if (linked || pastedUrl || query.trim().length < 3) {
      setSuggestions([]);
      setSearched(false);
      setOpen(false);
      return;
    }
    const handle = window.setTimeout(() => {
      setBusy(true);
      void searchGooglePlaces({ query: query.trim(), sessionToken: sessionToken.current, city, state })
        .then((result) => {
          setConfigured(result.configured);
          setSuggestions(result.suggestions);
          setSearched(true);
          setOpen(true);
        })
        .catch(() => {
          setConfigured(false);
          setSuggestions([]);
          setSearched(true);
          setOpen(true);
        })
        .finally(() => setBusy(false));
    }, 300);
    return () => window.clearTimeout(handle);
  }, [query, linked, pastedUrl, city, state]);

  if (linked) {
    return (
      <div className="google-linked-card">
        <div>
          <div className="google-linked-name">{linked.name}</div>
          {linked.city ? <div className="google-linked-city">{linked.city}</div> : null}
          <div className="google-linked-status">Google profile linked</div>
        </div>
        <button type="button" className="google-unlink-btn" onClick={onUnlink}>
          Unlink
        </button>
      </div>
    );
  }

  return (
    <div className="google-search">
      <label className="google-search-label" htmlFor={listId}>
        Find them on Google
      </label>
      <input
        id={listId}
        className="login-input"
        placeholder="Business name and city"
        value={query}
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
      />
      {pastedUrl ? (
        <p className="google-search-hint">Type the business name instead of a link, then pick it from the list.</p>
      ) : null}
      {!configured ? (
        <p className="google-search-hint">Google search isn&apos;t available right now. Fill in the details below without it.</p>
      ) : null}
      {open && !pastedUrl ? (
        <div className="google-suggest-list" role="listbox">
          {busy ? <div className="google-search-hint">Searching…</div> : null}
          {!busy && searched && suggestions.length === 0 ? (
            <p className="google-search-hint">No match on Google. Check the spelling, or fill in the details below without it.</p>
          ) : null}
          {suggestions.map((item) => (
            <button
              key={item.placeId}
              type="button"
              className="google-suggest-item"
              onClick={() => {
                onLinked({
                  placeId: item.placeId,
                  name: item.name,
                  city: item.city,
                  category: item.category,
                });
                setQuery("");
                setSuggestions([]);
                setOpen(false);
                sessionToken.current = crypto.randomUUID();
              }}
            >
              <span className="google-suggest-name">{item.name}</span>
              {item.city ? <span className="google-suggest-city">{item.city}</span> : null}
            </button>
          ))}
          {demo && suggestions.length ? <div className="sample-data-pill">Sample data</div> : null}
          {suggestions.length ? <div className="google-maps-attr">Google Maps</div> : null}
        </div>
      ) : null}
    </div>
  );
}
