"use client";

import { useState } from "react";
import { GoogleReviewsCard } from "@/components/partners/GoogleReviewsCard";
import { PartnerForm } from "@/components/partners/PartnerForm";
import { addHomePartner, removeHomePartner, requestPartnerQuote, updateHomePartner } from "@/lib/data";
import { PARTNER_CATEGORIES } from "@/lib/partners";
import type { PlaceDetails } from "@/lib/places";
import type { Partner } from "@/lib/types";

function websiteHref(value: string) {
  if (!value) return "";
  return value.startsWith("http") ? value : `https://${value}`;
}

export function PartnersPanel({
  partners,
  homeId,
  homeCity,
  homeState,
  agentName,
  demo,
  onReload,
}: {
  partners: Partner[];
  homeId: string;
  homeCity?: string | null;
  homeState?: string | null;
  agentName: string;
  demo?: boolean;
  onReload: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [quote, setQuote] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [partnerMessage, setPartnerMessage] = useState("");
  const [partnerSent, setPartnerSent] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [live, setLive] = useState<PlaceDetails | null>(null);
  const [staleLink, setStaleLink] = useState(false);

  const active = partners.find((partner) => partner.id === activeId) ?? null;
  const filtered = partners.filter((partner) => {
    const matchesCat = cat === "All" || partner.category === cat;
    const matchesQuery = partner.name.toLowerCase().includes(query.toLowerCase());
    return matchesCat && matchesQuery;
  });
  const mine = filtered.filter((partner) => partner.addedByMe);
  const recommended = filtered.filter((partner) => !partner.addedByMe);
  const linked = Boolean(active?.googlePlaceId) && !staleLink;
  const callPhone = active?.phone || live?.nationalPhoneNumber || "";
  const website = active?.website || live?.websiteUri || "";

  if (active) {
    return (
      <div className="tab active" id="tab-partners">
        <div className="phd">
          <button
            type="button"
            className="back-btn"
            onClick={() => {
              setActiveId(null);
              setLive(null);
              setStaleLink(false);
              setEditing(false);
            }}
            style={{ background: "none", border: "none", color: "#fff" }}
          >
            ← Back
          </button>
          <div style={{ color: "#fff", fontSize: 16, fontWeight: 600, marginTop: 8 }}>{active.name}</div>
          <div style={{ color: "rgba(255,255,255,.6)", fontSize: 12 }}>
            {active.sampleData ? "Sample data · " : ""}
            {active.meta}
          </div>
        </div>
        {active.discount ? (
          <div className="discount-card" style={{ marginTop: 8 }}>
            <div className="discount-title">{active.discount} partner discount</div>
            <div style={{ fontSize: 11, color: "#3B6D11", opacity: 0.8, marginTop: 2 }}>Say &quot;Toft&quot; when booking</div>
          </div>
        ) : active.addedByMe ? null : (
          <div className="discount-card" style={{ marginTop: 8 }}>
            <div style={{ fontSize: 11, color: "#3B6D11" }}>Say &quot;Toft&quot; when booking</div>
          </div>
        )}
        <div className="action-row">
          {callPhone ? (
            <a className="action-btn" href={`tel:${callPhone}`}>
              Call
            </a>
          ) : (
            <span className="action-btn" style={{ opacity: 0.5 }}>
              Call
            </span>
          )}
          {website ? (
            <a className="action-btn" href={websiteHref(website)} target="_blank" rel="noreferrer">
              Website
            </a>
          ) : (
            <span className="action-btn" style={{ opacity: 0.5 }}>
              Website
            </span>
          )}
          {active.addedByMe ? (
            <button type="button" className="action-btn" onClick={() => setEditing(true)}>
              Edit
            </button>
          ) : (
            <>
              <button type="button" className="action-btn" onClick={() => setMessageOpen(true)}>
                Message
              </button>
              <button type="button" className="action-btn" onClick={() => setQuote(true)}>
                Request Quote
              </button>
            </>
          )}
        </div>
        {active.addedByMe ? (
          <div className="bio-card">
            <div className="bio-label">My notes</div>
            <div className="bio-text">{active.notes || active.about || "No notes yet."}</div>
          </div>
        ) : (
          <>
            <div className="bio-card">
              <div className="bio-label">About</div>
              <div className="bio-text">{active.about}</div>
            </div>
            {active.endorsement ? (
              <div className="endorse-card">
                <div className="endorse-text">&ldquo;{active.endorsement}&rdquo;</div>
              </div>
            ) : null}
          </>
        )}
        {linked && active.googlePlaceId ? (
          <GoogleReviewsCard
            placeId={active.googlePlaceId}
            checkedAt={active.googlePlaceIdCheckedAt}
            demo={demo}
            sampleData={active.sampleData}
            onStale={() => setStaleLink(true)}
            onLiveDetails={setLive}
            onPlaceIdRefresh={(nextId) => {
              if (!active.addedByMe) return;
              void updateHomePartner({
                id: active.id,
                homeId,
                name: active.name,
                category: active.category,
                phone: active.phone,
                notes: active.notes || active.about || "",
                googlePlaceId: nextId,
                googlePlaceIdCheckedAt: new Date().toISOString(),
              }).then(() => onReload());
            }}
          />
        ) : (
          <div className="google-unlinked-card">
            <p>Link their Google profile to see their rating and reviews.</p>
            {active.addedByMe ? (
              <button type="button" className="login-btn" onClick={() => setEditing(true)}>
                Link Google profile
              </button>
            ) : null}
          </div>
        )}
        {active.addedByMe ? (
          <div style={{ padding: "8px 14px 24px" }}>
            <button type="button" className="login-demo-btn" onClick={() => setRemoveOpen(true)}>
              Remove partner
            </button>
          </div>
        ) : null}
        {messageOpen ? (
          <Sheet title={`Message ${active.name}`} onClose={() => setMessageOpen(false)}>
            <textarea className="caf-textarea" value={partnerMessage} onChange={(e) => setPartnerMessage(e.target.value)} placeholder="Write a message" />
            <button
              type="button"
              className="login-btn"
              onClick={async () => {
                if (!partnerMessage.trim()) return;
                await requestPartnerQuote({ homeId, partnerName: active.name, message: partnerMessage });
                setPartnerSent(true);
              }}
            >
              {partnerSent ? "Sent" : "Send"}
            </button>
          </Sheet>
        ) : null}
        {quote ? (
          <Sheet title={`Request quote · ${active.name}`} onClose={() => setQuote(false)}>
            <QuoteForm
              onSubmit={async (message) => {
                await requestPartnerQuote({ homeId, partnerName: active.name, message });
                setQuote(false);
              }}
            />
          </Sheet>
        ) : null}
        {editing ? (
          <Sheet title="Edit partner" onClose={() => setEditing(false)}>
            <PartnerForm
              initial={{
                name: active.name,
                category: active.category,
                phone: active.phone,
                notes: active.notes || active.about || "",
                googlePlaceId: staleLink ? null : active.googlePlaceId,
                googlePlaceName: active.name,
              }}
              phoneAlwaysOptional
              city={homeCity}
              state={homeState}
              demo={demo}
              submitLabel="Save partner"
              onSubmit={async (value) => {
                await updateHomePartner({
                  id: active.id,
                  homeId,
                  name: value.name,
                  category: value.category,
                  phone: value.phone,
                  notes: value.notes,
                  googlePlaceId: value.googlePlaceId,
                });
                setEditing(false);
                setStaleLink(false);
                await onReload();
              }}
            />
          </Sheet>
        ) : null}
        {removeOpen ? (
          <div className="install-modal" onClick={() => setRemoveOpen(false)}>
            <div className="install-card" onClick={(event) => event.stopPropagation()}>
              <h2>Remove {active.name}?</h2>
              <p style={{ fontSize: 13, color: "#3D4B5C", margin: "10px 0 16px" }}>They come off your partners list.</p>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="login-btn"
                  onClick={async () => {
                    await removeHomePartner(active.id);
                    setRemoveOpen(false);
                    setActiveId(null);
                    await onReload();
                  }}
                >
                  Remove partner
                </button>
                <button type="button" className="login-demo-btn" onClick={() => setRemoveOpen(false)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="tab active" id="tab-partners">
      <div className="phd">
        <div className="phd-title">Trusted Partners</div>
        <div className="phd-sub">Curated by {agentName}</div>
      </div>
      <div style={{ padding: "10px 14px" }}>
        <input className="login-input" placeholder="Search partners" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="s-tabs">
        {PARTNER_CATEGORIES.map((item) => (
          <button key={item} type="button" className={`s-tab ${cat === item ? "active" : ""}`} onClick={() => setCat(item)}>
            {item}
          </button>
        ))}
      </div>
      {mine.length ? (
        <>
          <div className="sl">My partners (Added by me)</div>
          <div className="pcard">
            {mine.map((partner) => (
              <PartnerRow key={partner.id} partner={partner} onOpen={() => setActiveId(partner.id)} />
            ))}
          </div>
        </>
      ) : null}
      <div className="sl">From your agent</div>
      <div className="pcard">
        {recommended.map((partner) => (
          <PartnerRow key={partner.id} partner={partner} onOpen={() => setActiveId(partner.id)} showDiscount />
        ))}
      </div>
      <button type="button" className="add-btn-dashed" onClick={() => setAdding(true)}>
        + Add your own partner
      </button>
      {adding ? (
        <Sheet title="Add your own partner" onClose={() => setAdding(false)}>
          <PartnerForm
            phoneAlwaysOptional
            city={homeCity}
            state={homeState}
            demo={demo}
            submitLabel="Save partner"
            onSubmit={async (value) => {
              const saved = await addHomePartner({
                homeId,
                name: value.name,
                category: value.category,
                phone: value.phone,
                notes: value.notes,
                googlePlaceId: value.googlePlaceId,
              });
              setAdding(false);
              await onReload();
              setActiveId(saved.id);
            }}
          />
        </Sheet>
      ) : null}
    </div>
  );
}

function PartnerRow({ partner, onOpen, showDiscount }: { partner: Partner; onOpen: () => void; showDiscount?: boolean }) {
  return (
    <button type="button" className="prow" onClick={onOpen} style={{ width: "100%", background: "transparent", border: "none", textAlign: "left" }}>
      <div className="pavatar">{partner.initials}</div>
      <div className="pinfo">
        <div className="pname">{partner.name}</div>
        <div className="pmeta">
          {partner.sampleData ? "Sample data · " : ""}
          {partner.meta}
        </div>
        {partner.googlePlaceId ? <div className="psee-reviews">See Google reviews</div> : null}
      </div>
      {showDiscount && partner.discount ? <span className="disc-badge">{partner.discount}</span> : null}
    </button>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-card" onClick={(event) => event.stopPropagation()}>
        <div className="custom-app-header">
          <div style={{ color: "#fff", fontWeight: 700 }}>{title}</div>
          <button type="button" className="custom-app-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div style={{ padding: 16 }}>{children}</div>
      </div>
    </div>
  );
}

function QuoteForm({ onSubmit }: { onSubmit: (message: string) => Promise<void> }) {
  const [message, setMessage] = useState("Please send a quote for service at my home.");
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        await onSubmit(message);
      }}
    >
      <textarea className="caf-textarea" value={message} onChange={(e) => setMessage(e.target.value)} />
      <button type="submit" className="login-btn">
        Send request
      </button>
    </form>
  );
}
