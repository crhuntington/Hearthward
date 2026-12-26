import Link from "next/link";
import { LegalLinks } from "@/components/LegalLinks";

export const metadata = {
  title: "Privacy Policy · Toft",
};

export default function PrivacyPage() {
  return (
    <main className="legal-page">
      <article className="legal-card">
        <p className="legal-kicker">Toft</p>
        <h1>Privacy Policy</h1>
        <p>Last updated December 26, 2026</p>
        <p>
          This Privacy Policy explains how Toft handles information when you use the app. It covers account data, home records,
          and Google Maps / Places features used to link partner businesses.
        </p>
        <h2>Information we keep</h2>
        <p>
          Toft stores account details, home records, maintenance history, documents you upload, and partner records you or your
          agent add. For a linked partner, Toft stores the Google Place ID and the time that ID was last checked. Toft does not
          store Google ratings, review counts, review text, Google phone numbers, Google websites, or Google addresses.
        </p>
        <h2>Google Maps and Places</h2>
        <p>
          When you search for a business or open a linked partner page, Toft&apos;s server calls Google Places so signed-in users
          can see live suggestions, ratings, and reviews. Google may process that request under{" "}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">
            Google&apos;s Privacy Policy
          </a>
          . Use of Google Maps Content is also subject to the{" "}
          <a href="https://cloud.google.com/maps-platform/terms" target="_blank" rel="noreferrer">
            Google Maps Platform Terms of Service
          </a>
          .
        </p>
        <p>
          Live Google ratings and reviews are shown on the partner page and are not written to Toft&apos;s database, browser
          storage, or offline cache.
        </p>
        <h2>How we use information</h2>
        <p>We use your information to run Toft, keep your home records available to you, and provide support.</p>
        <h2>Contact</h2>
        <p>
          Privacy questions can be sent to{" "}
          <a href="mailto:operations@hholdingsllc.com">operations@hholdingsllc.com</a>.
        </p>
        <LegalLinks />
        <p>
          <Link href="/login">Back to sign in</Link>
        </p>
      </article>
    </main>
  );
}
