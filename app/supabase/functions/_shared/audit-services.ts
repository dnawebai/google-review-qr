const profiles = [
  {
    category: /passport|document|паспорт|документ/i,
    action: /\b(book|schedule|appointments?)\b|запис|черга/i,
    details: /\b(requirements|documents?|eligibility)\b|документ|вимог/i,
    actionLabel: "appointment booking",
    detailsLabel: "document requirements",
  },
  {
    category: /hotel|lodging|accommodation|resort/i,
    action: /\b(book|reservations?|availability|reserve)\b/i,
    details: /\b(rooms?|suites?|amenities)\b/i,
    actionLabel: "room booking",
    detailsLabel: "room details",
  },
  {
    category: /restaurant|café|cafe|bakery|food|takeout/i,
    action: /\b(order|reservations?|reserve|book)\b/i,
    details: /\b(menu|products?)\b/i,
    actionLabel: "ordering or reservations",
    detailsLabel: "menu or product details",
  },
  {
    category: /retail|store|shop|clothing|boutique/i,
    action: /\b(shop|cart|checkout|buy|order)\b/i,
    details: /\b(products?|collections?|catalog)\b/i,
    actionLabel: "online shopping",
    detailsLabel: "product details",
  },
  {
    category: /clinic|dentist|medical|health|legal|law|professional|consult/i,
    action: /\b(book|schedule|appointments?|consultation|enquire|inquire)\b/i,
    details: /\b(services?|treatments?|practice areas)\b/i,
    actionLabel: "appointment or consultation",
    detailsLabel: "service details",
  },
];

function firstMatchingLabel(labels: string[], pattern: RegExp) {
  return labels.find(label => pattern.test(label))?.slice(0, 100) ?? null;
}

export function assessDigitalServices(html: string, homepage: string, category: string) {
  const profile = profiles.find(item => item.category.test(category));
  if (!profile) return null;
  const page = new URL(homepage);
  const labels: string[] = [];
  const markup = html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  for (const [, attrs, content] of markup.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const href = attrs.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const target = href?.slice(1).find(value => value !== undefined)?.trim();
    if (!target || target.startsWith("#") || /\s|&(?:#|colon;)/i.test(target)) continue;
    if (/\s(?:hidden|aria-hidden\s*=\s*["']?true)(?:[\s="'/]|$)/i.test(attrs)) continue;
    let url;
    try { url = new URL(target, page); } catch { continue; }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password ||
      (url.origin === page.origin && url.pathname === page.pathname && url.search === page.search)) continue;
    const label = content.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/gi, " ").replace(/\s+/g, " ").trim();
    if (label) labels.push(label);
  }
  const checks = {
    action: firstMatchingLabel(labels, profile.action),
    details: firstMatchingLabel(labels, profile.details),
    guidance: firstMatchingLabel(labels, /\b(faqs?|how it works|how to|instructions|policies|pricing|fees|shipping|returns?|cancellations?)\b|питан|інструкц|вартіст/i),
    help: firstMatchingLabel(labels, /\b(contact|support|help)\b|контакт|допомог/i),
  };
  const recommendation = !checks.action ? `add a clear link for ${profile.actionLabel} on the homepage`
    : !checks.details ? `place a link to ${profile.detailsLabel} near the ${profile.actionLabel} link`
    : !checks.guidance ? `link to instructions or policies near the ${profile.actionLabel} link`
    : !checks.help ? `link to customer support near the ${profile.actionLabel} link`
    : null;
  return { score: 1 + Object.values(checks).filter(Boolean).length, checks, recommendation, homepage: page.href };
}
