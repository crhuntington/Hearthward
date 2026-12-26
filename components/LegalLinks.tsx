import Link from "next/link";

export function LegalLinks({ className }: { className?: string }) {
  return (
    <p className={className ?? "legal-links"}>
      <Link href="/terms">Terms of Use</Link>
      <span aria-hidden="true"> · </span>
      <Link href="/privacy">Privacy Policy</Link>
    </p>
  );
}
