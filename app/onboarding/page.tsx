"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { InstallPanel } from "@/components/InstallPanel";
import { QrBlock } from "@/components/QrBlock";
import {
  ONBOARDING_SYSTEM_GROUPS,
  onboardingEnabledKeys,
  onboardingTaskCount,
} from "@/lib/catalog";
import {
  completeAgentOnboarding,
  completeHomeownerOnboarding,
  completeLenderOnboarding,
  destinationForProfile,
  getSessionInfo,
  saveOnboardingProgress,
} from "@/lib/data";
import { homeAgeInsight } from "@/lib/dates";
import type { Profile } from "@/lib/types";

const BACKUP_CODES = ["4QK2-7MZD", "9TRA-2LXC", "H8WN-5PQE", "3JFV-KY6B", "ZC7D-1MRA", "P2LS-8XWT"];
const SERVICE_AREAS = ["Salt Lake City", "Sandy", "Draper", "Murray", "Provo", "Park City"];
const STARTER_PROS = [
  "Arctic Comfort HVAC",
  "Flow Pro Plumbing",
  "Brightline Electric",
  "Summit Roofing",
  "Green Leaf Landscaping",
  "Clearview Windows",
  "Utah Valley Title",
  "Peak Pest Control",
];
const SAMPLE_CSV = [
  ["Sarah Chen", "sarah@email.com", "123 Maple St", "Apr 2026"],
  ["Mike Rodriguez", "mike.r@email.com", "88 Canyon Rd", "Nov 2025"],
  ["Jennifer Liu", "jliu@email.com", "410 Elm Ave", "Aug 2025"],
  ["David Kim", "dkim@email.com", "17 Ridge Ln", "Mar 2025"],
];

