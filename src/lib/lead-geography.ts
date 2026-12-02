/** Brazilian area codes; the state describes the DDD, not the lead's current location. */
const STATE_CODES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["São Paulo", ["11", "12", "13", "14", "15", "16", "17", "18", "19"]],
  ["Rio de Janeiro", ["21", "22", "24"]],
  ["Espírito Santo", ["27", "28"]],
  ["Minas Gerais", ["31", "32", "33", "34", "35", "37", "38"]],
  ["Paraná", ["41", "42", "43", "44", "45", "46"]],
  ["Santa Catarina", ["47", "48", "49"]],
  ["Rio Grande do Sul", ["51", "53", "54", "55"]],
  ["Distrito Federal / Goiás", ["61"]],
  ["Goiás", ["62", "64"]],
  ["Tocantins", ["63"]],
  ["Mato Grosso", ["65", "66"]],
  ["Mato Grosso do Sul", ["67"]],
  ["Acre", ["68"]],
  ["Rondônia", ["69"]],
  ["Bahia", ["71", "73", "74", "75", "77"]],
  ["Sergipe", ["79"]],
  ["Pernambuco", ["81", "87"]],
  ["Alagoas", ["82"]],
  ["Paraíba", ["83"]],
  ["Rio Grande do Norte", ["84"]],
  ["Ceará", ["85", "88"]],
  ["Piauí", ["86", "89"]],
  ["Pará", ["91", "93", "94"]],
  ["Amazonas", ["92", "97"]],
  ["Roraima", ["95"]],
  ["Amapá", ["96"]],
  ["Maranhão", ["98", "99"]],
];

const STATES = new Map(STATE_CODES.flatMap(([state, codes]) => codes.map((code) => [code, state] as const)));

export function phoneGeography(phone: string | null | undefined): { ddd: string; state: string } | null {
  if (!phone?.trim()) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0055")) digits = digits.slice(2);
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    digits = digits.slice(2);
  } else if (phone.trim().startsWith("+")) {
    return null;
  }
  if ((digits.length === 13 || digits.length === 14) && digits.startsWith("0")) {
    digits = digits.slice(3); // 0 + two-digit carrier code
  } else if ((digits.length === 11 || digits.length === 12) && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length !== 10 && digits.length !== 11) return null;
  const ddd = digits.slice(0, 2);
  const state = STATES.get(ddd);
  return state ? { ddd, state } : null;
}

export function leadGeographyDistribution(leads: readonly { phone: string | null }[]) {
  const groups = new Map<string, { ddd: string | null; state: string | null; count: number; percentage: number }>();
  for (const lead of leads) {
    const geography = phoneGeography(lead.phone);
    const key = geography?.ddd ?? "unknown";
    const group = groups.get(key) ?? { ddd: geography?.ddd ?? null, state: geography?.state ?? null, count: 0, percentage: 0 };
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({ ...group, percentage: leads.length ? group.count / leads.length * 100 : 0 }))
    .sort((a, b) => {
      if (a.ddd === null) return 1;
      if (b.ddd === null) return -1;
      return b.count - a.count || a.ddd.localeCompare(b.ddd);
    });
}