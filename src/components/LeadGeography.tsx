import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Pager } from "@/components/Pager";
import { usePaged } from "@/lib/paginate";
import { leadGeographyDistribution } from "@/lib/lead-geography";

const fmtPct = (p: number) => p.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtCount = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "lead" : "leads"}`;

export function LeadGeography({ leads }: { leads: readonly { phone: string | null }[] }) {
  const distribution = useMemo(() => leadGeographyDistribution(leads), [leads]);
  const paged = usePaged(distribution);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Leads por estado</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {leads.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lead cadastrado.</p>}
        {paged.rows.map(({ state, count, percentage, ddds }) => {
          const key = state ?? "unknown";
          const isOpen = open === key;
          return (
            <div key={key}>
              <button
                type="button"
                disabled={!ddds.length}
                onClick={() => setOpen(isOpen ? null : key)}
                className="flex w-full flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-left text-sm"
              >
                <span className="flex min-w-0 items-center gap-1 break-words">
                  {ddds.length > 0 && (isOpen ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />)}
                  {state ?? "Sem DDD identificado"}
                </span>
                <span className="shrink-0 text-muted-foreground tabular-nums">{fmtCount(count)} • {fmtPct(percentage)}%</span>
              </button>
              <div className="mt-1 h-2 overflow-hidden rounded bg-muted">
                <div className="h-2 rounded bg-primary" style={{ width: `${percentage}%` }} />
              </div>
              {isOpen && (
                <div className="mt-2 space-y-1 border-l pl-5">
                  {ddds.map((d) => (
                    <div key={d.ddd} className="flex justify-between gap-3 text-sm">
                      <span>DDD 0{d.ddd}</span>
                      <span className="text-muted-foreground tabular-nums">{fmtCount(d.count)} • {fmtPct(d.percentage)}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <Pager {...paged} />
      </CardContent>
    </Card>
  );
}
