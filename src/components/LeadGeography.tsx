import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Pager } from "@/components/Pager";
import { usePaged } from "@/lib/paginate";
import { leadGeographyDistribution } from "@/lib/lead-geography";

export function LeadGeography({ leads }: { leads: readonly { phone: string | null }[] }) {
  const distribution = useMemo(() => leadGeographyDistribution(leads), [leads]);
  const paged = usePaged(distribution);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Leads por DDD e estado</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {leads.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lead cadastrado.</p>}
        {paged.rows.map(({ ddd, state, count, percentage }) => (
          <div key={ddd ?? "unknown"}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
              <span className="min-w-0 break-words">{ddd ? `0${ddd} – ${state}` : "Sem DDD identificado"}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {count.toLocaleString("pt-BR")} {count === 1 ? "lead" : "leads"} • {percentage.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded bg-muted">
              <div className="h-2 rounded bg-primary" style={{ width: `${percentage}%` }} />
            </div>
          </div>
        ))}
        <Pager {...paged} />
      </CardContent>
    </Card>
  );
}