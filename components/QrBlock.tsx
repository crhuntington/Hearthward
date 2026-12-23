"use client";

import { QRCodeSVG } from "qrcode.react";

export function QrBlock({
  value,
  size = 168,
  label,
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  return (
    <div style={{ display: "grid", justifyItems: "center", gap: 8 }}>
      <div style={{ background: "#fff", padding: 10, borderRadius: 12, border: "0.5px solid rgba(0,0,0,.08)" }}>
        <QRCodeSVG value={value} size={size} bgColor="#ffffff" fgColor="#22303E" level="M" includeMargin={false} />
      </div>
      {label ? <div style={{ fontSize: 11, color: "#8C8478", textAlign: "center" }}>{label}</div> : null}
    </div>
  );
}
