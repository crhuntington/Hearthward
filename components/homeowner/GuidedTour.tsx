"use client";

const HOMEOWNER_STOPS = [
  { title: "Your agent, one tap away", body: "Call or message James anytime. His tips and market updates show up here too." },
  { title: "Your home's value", body: "Equity, balance, and rate at a glance, plus the estimated value of the house." },
  { title: "What's coming up", body: "Your next tasks. Mark one done and Toft logs it with your name and time." },
  { title: "Maintenance", body: "Every system in your home, with an editable schedule and a full service history." },
  { title: "Value", body: "Freddie Mac market rates, an equity calculator, and a one-tap note to your agent." },
  { title: "Trusted partners", body: "Pros your agent vouches for, plus the partners you add yourself." },
  { title: "Profile", body: "Home details, documents, shared access, and connected agent or lender." },
];

export function GuidedTour({
  step,
  onBack,
  onNext,
  onSkip,
}: {
  step: number;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  const stop = HOMEOWNER_STOPS[step] ?? HOMEOWNER_STOPS[0];
  const last = step >= HOMEOWNER_STOPS.length - 1;
  return (
    <div className="tour-overlay" role="dialog" aria-label="Guided tour">
      <div className="tour-card">
        <div className="tour-dots">
          {HOMEOWNER_STOPS.map((_, index) => (
            <i key={index} className={index === step ? "on" : ""} />
          ))}
        </div>
        <div style={{ fontSize: 11, fontWeight: 700, color: "#8C8478", letterSpacing: ".06em", textTransform: "uppercase" }}>
          Tour · {step + 1} of {HOMEOWNER_STOPS.length}
        </div>
        <h4 style={{ margin: 0, fontSize: 16, color: "#22303E" }}>{stop.title}</h4>
        <p style={{ margin: 0, color: "#6E675D", fontSize: 13, lineHeight: 1.5 }}>{stop.body}</p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <button type="button" className="pill-btn" onClick={onSkip}>
            {last ? "Done" : "Skip"}
          </button>
          <div style={{ display: "flex", gap: 8 }}>
            {step > 0 ? (
              <button type="button" className="pill-btn" onClick={onBack}>
                Back
              </button>
            ) : null}
            <button type="button" className="login-btn" style={{ minHeight: 40, padding: "8px 14px" }} onClick={last ? onSkip : onNext}>
              {last ? "Done" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export const TOUR_STOP_COUNT = HOMEOWNER_STOPS.length;
