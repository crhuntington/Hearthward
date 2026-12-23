"use client";

import Link from "next/link";
import { InstallPanel } from "@/components/InstallPanel";

export default function InstallPage() {
  return (
    <main className="login-screen">
      <div className="login-card">
        <InstallPanel />
        <p style={{ marginTop: 16, textAlign: "center", fontSize: 13 }}>
          <Link href="/login" style={{ color: "#C4694A", fontWeight: 600 }}>
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
