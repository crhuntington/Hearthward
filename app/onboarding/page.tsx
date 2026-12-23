"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { InstallPanel } from "@/components/InstallPanel";
import { HOME_SYSTEMS, templatesForSystems } from "@/lib/catalog";
import {
  completeAgentOnboarding,
  completeHomeownerOnboarding,
  completeLenderOnboarding,
  destinationForProfile,
  getSessionInfo,
} from "@/lib/data";
import type { Profile } from "@/lib/types";

export default function OnboardingPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    getSessionInfo().then((session) => {
      if (!session.profile) {
        router.replace("/login");
        return;
      }
      if (session.profile.onboarding_completed) {
        router.replace(destinationForProfile(session.profile));
        return;
      }
      setProfile(session.profile);
    });
  }, [router]);

  if (!profile) {
    return <div className="login-screen">Preparing onboarding…</div>;
  }
  if (profile.role === "agent") return <AgentOnboarding profile={profile} />;
  if (profile.role === "lender") return <LenderOnboarding profile={profile} />;
  return <HomeownerOnboarding profile={profile} />;
}

function HomeownerOnboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [address, setAddress] = useState("123 Maple Street");
  const [city, setCity] = useState("Salt Lake City");
  const [state, setState] = useState("UT");
  const [zip, setZip] = useState("84105");
  const [homeName, setHomeName] = useState("The Maple House");
  const [beds, setBeds] = useState("4");
  const [baths, setBaths] = useState("2.5");
  const [sqft, setSqft] = useState("2340");
  const [yearBuilt, setYearBuilt] = useState("1998");
  const [enabled, setEnabled] = useState<Record<string, boolean>>(
    Object.fromEntries(HOME_SYSTEMS.map((item) => [item.key, item.defaultEnabled])),
  );
  const [rate, setRate] = useState("4.875");
  const [balance, setBalance] = useState("300000");
  const [share, setShare] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const enabledKeys = useMemo(() => HOME_SYSTEMS.filter((item) => enabled[item.key]).map((item) => item.key), [enabled]);
  const steps = ["Welcome", "Your home", "Home systems", "Mortgage", "Stay on top"];

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      await completeHomeownerOnboarding({
        fullName,
        phone,
        homeName,
        address,
        city,
        state,
        zip,
        yearBuilt: yearBuilt ? Number(yearBuilt) : null,
        sqft: sqft ? Number(sqft) : null,
        homeType: "Single family",
        enabledKeys,
        mortgageBalance: balance ? Number(balance) : null,
        interestRate: rate ? Number(rate) : null,
        bedrooms: beds ? Number(beds) : null,
        bathrooms: baths ? Number(baths) : null,
        estimatedValue: 487200,
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your home.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100dvh", background: "#F7F4EF", padding: "22px 22px 28px", maxWidth: 430, margin: "0 auto" }}>
      <div style={{ display: "flex", gap: 4, marginBottom: 16 }}>
        {steps.map((label, index) => (
          <i key={label} style={{ flex: 1, height: 4, borderRadius: 2, background: index <= step ? "#C4694A" : "#E4DED4" }} />
        ))}
      </div>
      <div style={{ fontSize: 12, color: "#6E675D", fontWeight: 600, textTransform: "uppercase" }}>
        {steps[step]} · {step + 1} of {steps.length}
      </div>
      {step === 0 ? (
        <section>
          <div style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 12, marginTop: 24 }}>
            <div className="avatar lg" style={{ width: 76, height: 76, fontSize: 24 }}>
              JM
            </div>
            <span className="badge bo">From your agent</span>
            <h2 style={{ fontSize: 24 }}>James Monroe set up Toft for your new home</h2>
            <p style={{ color: "#6E675D" }}>Maintenance reminders, your home&apos;s value, and trusted local pros in one place.</p>
          </div>
          <Field label="Full name" value={fullName} onChange={setFullName} />
          <Field label="Phone" value={phone} onChange={setPhone} />
        </section>
      ) : null}
      {step === 1 ? (
        <section>
          <h2 style={{ fontSize: 24, margin: "12px 0" }}>Is this your home?</h2>
          <Field label="Address" value={address} onChange={setAddress} />
          <Field label="What do you call it?" value={homeName} onChange={setHomeName} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <Field label="City" value={city} onChange={setCity} />
            <Field label="State" value={state} onChange={setState} />
            <Field label="ZIP" value={zip} onChange={setZip} />
            <Field label="Built" value={yearBuilt} onChange={setYearBuilt} />
            <Field label="Beds" value={beds} onChange={setBeds} />
            <Field label="Baths" value={baths} onChange={setBaths} />
            <Field label="Sq ft" value={sqft} onChange={setSqft} />
          </div>
        </section>
      ) : null}
      {step === 2 ? (
        <section>
          <h2 style={{ fontSize: 24, margin: "12px 0" }}>What does your home have?</h2>
          <p style={{ color: "#6E675D", marginBottom: 12 }}>Tap everything that applies, including Chimney & Fireplace and Sprinkler & Irrigation.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {HOME_SYSTEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setEnabled((current) => ({ ...current, [item.key]: !current[item.key] }))}
                style={{
                  borderRadius: 999,
                  padding: "8px 13px",
                  border: "1px solid #E4DED4",
                  background: enabled[item.key] ? "#22303E" : "#fff",
                  color: enabled[item.key] ? "#fff" : "#22303E",
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
          <div className="card" style={{ margin: "12px 0", padding: 14, display: "flex", justifyContent: "space-between" }}>
            <span>Tasks we&apos;ll schedule</span>
            <b style={{ color: "#C4694A" }}>{templatesForSystems(enabledKeys).length}</b>
          </div>
        </section>
      ) : null}
      {step === 3 ? (
        <section>
          <h2 style={{ fontSize: 24, margin: "12px 0" }}>Add your mortgage</h2>
          <p style={{ color: "#6E675D" }}>Optional. It lets you see your equity grow.</p>
          <Field label="Interest rate (%)" value={rate} onChange={setRate} />
          <Field label="Current balance ($)" value={balance} onChange={setBalance} />
          <label style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
            Share my equity with my lender
          </label>
        </section>
      ) : null}
      {step === 4 ? (
        <section>
          <h2 style={{ fontSize: 24, margin: "12px 0" }}>Get reminded before things break</h2>
          <InstallPanel compact title="Add Toft to your Home Screen" />
        </section>
      ) : null}
      {error ? <p style={{ color: "#993C1D" }}>{error}</p> : null}
      <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
        {step > 0 ? (
          <button type="button" className="pill-btn" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : null}
        <button
          type="button"
          className="login-btn"
          style={{ flex: 1 }}
          disabled={busy || (step === 2 && enabledKeys.length === 0)}
          onClick={() => (step === steps.length - 1 ? finish() : setStep(step + 1))}
        >
          {step === steps.length - 1 ? (busy ? "Saving…" : "Finish setup") : "Continue"}
        </button>
      </div>
    </main>
  );
}

function AgentOnboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [tier, setTier] = useState("Growth");
  const [company, setCompany] = useState(profile.company ?? "");
  const [license, setLicense] = useState("");
  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [otp, setOtp] = useState("");
  const [partners, setPartners] = useState<string[]>([]);
  const options = ["Arctic Comfort HVAC", "Flow Pro Plumbing", "Brightline Electric", "Summit Roofing", "Green Leaf Landscaping"];

  async function finish() {
    await completeAgentOnboarding({ fullName, company, phone });
    router.push("/agent");
  }

  return (
    <main style={{ minHeight: "100dvh", background: "#F7F4EF", padding: 28, maxWidth: 640, margin: "0 auto" }}>
      {step === 0 ? (
        <>
          <h2>Welcome to Toft, {fullName.split(" ")[0] || "there"}</h2>
          <p style={{ color: "#6E675D" }}>Pick a plan sized to your past clients. Billing is deferred.</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
            {["Starter", "Growth", "Pro", "Brokerage"].map((item) => (
              <button key={item} type="button" className={tier === item ? "login-btn" : "pill-btn"} onClick={() => setTier(item)}>
                {item}
              </button>
            ))}
          </div>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <h2>How your clients will see you</h2>
          <Field label="Full name" value={fullName} onChange={setFullName} />
          <Field label="Brokerage" value={company} onChange={setCompany} />
          <Field label="License number" value={license} onChange={setLicense} />
          <Field label="Phone" value={phone} onChange={setPhone} />
        </>
      ) : null}
      {step === 2 ? (
        <>
          <h2>Turn on two-step sign-in</h2>
          <p style={{ color: "#6E675D" }}>Optional for this release. Enter any 6 digits to continue.</p>
          <Field label="Code" value={otp} onChange={setOtp} />
        </>
      ) : null}
      {step === 3 ? (
        <>
          <h2>Add your first trusted partners</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {options.map((item) => (
              <button
                key={item}
                type="button"
                className={partners.includes(item) ? "login-btn" : "pill-btn"}
                onClick={() => setPartners((current) => (current.includes(item) ? current.filter((name) => name !== item) : [...current, item]))}
              >
                {item}
              </button>
            ))}
          </div>
        </>
      ) : null}
      <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
        {step > 0 ? (
          <button type="button" className="pill-btn" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : null}
        <button type="button" className="login-btn" style={{ flex: 1 }} onClick={() => (step === 3 ? finish() : setStep(step + 1))}>
          Continue
        </button>
      </div>
    </main>
  );
}

function LenderOnboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [nmls, setNmls] = useState("");
  const [company, setCompany] = useState(profile.company ?? "");
  const fullName = profile.full_name ?? "";
  const [ack, setAck] = useState(false);

  async function finish() {
    await completeLenderOnboarding({ fullName, company, phone: profile.phone ?? "" });
    router.push("/lender");
  }

  return (
    <main style={{ minHeight: "100dvh", background: "#F7F4EF", padding: 28, maxWidth: 640, margin: "0 auto" }}>
      {step === 0 ? (
        <>
          <h2>Welcome to Toft, {fullName.split(" ")[0] || "there"}</h2>
          <Field label="NMLS ID" value={nmls} onChange={setNmls} />
          <Field label="Company" value={company} onChange={setCompany} />
        </>
      ) : null}
      {step === 1 ? (
        <>
          <h2>Your message footer</h2>
          <p style={{ fontSize: 13, color: "#6E675D" }}>
            {fullName} · {company} · NMLS #{nmls || "0000000"}
            <br />
            Equal Housing Lender. This is not a commitment to lend.
          </p>
        </>
      ) : null}
      {step === 2 ? (
        <>
          <h2>How client data reaches you</h2>
          <label style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            I understand I&apos;ll only see financial details for homeowners who opt in.
          </label>
        </>
      ) : null}
      <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
        {step > 0 ? (
          <button type="button" className="pill-btn" onClick={() => setStep(step - 1)}>
            Back
          </button>
        ) : null}
        <button type="button" className="login-btn" style={{ flex: 1 }} disabled={step === 2 && !ack} onClick={() => (step === 2 ? finish() : setStep(step + 1))}>
          Continue
        </button>
      </div>
    </main>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label style={{ display: "grid", gap: 5, marginTop: 10, fontSize: 12, fontWeight: 600, color: "#6E675D" }}>
      {label}
      <input className="login-input" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
