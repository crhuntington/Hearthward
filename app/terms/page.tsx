import Link from "next/link";
import { LegalLinks } from "@/components/LegalLinks";

export const metadata = {
  title: "Terms of Use · Toft",
};

export default function TermsPage() {
  return (
    <main className="legal-page">
      <article className="legal-card">
        <p className="legal-kicker">Toft</p>
        <h1>Terms of Use</h1>
        <p>Last updated December 26, 2026</p>
        <p>
          These Terms of Use govern your use of Toft, a home-care app for homeowners, agents, lenders, and admins. By creating an
          account or using Demo Mode, you agree to these terms.
        </p>
        <h2>Using Toft</h2>
        <p>
          You may use Toft to manage home details, maintenance, documents, partners, and related messages. You are responsible for
          the accuracy of information you enter and for keeping your login credentials private.
        </p>
        <h2>Partner listings and Google Maps</h2>
        <p>
          Toft can help you find a business on Google and show that business&apos;s Google rating and reviews on a partner page.
          Google Maps Content, including place names, ratings, and reviews, is provided by Google. Your use of Google Maps Content
          is also subject to the{" "}
          <a href="https://cloud.google.com/maps-platform/terms" target="_blank" rel="noreferrer">
            Google Maps Platform Terms of Service
          </a>{" "}
          and the{" "}
          <a href="https://maps.google.com/help/terms_maps/" target="_blank" rel="noreferrer">
            Google Maps Terms of Use
          </a>
          . Places features are also covered by the{" "}
          <a href="https://developers.google.com/maps/documentation/places/web-service/policies" target="_blank" rel="noreferrer">
            Google Places API policies
          </a>
          .
        </p>
        <p>
          Toft stores only a Google Place ID for a linked partner. Ratings, review counts, review text, phone numbers, websites,
          and addresses from Google are loaded when you open a partner page and are not saved in Toft&apos;s database.
        </p>
        <h2>Demo Mode</h2>
        <p>
          Demo Mode uses sample businesses labeled Sample data. Demo Mode does not present made-up reviews as real Google reviews.
        </p>
        <h2>Acceptable use</h2>
        <p>Do not misuse Toft, attempt to access another person&apos;s account, or interfere with the service.</p>
        <h2>Contact</h2>
        <p>
          Questions about these terms can be sent to{" "}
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
