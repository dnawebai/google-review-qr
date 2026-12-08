(() => {
  const API = "https://ehiznzqtibypasieujyi.supabase.co/functions/v1/crq-outreach";
  const pt = /^pt/i.test(navigator.language || "");
  const T = pt
    ? { h: "Deixar de receber emails da DNA WEB", p: "Clique no botão e nunca mais enviaremos nada para este endereço.", b: "Cancelar subscrição", ok: "Feito. Não voltaremos a escrever-lhe.", bad: "Este link não é válido. Responda ao email com \"não\" e tratamos disso." }
    : { h: "Stop emails from DNA WEB", p: "Click the button and we will never email this address again.", b: "Unsubscribe", ok: "Done. We will not write to you again.", bad: "This link is not valid. Reply to the email with \"no\" and we will take care of it." };
  if (pt) document.documentElement.lang = "pt";
  const $ = (id) => document.getElementById(id);
  $("h").textContent = T.h; $("p").textContent = T.p; $("b").textContent = T.b;
  const u = new URLSearchParams(location.search).get("u") || "";
  $("b").onclick = async () => {
    $("b").disabled = true;
    try {
      const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "unsubscribe", u }) });
      if (!r.ok) throw 0;
      $("out").textContent = T.ok; $("b").hidden = true;
    } catch { $("out").textContent = T.bad; $("b").disabled = false; }
  };
})();
