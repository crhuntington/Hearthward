export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="safe-top bg-slate px-5 pb-4 pt-5 text-white">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-tight">{title}</h1>
          {subtitle ? <p className="mt-1 truncate text-xs text-white/55">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </header>
  );
}
