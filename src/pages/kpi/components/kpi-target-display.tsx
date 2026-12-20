export interface KpiTargetDisplayProps {
  suggestedTarget: number | null;
  unit: string;
}

export function KpiTargetDisplay({ suggestedTarget, unit }: KpiTargetDisplayProps) {
  if (suggestedTarget === null) {
    return (
      <div className="space-y-0.5">
        <p className="text-sm font-medium text-ink">Ditetapkan perusahaan</p>
        <p className="text-xs text-ink-muted leading-snug">
          Menunggu data acuan resmi PMPI
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      <p className="text-sm font-medium text-ink tabular-nums">
        {suggestedTarget} {unit} (usulan)
      </p>
      <p className="text-xs text-ink-muted leading-snug">
        Usulan awal, perlu pengesahan PMPI
      </p>
    </div>
  );
}
