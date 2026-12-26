"use client";

const ITEMS = [
  { key: "home", label: "Confirm your home", tab: "profile" as const },
  { key: "maint", label: "Review maintenance schedule", tab: "maint" as const },
  { key: "value", label: "Add your mortgage", tab: "value" as const },
  { key: "message", label: "Message your agent", tab: "home" as const },
  { key: "docs", label: "Upload a document", tab: "profile" as const },
  { key: "partners", label: "Add a trusted partner", tab: "partners" as const },
];

export function GettingStarted({
  state,
  onGo,
  onMessage,
  onReplay,
  onDismiss,
}: {
  state: Record<string, boolean>;
  onGo: (tab: "home" | "maint" | "value" | "partners" | "profile") => void;
  onMessage?: () => void;
  onReplay: () => void;
  onDismiss: () => void;
}) {
  const done = ITEMS.filter((item) => state[item.key]).length;
  return (
    <div className="card card-pad" id="getting-started">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <b style={{ color: "#22303E" }}>Getting Started</b>
        <span style={{ fontSize: 12, color: "#8C8478" }}>
          {done} of {ITEMS.length}
        </span>
      </div>
      {ITEMS.map((item) => {
        const complete = Boolean(state[item.key]);
        return (
          <div key={item.label} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: "1px solid #E4DED4" }}>
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: "50%",
                border: "1.5px solid #E4DED4",
                flex: "none",
                background: complete ? "#3F7A3A" : "transparent",
                color: "#fff",
                display: "grid",
                placeItems: "center",
                fontSize: 11,
              }}
            >
              {complete ? "✓" : ""}
            </span>
            <span style={{ flex: 1, fontSize: 13, color: complete ? "#8C8478" : "#22303E" }}>{item.label}</span>
            {complete ? (
              <span className="getting-started-done">Done</span>
            ) : (
              <button type="button" onClick={() => { if (item.key === "message" && onMessage) onMessage(); else onGo(item.tab); }} style={{ background: "none", border: "none", color: "#C4694A", fontWeight: 600, minHeight: 32 }}>
                Start
              </button>
            )}
          </div>
        );
      })}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
        <button type="button" onClick={onReplay} style={{ background: "none", border: "none", color: "#8C8478", fontWeight: 600 }}>
          Replay tour
        </button>
        <button type="button" onClick={onDismiss} style={{ background: "none", border: "none", color: "#8C8478", fontWeight: 600 }}>
          Dismiss
        </button>
      </div>
    </div>
  );
}
