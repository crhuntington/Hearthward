"use client";

import { FormEvent, useState } from "react";
import { GooglePlaceSearch, type LinkedPlace } from "@/components/partners/GooglePlaceSearch";
import { PARTNER_FORM_CATEGORIES } from "@/lib/partners";

export type PartnerFormValue = {
  name: string;
  category: string;
  phone: string;
  notes: string;
  website?: string;
  googlePlaceId: string | null;
  googlePlaceName?: string;
  googlePlaceCity?: string;
};

export function PartnerForm({
  initial,
  phoneOptionalWhenLinked,
  phoneAlwaysOptional,
  showNotes = true,
  showWebsite = false,
  city,
  state,
  demo,
  submitLabel,
  onSubmit,
}: {
  initial?: Partial<PartnerFormValue>;
  phoneOptionalWhenLinked?: boolean;
  phoneAlwaysOptional?: boolean;
  showNotes?: boolean;
  showWebsite?: boolean;
  city?: string | null;
  state?: string | null;
  demo?: boolean;
  submitLabel: string;
  onSubmit: (value: PartnerFormValue) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.category || "HVAC");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [website, setWebsite] = useState(initial?.website ?? "");
  const [linked, setLinked] = useState<LinkedPlace | null>(
    initial?.googlePlaceId
      ? {
          placeId: initial.googlePlaceId,
          name: initial.googlePlaceName || initial.name || "Linked business",
          city: initial.googlePlaceCity || "",
          category: initial.category || null,
        }
      : null,
  );
  const [error, setError] = useState<string | null>(null);
  const phoneRequired = !phoneAlwaysOptional && !(phoneOptionalWhenLinked && linked);

  return (
    <form
      onSubmit={async (event: FormEvent) => {
        event.preventDefault();
        if (!name.trim()) {
          setError("Business name is required.");
          return;
        }
        if (phoneRequired && !phone.trim()) {
          setError("Phone is required unless a Google profile is linked.");
          return;
        }
        setError(null);
        await onSubmit({
          name: name.trim(),
          category,
          phone: phone.trim(),
          notes: notes.trim(),
          website: website.trim(),
          googlePlaceId: linked?.placeId ?? null,
          googlePlaceName: linked?.name,
          googlePlaceCity: linked?.city,
        });
      }}
    >
      <GooglePlaceSearch
        linked={linked}
        city={city}
        state={state}
        demo={demo}
        onLinked={(place) => {
          setLinked(place);
          setName(place.name);
          if (place.category) setCategory(place.category);
        }}
        onUnlink={() => setLinked(null)}
      />
      <input
        className="login-input"
        style={{ marginTop: 8 }}
        placeholder="Business name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
      />
      <select className="login-input" style={{ marginTop: 8 }} value={category} onChange={(event) => setCategory(event.target.value)}>
        {PARTNER_FORM_CATEGORIES.map((item) => (
          <option key={item}>{item}</option>
        ))}
        {category && !(PARTNER_FORM_CATEGORIES as readonly string[]).includes(category) ? <option>{category}</option> : null}
      </select>
      <input
        className="login-input"
        style={{ marginTop: 8 }}
        placeholder={phoneAlwaysOptional || linked ? "Leave blank to use the number on Google" : "Phone"}
        value={phone}
        onChange={(event) => setPhone(event.target.value)}
        required={phoneRequired}
      />
      {showWebsite ? (
        <input
          className="login-input"
          style={{ marginTop: 8 }}
          placeholder="Website"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      ) : null}
      {showNotes ? (
        <textarea
          className="caf-textarea"
          style={{ marginTop: 8 }}
          placeholder="Notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
      ) : null}
      {error ? <p style={{ color: "#993C1D", fontSize: 13, marginTop: 8 }}>{error}</p> : null}
      <button type="submit" className="login-btn">
        {submitLabel}
      </button>
    </form>
  );
}
