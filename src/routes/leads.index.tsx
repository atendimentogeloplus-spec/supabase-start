import { matches, norm } from "@/lib/search";
import { usePaged } from "@/lib/paginate";
import { Pager } from "@/components/Pager";
import { fetchAll } from "@/lib/paginate";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useLeadTrackBase } from "@/lib/leadtrack-data";
import { useAuth } from "@/hooks/useAuth";
import { byOldestFirst, daysSince, formatCurrency, heatClass, whatsappLeadLink, type Lead } from "@/lib/leadtrack";
import { AlertTriangle, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const Route = createFileRoute("/leads/")({
  head: () => ({
    meta: [
      { title: "Leads | LeadTrack" },
      { name: "description", content: "Lista completa de leads com responsável, valor estimado e tempo sem contato." },
      { property: "og:title", content: "Leads | LeadTrack" },
      { property: "og:description", content: "Lista completa de leads com responsável, valor estimado e tempo sem contato." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <AppShell>
      <LeadsPage />
    </AppShell>
  ),
});

function LeadsPage() {
  const qc = useQueryClient();
  const { user, isAdmin } = useAuth();
  const { columns, profiles, sources, stalledDays } = useLeadTrackBase();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notify, setNotify] = useState<{ link: string; ownerName: string; leadName: string } | null>(null);
  const [form, setForm] = useState({
    contact_name: "",
    company: "",
    sector: "",
    phone: "",
    email: "",
    source_id: "",
    owner_id: "",
    estimated_value: "",
    notes: "",
  });

  const { data: leads = [] } = useQuery({
    queryKey: ["leads", "with-won"],
    queryFn: async () => {
      const { data, error } = await fetchAll((f, t) => supabase.from("leads").select("*").order("updated_at", { ascending: false }).range(f, t));
      if (error) throw error;
      return data as Lead[];
    },
  });

  // Administrador: leads na ordem de entrada no sistema, do mais antigo para o mais recente.
  const ordered = useMemo(() => (isAdmin ? [...leads].sort(byOldestFirst) : leads), [leads, isAdmin]);

  const wonKeys = columns.filter((c) => c.is_won).map((c) => c.key);
  const lostKeys = columns.filter((c) => c.is_lost).map((c) => c.key);
  const filtered = ordered.filter((l) => {
    if (lostKeys.includes(l.status)) return false;
    // Ganhos (e convertidos em cliente) só aparecem quando o filtro "Fechado (ganho)" é escolhido.
    const isWon = wonKeys.includes(l.status) || !!(l as Lead & { converted_at?: string | null }).converted_at;
    if (isWon && !wonKeys.includes(statusFilter)) return false;
    const term = search.trim().toLowerCase();
    const matchesTerm =
      !term ||
      matches([l.contact_name, l.company, l.sector, l.phone, l.email], term);
    return matchesTerm && (!statusFilter || l.status === statusFilter);
  });
  const pg = usePaged(filtered);

  const normalize = (v: string) => norm(v);
  const companyTerm = normalize(form.company);
  const companyMatches = companyTerm
    ? Array.from(new Set(leads.filter((l) => l.id !== editingId).map((l) => l.company).filter((c): c is string => !!c))).filter((c) =>
        normalize(c).includes(companyTerm),
      )
    : [];
  const duplicateCompany = !!companyTerm && companyMatches.some((c) => normalize(c) === companyTerm);
  const contactTerm = normalize(form.contact_name);
  const contactMatches = contactTerm
    ? Array.from(new Set(leads.map((l) => l.contact_name).filter(Boolean))).filter((c) =>
        normalize(c).includes(contactTerm),
      )
    : [];

  async function createLead(e: React.FormEvent) {
    e.preventDefault();
    if (duplicateCompany) {
      toast.error("Empresa já cadastrada.");
      return;
    }
    const ownerId = form.owner_id || user?.id || null;
    if (editingId) {
      const { error } = await supabase.from("leads").update({
        contact_name: form.contact_name.trim(),
        company: form.company.trim() || null,
        sector: form.sector.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        source_id: form.source_id || null,
        owner_id: ownerId,
        estimated_value: form.estimated_value ? Number(form.estimated_value) : null,
        notes: form.notes.trim() || null,
      }).eq("id", editingId);
      if (error) return void toast.error(error.message);
      toast.success("Lead atualizado.");
      closeForm();
      void qc.invalidateQueries({ queryKey: ["leads"] });
      return;
    }
    const first = columns[0];
    const { data: created, error } = await supabase
      .from("leads")
      .insert({
        contact_name: form.contact_name.trim(),
        company: form.company.trim() || null,
        sector: form.sector.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        source_id: form.source_id || null,
        owner_id: ownerId,
        estimated_value: form.estimated_value ? Number(form.estimated_value) : null,
        notes: form.notes.trim() || null,
        status: first?.key ?? "new",
        created_by: user?.id ?? null,
      })
      .select()
      .maybeSingle();
    if (error) {
      toast.error(error.message);
      return;
    }
    const owner = profiles.find((p) => p.id === ownerId);
    const link = created ? whatsappLeadLink(created as Lead, owner?.phone) : null;
    toast.success("Lead criado.");
    if (link) setNotify({ link, ownerName: owner?.name ?? "o responsável", leadName: form.contact_name.trim() });
    setOpen(false);
    setForm({ contact_name: "", company: "", sector: "", phone: "", email: "", source_id: "", owner_id: "", estimated_value: "", notes: "" });
    void qc.invalidateQueries({ queryKey: ["leads"] });
  }

  function closeForm() {
    setOpen(false);
    setEditingId(null);
    setForm({ contact_name: "", company: "", sector: "", phone: "", email: "", source_id: "", owner_id: "", estimated_value: "", notes: "" });
  }

  function editLead(l: Lead) {
    setEditingId(l.id);
    setForm({
      contact_name: l.contact_name ?? "", company: l.company ?? "", sector: l.sector ?? "", phone: l.phone ?? "",
      email: l.email ?? "", source_id: l.source_id ?? "", owner_id: l.owner_id ?? "",
      estimated_value: l.estimated_value != null ? String(l.estimated_value) : "", notes: l.notes ?? "",
    });
    setOpen(true);
  }

  async function deleteLead(l: Lead) {
    if (!window.confirm(`Excluir o lead "${l.contact_name}"? Essa ação não pode ser desfeita.`)) return;
    const { error } = await supabase.from("leads").delete().eq("id", l.id);
    if (error) return void toast.error(error.message);
    toast.success("Lead excluído.");
    void qc.invalidateQueries({ queryKey: ["leads"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Leads</h1>
        <Input
          placeholder="Buscar por nome, empresa, telefone…"
          className="w-full sm:w-64"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">Todas as etapas</option>
          {columns.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : closeForm())}>
          <DialogTrigger asChild>
            <Button>Novo lead</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingId ? "Editar lead" : "Novo lead"}</DialogTitle>
            </DialogHeader>
            <form className="space-y-3" onSubmit={createLead}>
              <div className="space-y-1.5">
                <Label htmlFor="contact">Nome do contato</Label>
                <Input
                  id="contact"
                  required
                  list="contact-options"
                  autoComplete="off"
                  value={form.contact_name}
                  onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
                />
                <datalist id="contact-options">
                  {contactMatches.slice(0, 8).map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="company">Empresa</Label>
                  <Input
                    id="company"
                    list="company-options"
                    autoComplete="off"
                    aria-invalid={duplicateCompany}
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                  />
                  <datalist id="company-options">
                    {companyMatches.slice(0, 8).map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                  {duplicateCompany && (
                    <p className="flex items-center gap-1 text-xs text-destructive">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Empresa já cadastrada.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="value">Valor estimado</Label>
                  <Input
                    id="value"
                    type="number"
                    step="0.01"
                    value={form.estimated_value}
                    onChange={(e) => setForm({ ...form, estimated_value: e.target.value })}
                  />
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label htmlFor="sector">Setor (opcional)</Label>
                  <Input id="sector" list="sector-options" autoComplete="off" value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })} />
                  <datalist id="sector-options">
                    {Array.from(new Set(leads.map((l) => l.sector).filter((c): c is string => !!c))).map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="phone">Telefone</Label>
                  <Input id="phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="email">E-mail</Label>
                  <Input id="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="source">Origem</Label>
                <select
                  id="source"
                  className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                  value={form.source_id}
                  onChange={(e) => setForm({ ...form, source_id: e.target.value })}
                >
                  <option value="">Sem origem</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              {isAdmin && (
                <div className="space-y-1.5">
                  <Label htmlFor="owner">Responsável</Label>
                  <select
                    id="owner"
                    className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                    value={form.owner_id}
                    onChange={(e) => setForm({ ...form, owner_id: e.target.value })}
                  >
                    <option value="">Eu mesmo</option>
                    {profiles
                      .filter((p) => p.status === "active")
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label htmlFor="notes">Observações</Label>
                <Textarea id="notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <Button type="submit" className="w-full">
                Salvar
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="p-3">Contato</th>
              <th className="p-3">Empresa</th>
              <th className="p-3">Setor</th>
              <th className="p-3">Etapa</th>
              <th className="p-3">Responsável</th>
              <th className="p-3">Valor</th>
              <th className="p-3">Sem contato</th>
              <th className="p-3">Avisar</th>
              {isAdmin && <th className="p-3" />}
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((lead) => {
              const days = daysSince(lead.last_interaction_at ?? lead.updated_at);
              const owner = profiles.find((p) => p.id === lead.owner_id);
              const waLink = whatsappLeadLink(lead, owner?.phone);
              return (
                <tr key={lead.id} className="border-t">
                  <td className="p-3">
                    <Link to="/leads/$leadId" params={{ leadId: lead.id }} className="font-medium hover:underline">
                      {lead.contact_name}
                    </Link>
                  </td>
                  <td className="p-3 text-muted-foreground">{lead.company ?? "—"}</td>
                  <td className="p-3 text-muted-foreground">{lead.sector ?? "—"}</td>
                  <td className="p-3">{columns.find((c) => c.key === lead.status)?.label ?? lead.status}</td>
                  <td className="p-3 text-muted-foreground">
                    {profiles.find((p) => p.id === lead.owner_id)?.name ?? "—"}
                  </td>
                  <td className="p-3">{formatCurrency(lead.estimated_value)}</td>
                  <td className="p-3">
                    <span className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${heatClass(days, stalledDays)}`} />
                      {days}d
                    </span>
                  </td>
                  <td className="p-3">
                    {waLink ? (
                      <Button asChild size="sm" variant="outline">
                        <a href={waLink} target="_blank" rel="noopener noreferrer">
                          <MessageCircle className="h-4 w-4" />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </a>
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">Sem telefone</span>
                    )}
                  </td>
                  {isAdmin && (
                    <td className="p-3">
                      <div className="flex gap-1">
                        <Button size="icon" variant="ghost" aria-label="Editar" onClick={() => editLead(lead)}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" aria-label="Excluir" onClick={() => void deleteLead(lead)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={isAdmin ? 9 : 8} className="p-6 text-center text-muted-foreground">
                  Nenhum lead encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pager {...pg} />

      <Dialog open={!!notify} onOpenChange={(v) => !v && setNotify(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Avisar o responsável?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Enviar uma mensagem no WhatsApp de {notify?.ownerName} sobre o lead {notify?.leadName}.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button
              className="sm:flex-1"
              onClick={() => {
                if (notify) window.open(notify.link, "_blank", "noopener,noreferrer");
                setNotify(null);
              }}
            >
              <MessageCircle className="h-4 w-4" />
              Avisar no WhatsApp
            </Button>
            <Button variant="outline" className="sm:flex-1" onClick={() => setNotify(null)}>
              Agora não
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
