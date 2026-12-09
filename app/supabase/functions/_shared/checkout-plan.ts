type Setting = (key: string) => Promise<string | null>;

export async function checkoutPlan(session: {
  mode?: string;
  payment_status?: string;
  payment_link?: string | null;
}, setting: Setting): Promise<"report" | "kit" | null> {
  if (session.mode !== "payment" ||
      !["paid", "no_payment_required"].includes(session.payment_status || "")) return null;

  const [report, kit, grow] = await Promise.all([
    setting("stripe_link_report_id"),
    setting("stripe_link_kit_id"),
    setting("stripe_link_grow_id"),
  ]);
  if (!session.payment_link || (report && (report === kit || report === grow))) return null;
  if (session.payment_link === report) return "report";
  if (session.payment_link === kit || session.payment_link === grow) return "kit";
  return null;
}
