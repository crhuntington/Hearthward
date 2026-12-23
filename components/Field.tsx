export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-xs font-medium text-slate">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

export const inputClass =
  "h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-base outline-none focus:border-terracotta";
