import { fetchAll } from "@/lib/paginate";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useLeadTrackBase } from "@/lib/leadtrack-data";
import { daysSince, formatCurrency, type Lead } from "@/lib/leadtrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LeadGeography } from "@/components/LeadGeography";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [
      { title: "Painel de desempenho | LeadTrack" },
      { name: "description", content: "Indicadores do funil: leads por etapa, DDD e estado, conversão, valor em negociação e leads parados." },
      { property: "og:title", content: "Painel de desempenho | LeadTrack" },
      { property: "og:description", content: "Indicadores do funil: leads por etapa, DDD e estado, conversão, valor em negociação e leads parados." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <AppShell>
      <PainelPage />
    </AppShell>
  ),
});

function PainelPage() {
  const { columns, profiles: allProfiles, stalledDays } = useLeadTrackBase();
  const { isAdmin, user } = useAuth();
  const profiles = isAdmin ? allProfiles : allProfiles.filter((p) => p.id === user?.id);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await fetchAll((f, t) => supabase.from("leads").select("*").range(f, t));
      if (error) throw error;
      return data as Lead[];
    },
  });

  const wonKeys = columns.filter((c) => c.is_won).map((c) => c.key);
  const lostKeys = columns.filter((c) => c.is_lost).map((c) => c.key);
  const won = leads.filter((l) => !lostKeys.includes(l.status) && (wonKeys.includes(l.status) || !!(l as Lead & { converted_at?: string | null }).converted_at));
  const lost = leads.filter((l) => lostKeys.includes(l.status));
  const openLeads = leads.filter((l) => !won.includes(l) && !wonKeys.includes(l.status) && !lostKeys.includes(l.status));
  const stalled = openLeads.filter((l) => daysSince(l.last_interaction_at ?? l.updated_at) >= stalledDays);
  const closed = won.length + lost.length;
  const conversion = closed ? Math.round((won.length / closed) * 100) : 0;
  const pipeline = openLeads.reduce((sum, l) => sum + (l.estimated_value ?? 0), 0);

  const cards = [
    { label: "Total de leads atribuídos", value: String(leads.filter((l) => !!l.owner_id).length) },
    { label: "Leads em aberto", value: String(openLeads.length) },
    { label: "Valor em negociação", value: formatCurrency(pipeline) },
    { label: "Taxa de conversão", value: `${conversion}%` },
    { label: `Parados (${stalledDays}+ dias)`, value: String(stalled.length) },
    { label: "Fechados (ganho)", value: String(won.length) },
    { label: "Perdidos", value: String(lost.length) },
  ];

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Painel</h1>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{c.label}</p>
              <p className="mt-1 text-2xl font-semibold">{c.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Leads por etapa</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {columns.map((c) => {
              const count = leads.filter((l) => l.status === c.key).length;
              const pct = leads.length ? (count / leads.length) * 100 : 0;
              return (
                <div key={c.id}>
                  <div className="flex justify-between text-sm">
                    <span>{c.label}</span>
                    <span className="text-muted-foreground">{count}</span>
                  </div>
                  <div className="mt-1 h-2 rounded bg-muted">
                    <div className="h-2 rounded" style={{ width: `${pct}%`, backgroundColor: c.color }} />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Desempenho por representante</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="pb-2">Representante</th>
                  <th className="pb-2">Total</th>
                  <th className="pb-2">Abertos</th>
                  <th className="pb-2">Ganhos</th>
                  <th className="pb-2">Perdidos</th>
                  <th className="pb-2">Conversão</th>
                  <th className="pb-2">Valor ganho</th>
                  <th className="pb-2">Parados</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => {
                  const w = won.filter((l) => l.owner_id === p.id);
                  const lo = lost.filter((l) => l.owner_id === p.id).length;
                  const cl = w.length + lo;
                  return (
                    <tr key={p.id} className="border-t">
                      <td className="py-2">{p.name}</td>
                      <td className="py-2">{leads.filter((l) => l.owner_id === p.id).length}</td>
                      <td className="py-2">{openLeads.filter((l) => l.owner_id === p.id).length}</td>
                      <td className="py-2">{w.length}</td>
                      <td className="py-2">{lo}</td>
                      <td className="py-2 font-medium">{cl ? Math.round((w.length / cl) * 100) : 0}%</td>
                      <td className="py-2">{formatCurrency(w.reduce((s, l) => s + (Number(l.estimated_value) || 0), 0))}</td>
                      <td className="py-2">{stalled.filter((l) => l.owner_id === p.id).length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Principais motivos de perda</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {lost.length === 0 && <p className="text-sm text-muted-foreground">Nenhum lead perdido.</p>}
            {[...new Set(lost.map((l) => (l.loss_reason ?? "").split(" — ")[0].trim() || "Sem motivo"))]
              .map((r) => ({ r, n: lost.filter((l) => ((l.loss_reason ?? "").split(" — ")[0].trim() || "Sem motivo") === r).length }))
              .sort((a, b) => b.n - a.n)
              .map(({ r, n }) => (
                <div key={r}>
                  <div className="flex justify-between text-sm">
                    <span>{r}</span>
                    <span className="text-muted-foreground">{n} • {Math.round((n / lost.length) * 100)}%</span>
                  </div>
                  <div className="mt-1 h-2 rounded bg-muted">
                    <div className="h-2 rounded bg-destructive" style={{ width: `${(n / lost.length) * 100}%` }} />
                  </div>
                </div>
              ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Leads por setor</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {[...new Set(leads.map((l) => l.sector || "Sem setor"))]
              .map((s) => ({ s, n: leads.filter((l) => (l.sector || "Sem setor") === s).length, w: won.filter((l) => (l.sector || "Sem setor") === s).length }))
              .sort((a, b) => b.n - a.n)
              .map(({ s, n, w }) => (
                <div key={s}>
                  <div className="flex justify-between text-sm">
                    <span>{s}</span>
                    <span className="text-muted-foreground">{n} leads • {w} ganhos</span>
                  </div>
                  <div className="mt-1 h-2 rounded bg-muted">
                    <div className="h-2 rounded bg-primary" style={{ width: `${leads.length ? (n / leads.length) * 100 : 0}%` }} />
                  </div>
                </div>
              ))}
          </CardContent>
        </Card>
        <LeadGeography leads={leads} />
      </div>
    </div>
  );
}