export default function OnboardingPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);

  useEffect(() => {
    getSessionInfo().then((session) => {
      if (!session.profile) {
        router.replace("/login");
        return;
      }
      if (session.mode !== "demo" && session.profile.must_change_password) {
        router.replace("/create-password");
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
  const [selected, setSelected] = useState<string[]>(["furnace", "ac", "waterheater", "roof", "gutters", "sprinkler", "chimney", "extinguisher", "washerdryer"]);
  const [rate, setRate] = useState("4.875");
  const [balance, setBalance] = useState("300000");
  const [share, setShare] = useState(true);
  const [notifyMaint, setNotifyMaint] = useState(true);
  const [notifyAgent, setNotifyAgent] = useState(true);
  const [notifyEquity, setNotifyEquity] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const enabledKeys = useMemo(() => onboardingEnabledKeys(selected), [selected]);
  const steps = ["Welcome", "Your home", "Home systems", "Mortgage", "Stay on top"];
  const insight = homeAgeInsight(yearBuilt ? Number(yearBuilt) : null);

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
        shareEquity: share,
        notifyMaint,
        notifyAgent,
        notifyEquity,
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your home.");
    } finally {
      setBusy(false);
    }
  }

  async function skip() {
    await saveOnboardingProgress({ full_name: fullName, phone });
    if (step === steps.length - 1) await finish();
    else setStep(step + 1);
  }

  return (
    <main style={{ minHeight: "100dvh", background: "#F7F4EF", padding: "22px 22px 88px", maxWidth: 430, margin: "0 auto" }}>
      <StepHead steps={steps} step={step} onSkip={() => void skip()} />
      {step === 0 ? (
        <section>
          <div style={{ display: "grid", justifyItems: "center", textAlign: "center", gap: 12, marginTop: 24 }}>
            <div className="avatar lg" style={{ width: 76, height: 76, fontSize: 24 }}>
              RM
            </div>
            <span className="badge bo">From your agent</span>
            <h2 style={{ fontSize: 24 }}>Rylar Masco set up Toft for your new home</h2>
            <p style={{ color: "#6E675D" }}>Maintenance reminders, your home&apos;s value, and trusted local pros in one place. Free while you&apos;re connected to Rylar.</p>
          </div>
          <div className="card" style={{ marginTop: 16, padding: 14, display: "flex", gap: 12, alignItems: "center" }}>
            <div className="avatar">RM</div>
            <div>
              <b>Rylar Masco</b>
              <div style={{ fontSize: 12, color: "#6E675D" }}>Masco Realty · Salt Lake City, UT</div>
            </div>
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
          {insight ? <div style={{ marginTop: 12, fontSize: 12, color: "#6E675D", background: "#F1ECE4", borderRadius: 10, padding: "10px 12px" }}>{insight}</div> : null}
        </section>
      ) : null}
      {step === 2 ? (
        <section>
          <h2 style={{ fontSize: 24, margin: "12px 0" }}>What does your home have?</h2>
          <p style={{ color: "#6E675D", marginBottom: 12 }}>Tap everything that applies. This builds your maintenance schedule.</p>
          {ONBOARDING_SYSTEM_GROUPS.map((group) => (
            <div key={group.group} style={{ marginBottom: 14 }}>
              <h3 style={{ fontSize: 12, letterSpacing: ".06em", textTransform: "uppercase", color: "#6E675D", margin: "0 0 8px" }}>{group.group}</h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {group.items.map((item) => {
                  const on = selected.includes(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSelected((current) => (on ? current.filter((key) => key !== item.key) : [...current, item.key]))}
                      style={{
                        borderRadius: 999,
                        padding: "8px 13px",
                        border: "1px solid #E4DED4",
                        background: on ? "#22303E" : "#fff",
                        color: on ? "#fff" : "#22303E",
                      }}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="card" style={{ margin: "12px 0", padding: 14, display: "flex", justifyContent: "space-between" }}>
            <span>Tasks we&apos;ll schedule</span>
            <b style={{ color: "#C4694A" }}>{onboardingTaskCount(selected)}</b>
          </div>
        </section>
      ) : null}
      {step === 3 ? (
        <section>
          <h2 style={{ fontSize: 24, margin: "12px 0" }}>Add your mortgage</h2>
          <div className="card" style={{ padding: 14, display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
            <div className="avatar" style={{ background: "#2E5E9A" }}>
              RB
            </div>
            <div style={{ flex: 1 }}>
              <b>Rachel Barnes</b>
              <div style={{ fontSize: 12, color: "#6E675D" }}>First National Bank · Connected</div>
            </div>
            <span className="badge bg">Connected</span>
          </div>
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
          <Toggle label="Maintenance reminders" checked={notifyMaint} onChange={setNotifyMaint} />
          <Toggle label="Agent messages" checked={notifyAgent} onChange={setNotifyAgent} />
          <Toggle label="Equity & rate alerts" checked={notifyEquity} onChange={setNotifyEquity} />
          <button type="button" className="pill-btn" style={{ width: "100%", marginTop: 8 }} onClick={() => setAllowed(true)}>
            {allowed ? "Notifications allowed ✓" : "Allow notifications"}
          </button>
          <div style={{ marginTop: 12 }}>
            <InstallPanel compact title="Add Toft to your Home Screen" />
          </div>
        </section>
      ) : null}
      {error ? <p style={{ color: "#993C1D" }}>{error}</p> : null}
      <div style={{ position: "sticky", bottom: 0, background: "#F7F4EF", paddingTop: 8 }}>
        <NavButtons
          step={step}
          last={steps.length - 1}
          busy={busy}
          disabled={step === 2 && selected.length === 0}
          onBack={() => setStep(step - 1)}
          onNext={() => (step === steps.length - 1 ? finish() : setStep(step + 1))}
          finishLabel="Finish setup"
        />
      </div>
    </main>
  );
}

function AgentOnboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [tier, setTier] = useState("Growth");
  const [company, setCompany] = useState(profile.company ?? "Masco Realty");
  const [license, setLicense] = useState("");
  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [photo, setPhoto] = useState<string | null>(null);
  const [areas, setAreas] = useState<string[]>(["Salt Lake City", "Sandy"]);
  const [otp, setOtp] = useState("");
  const [imported, setImported] = useState(false);
  const [partners, setPartners] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const steps = ["Plan", "Profile", "Security", "Past clients", "Partners"];
  const sizes: Record<string, string> = {
    Starter: "Up to 100 past clients",
    Growth: "Up to 250 past clients",
    Pro: "Up to 500 past clients",
    Brokerage: "Teams and offices",
  };

  async function finish() {
    if (license.trim().length < 4) {
      setError("License number is required.");
      setStep(1);
      return;
    }
    await completeAgentOnboarding({
      fullName,
      company,
      phone,
      licenseNumber: license,
      photoUrl: photo,
      serviceAreas: areas,
      twoFactorEnabled: otp.length === 6,
      partners,
    });
    router.push("/agent");
  }

  async function skip() {
    await saveOnboardingProgress({ full_name: fullName, company, phone });
    if (step === steps.length - 1) await finish();
    else setStep(step + 1);
  }

  return (
    <main style={{ minHeight: "100dvh", background: "#F7F4EF", padding: 28, maxWidth: 640, margin: "0 auto" }}>
      <StepHead steps={steps} step={step} onSkip={() => void skip()} />
      {step === 0 ? (
        <>
          <h2>Welcome to Toft, {fullName.split(" ")[0] || "there"}</h2>
          <p style={{ color: "#6E675D" }}>Pick a plan sized to your past clients. Billing is deferred.</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 12 }}>
            {Object.keys(sizes).map((item) => (
              <button key={item} type="button" className={tier === item ? "login-btn" : "pill-btn"} onClick={() => setTier(item)}>
                <b>{item}</b>
                <div style={{ fontSize: 11 }}>{sizes[item]}</div>
              </button>
            ))}
          </div>
          <div className="card" style={{ marginTop: 12, padding: 14 }}>
            <b>Founding agent rate · FOUNDING</b>
            <div style={{ fontSize: 12, color: "#6E675D" }}>Code FOUNDING applied at checkout</div>
          </div>
          <p style={{ fontSize: 12, color: "#6E675D" }}>Checkout opens Stripe in the next step. Brokerage plans are set up with our team.</p>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <h2>How your clients will see you</h2>
          <label style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12 }}>
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="Profile" style={{ width: 76, height: 76, borderRadius: "50%", objectFit: "cover" }} />
            ) : (
              <div className="avatar lg">RM</div>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setPhoto(String(reader.result || ""));
                reader.readAsDataURL(file);
              }}
            />
          </label>
          <Field label="Full name" value={fullName} onChange={setFullName} />
          <Field label="Brokerage" value={company} onChange={setCompany} />
          <Field label="License #" value={license} onChange={setLicense} />
          <Field label="Phone" value={phone} onChange={setPhone} />
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#6E675D" }}>Service areas</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {SERVICE_AREAS.map((area) => (
                <button
                  key={area}
                  type="button"
                  className={areas.includes(area) ? "login-btn" : "pill-btn"}
                  onClick={() => setAreas((current) => (current.includes(area) ? current.filter((item) => item !== area) : [...current, area]))}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>
          <p style={{ fontSize: 12, color: "#6E675D" }}>We verify your license with the state before clients can connect. Usually within one business day.</p>
        </>
      ) : null}
      {step === 2 ? <TwoFactor otp={otp} setOtp={setOtp} /> : null}
      {step === 3 ? (
        <>
          <h2>Bring in your past clients</h2>
          {imported ? (
            <>
              <div className="card" style={{ padding: 14 }}>
                <b>past-clients-2026.csv</b>
                <div style={{ fontSize: 12, color: "#6E675D" }}>212 rows · 209 ready · 3 duplicates</div>
              </div>
              <table style={{ width: "100%", fontSize: 13, marginTop: 8 }}>
                <thead>
                  <tr>
                    <th align="left">Name</th>
                    <th align="left">Email</th>
                    <th align="left">Address</th>
                  </tr>
                </thead>
                <tbody>
                  {SAMPLE_CSV.map((row) => (
                    <tr key={row[1]}>
                      {row.slice(0, 3).map((cell) => (
                        <td key={cell}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <div style={{ border: "1.5px dashed #E4DED4", borderRadius: 14, padding: 22, textAlign: "center" }}>
              <b>Drop a CSV here</b>
              <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 10 }}>
                <label className="pill-btn">
                  Choose file
                  <input type="file" accept=".csv" hidden onChange={() => setImported(true)} />
                </label>
                <button type="button" className="login-btn" onClick={() => setImported(true)}>
                  Load sample CSV
                </button>
              </div>
            </div>
          )}
        </>
      ) : null}
      {step === 4 ? (
        <>
          <h2>Add your first trusted partners</h2>
          <p style={{ color: "#6E675D" }}>Pick at least 3.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            {STARTER_PROS.map((item) => (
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
          <div className="card" style={{ marginTop: 12, padding: 14, display: "flex", justifyContent: "space-between" }}>
            <span>Selected</span>
            <b>{partners.length} of 3</b>
          </div>
        </>
      ) : null}
      {error ? <p style={{ color: "#993C1D" }}>{error}</p> : null}
      <NavButtons
        step={step}
        last={steps.length - 1}
        busy={false}
        disabled={(step === 1 && license.trim().length < 4) || (step === 2 && otp.length !== 6) || (step === 4 && partners.length < 3)}
        onBack={() => setStep(step - 1)}
        onNext={() => (step === steps.length - 1 ? finish() : setStep(step + 1))}
        finishLabel={step === 3 && imported ? "Invite 209 clients" : "Continue"}
      />
    </main>
  );
}

function LenderOnboarding({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [nmls, setNmls] = useState("");
  const [company, setCompany] = useState(profile.company ?? "First National Bank");
  const [disclosure, setDisclosure] = useState("");
  const [otp, setOtp] = useState("");
  const [ack, setAck] = useState(false);
  const [invites, setInvites] = useState("");
  const fullName = profile.full_name ?? "Rachel Barnes";
  const steps = ["Verify", "Compliance", "Security", "Consent", "Invite"];

  async function finish() {
    await completeLenderOnboarding({
      fullName,
      company,
      phone: profile.phone ?? "",
      nmlsNumber: nmls,
      extraDisclosure: disclosure,
      twoFactorEnabled: otp.length === 6,
      partnerInvites: invites,
    });
    router.push("/lender");
  }

  async function skip() {
    await saveOnboardingProgress({ company });
    if (step === steps.length - 1) await finish();
    else setStep(step + 1);
  }

  return (
    <main style={{ minHeight: "100dvh", background: "#F7F4EF", padding: 28, maxWidth: 640, margin: "0 auto" }}>
      <StepHead steps={steps} step={step} onSkip={() => void skip()} />
      {step === 0 ? (
        <>
          <h2>Welcome to Toft, {fullName.split(" ")[0] || "there"}</h2>
          <Field label="NMLS ID" value={nmls} onChange={(value) => setNmls(value.replace(/\D/g, ""))} />
          <Field label="Company" value={company} onChange={setCompany} />
          {!/^\d{4,8}$/.test(nmls) ? <p style={{ fontSize: 12, color: "#993C1D" }}>NMLS # must be 4–8 digits.</p> : null}
        </>
      ) : null}
      {step === 1 ? (
        <>
          <h2>Your message footer</h2>
          <p style={{ fontSize: 13, color: "#6E675D" }}>
            {fullName}, Loan Officer · {company} · NMLS #{nmls || "0000000"}
            <br />
            Equal Housing Lender. This is not a commitment to lend.
          </p>
          <label style={{ display: "grid", gap: 5, marginTop: 10, fontSize: 12, fontWeight: 600, color: "#6E675D" }}>
            Extra disclosure (optional)
            <textarea className="login-input" style={{ height: 80, paddingTop: 10 }} value={disclosure} onChange={(e) => setDisclosure(e.target.value)} />
          </label>
        </>
      ) : null}
      {step === 2 ? <TwoFactor otp={otp} setOtp={setOtp} /> : null}
      {step === 3 ? (
        <>
          <h2>How client data reaches you</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
            <div className="card" style={{ padding: 12 }}>
              <h4>Always visible</h4>
              <ul>
                <li>Name and property address</li>
                <li>That they connected to you</li>
                <li>Messages they send you</li>
              </ul>
            </div>
            <div className="card" style={{ padding: 12 }}>
              <h4>Only with their opt-in</h4>
              <ul>
                <li>Estimated value and equity</li>
                <li>Loan balance and rate</li>
                <li>Equity alerts and refi signals</li>
              </ul>
            </div>
          </div>
          <label style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            I understand I&apos;ll only see financial details for homeowners who opt in.
          </label>
        </>
      ) : null}
      {step === 4 ? (
        <>
          <h2>Invite partner agents</h2>
          <Field label="Agent emails, separated by commas" value={invites} onChange={setInvites} />
          <button
            type="button"
            className="pill-btn"
            onClick={async () => {
              await navigator.clipboard.writeText(`${window.location.origin}/signup?lender=HW-LND-7392`);
            }}
          >
            Copy invite link
          </button>
        </>
      ) : null}
      <NavButtons
        step={step}
        last={steps.length - 1}
        busy={false}
        disabled={(step === 0 && !/^\d{4,8}$/.test(nmls)) || (step === 2 && otp.length !== 6) || (step === 3 && !ack)}
        onBack={() => setStep(step - 1)}
        onNext={() => (step === steps.length - 1 ? finish() : setStep(step + 1))}
        finishLabel="Finish setup"
      />
    </main>
  );
}

function TwoFactor({ otp, setOtp }: { otp: string; setOtp: (value: string) => void }) {
  return (
    <>
      <h2>Turn on two-step sign-in</h2>
      <div className="card" style={{ padding: 14, display: "flex", gap: 12, flexWrap: "wrap" }}>
        <QrBlock value="otpauth://totp/Toft:account?secret=TOFTDEMOSECRET&issuer=Toft" size={132} label="Scan with your authenticator" />
        <div>
          <div style={{ fontSize: 12, color: "#6E675D" }}>1. Scan with Google Authenticator, 1Password, or Authy.</div>
          <div style={{ fontSize: 12, color: "#6E675D" }}>2. Enter the 6-digit code it shows.</div>
          <Field label="Code" value={otp} onChange={(value) => setOtp(value.replace(/\D/g, "").slice(0, 6))} />
        </div>
      </div>
      {otp.length === 6 ? (
        <div className="card" style={{ padding: 14, marginTop: 12 }}>
          <div style={{ fontSize: 12, color: "#6E675D", marginBottom: 8 }}>Save these backup codes somewhere safe. Each works once.</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, fontFamily: "ui-monospace, Menlo, monospace" }}>
            {BACKUP_CODES.map((code) => (
              <span key={code}>{code}</span>
            ))}
          </div>
          <button type="button" className="pill-btn" style={{ marginTop: 8 }} onClick={() => void navigator.clipboard.writeText(BACKUP_CODES.join("\n"))}>
            Copy backup codes
          </button>
        </div>
      ) : null}
    </>
  );
}

function StepHead({ steps, step, onSkip }: { steps: string[]; step: number; onSkip: () => void }) {
  return (
    <>
      <div style={{ display: "flex", gap: 4, marginBottom: 16 }}>
        {steps.map((label, index) => (
          <i key={label} style={{ flex: 1, height: 4, borderRadius: 2, background: index <= step ? "#C4694A" : "#E4DED4" }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, color: "#6E675D", fontWeight: 600, textTransform: "uppercase" }}>
        <span>
          {steps[step]} · {step + 1} of {steps.length}
        </span>
        <button type="button" onClick={onSkip} style={{ background: "none", border: "none", color: "#6E675D", fontWeight: 600, textTransform: "none" }}>
          Skip for now
        </button>
      </div>
    </>
  );
}

function NavButtons({
  step,
  last,
  busy,
  disabled,
  onBack,
  onNext,
  finishLabel,
}: {
  step: number;
  last: number;
  busy: boolean;
  disabled?: boolean;
  onBack: () => void;
  onNext: () => void;
  finishLabel: string;
}) {
  return (
    <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
      {step > 0 ? (
        <button type="button" className="pill-btn" onClick={onBack}>
          Back
        </button>
      ) : null}
      <button type="button" className="login-btn" style={{ flex: 1 }} disabled={busy || disabled} onClick={onNext}>
        {step === last ? (busy ? "Saving…" : finishLabel) : finishLabel === "Invite 209 clients" && step !== last ? "Continue" : "Continue"}
      </button>
    </div>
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

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderTop: "1px solid #E4DED4" }}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

