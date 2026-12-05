// Cost optimisation: rule-based, computed only from the recorded bills and payment history.
// Every figure is an estimate and says what it is based on. Fewer than three results is a valid answer.
import { db } from './db.js';
import { round2 } from './logic.js';

const TECH_CATS = new Set(['Hosting, VPS & Domains', 'Software & Technology', 'Internet & Communication']);
const GROUPS = [
  ['email / office suite', ['workspace', 'microsoft 365', 'office 365', 'm365', 'zoho', 'email', 'mailbox']],
  ['video meetings', ['zoom', 'meet', 'teams', 'webex']],
  ['team chat', ['slack', 'chat', 'discord']],
  ['cloud storage', ['dropbox', 'onedrive', 'drive', 'storage', 'backup']],
  ['hosting / servers', ['hosting', 'vps', 'server', 'cloud']],
  ['design tools', ['canva', 'figma', 'adobe', 'photoshop']],
  ['project / CRM tools', ['crm', 'asana', 'trello', 'notion', 'monday', 'hubspot', 'clickup']],
  ['VPN / security', ['vpn', 'antivirus', 'security']],
  ['accounting', ['accounting', 'quickbooks', 'zoho books', 'xero']],
];
const norm = s => String(s || '').toLowerCase().replace(/\b(ltd|limited|inc|llc|plc|co)\b\.?/g, '').replace(/[^a-z0-9 ]/g, '').trim();
const money = (n, cur) => `${cur} ${Math.round(n).toLocaleString('en-US')}`;

export function analyse(bills, s) {
  const base = s.baseCurrency;
  const active = bills.filter(b => b.state === 'active' && b.annualBase != null);
  const found = [];

  // 1. Monthly / quarterly / half-yearly technology bills that could be prepaid annually.
  const prepay = active.filter(b => b.intervalMonths < 12 && TECH_CATS.has(b.category));
  if (prepay.length && s.annualDiscountPct > 0) {
    const saving = prepay.reduce((t, b) => t + b.annualBase * s.annualDiscountPct / 100, 0);
    found.push({
      id: 'annual-billing', title: `Switch ${prepay.length} ${prepay.length === 1 ? 'subscription' : 'subscriptions'} to annual billing`,
      saving: round2(saving), billIds: prepay.map(b => b.id),
      detail: `${prepay.map(b => b.name).join(', ')} ${prepay.length === 1 ? 'is' : 'are'} paid more often than yearly. Providers of hosting, software and connectivity commonly discount annual plans.`,
      basis: `Estimate: ${s.annualDiscountPct}% off ${money(prepay.reduce((t, b) => t + b.annualBase, 0), base)} a year. Confirm the real discount with each provider (change the assumption in Settings).`,
    });
  }

  // 2. Overlapping tools: same provider twice, or two tools of the same kind, in technology categories.
  const used = new Set();
  const byProv = {};
  for (const b of active.filter(b => TECH_CATS.has(b.category) && norm(b.provider))) (byProv[norm(b.provider)] ||= []).push(b);
  for (const [prov, list] of Object.entries(byProv)) {
    if (list.length < 2) continue;
    const cheapest = [...list].sort((a, b) => a.annualBase - b.annualBase)[0];
    list.forEach(b => used.add(b.id));
    found.push({
      id: 'dup-' + prov, title: `Review ${list.length} separate bills with ${list[0].provider}`, saving: round2(cheapest.annualBase), billIds: list.map(b => b.id),
      detail: `${list.map(b => b.name).join(' and ')} come from the same provider. Check whether one plan or bundle can replace them.`,
      basis: `Upper bound: the cost of the cheapest one (${cheapest.name}, ${money(cheapest.annualBase, base)} a year). Some may be genuinely separate services.`,
    });
  }
  for (const [label, words] of GROUPS) {
    const list = active.filter(b => TECH_CATS.has(b.category) && !used.has(b.id) && words.some(w => (b.name + ' ' + b.provider).toLowerCase().includes(w)));
    if (list.length < 2) continue;
    const cheapest = [...list].sort((a, b) => a.annualBase - b.annualBase)[0];
    list.forEach(b => used.add(b.id));
    found.push({
      id: 'overlap-' + label, title: `Possible overlap in ${label}`, saving: round2(cheapest.annualBase), billIds: list.map(b => b.id),
      detail: `${list.map(b => b.name).join(' and ')} look like the same kind of tool. If the team only needs one, cancel the other.`,
      basis: `Upper bound: the cheapest of the group (${cheapest.name}, ${money(cheapest.annualBase, base)} a year). Based on names only, so verify usage first.`,
    });
  }

  // 3. Price creep: latest payment is clearly higher than the first recorded payment (same currency).
  for (const b of active) {
    const first = db.prepare('SELECT amount, paid_date FROM payments WHERE bill_id = ? AND currency = ? ORDER BY paid_date, created_at LIMIT 1').get(b.id, b.currency);
    const last = db.prepare('SELECT amount, paid_date FROM payments WHERE bill_id = ? AND currency = ? ORDER BY paid_date DESC, created_at DESC LIMIT 1').get(b.id, b.currency);
    if (!first || !last || first.paid_date === last.paid_date || first.amount <= 0) continue;
    const rise = last.amount / first.amount - 1;
    if (rise < 0.05) continue;
    const perYear = 12 / b.intervalMonths, saving = (last.amount - first.amount) * perYear * (b.annualBase / b.annualNative);
    found.push({
      id: 'creep-' + b.id, title: `${b.name} has risen ${Math.round(rise * 100)}% since ${first.paid_date.slice(0, 4)}`, saving: round2(saving), billIds: [b.id],
      detail: `Paid ${b.currency} ${first.amount.toLocaleString('en-US')} on ${first.paid_date}, then ${b.currency} ${last.amount.toLocaleString('en-US')} on ${last.paid_date}. Ask ${b.provider || 'the provider'} to hold the earlier rate, or get a competing quote.`,
      basis: `Recorded payment history: the annual cost above the first recorded payment, ${money(saving, base)}.`,
    });
  }

  found.sort((a, b) => b.saving - a.saving);
  const top = found.filter(f => f.saving > 0).slice(0, 3);
  const total = active.reduce((t, b) => t + b.annualBase, 0);
  return {
    opportunities: top.map(f => ({ ...f, savingPctOfTotal: total ? round2(f.saving / total * 100) : 0 })),
    considered: active.length, base,
    note: top.length < 3 ? (active.length < 3 ? 'Add more bills to get meaningful suggestions.' : `Only ${top.length} genuine ${top.length === 1 ? 'opportunity' : 'opportunities'} found in the current data — nothing else is worth flagging.`) : '',
  };
}
