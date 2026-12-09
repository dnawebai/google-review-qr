// The film and its printed invitation use public, illustrative Cipriani sample material.
const films = {
  standard: new URL("./review-machine-loop.mp4", import.meta.url).href,
  hd: new URL("./review-machine-loop-hd.mp4", import.meta.url).href,
  mobile: new URL("./review-machine-loop-mobile.mp4", import.meta.url).href,
};
const caseLogo = new URL("./casa-cipriani-new-york-gold.webp", import.meta.url).href;
const qrUrl = new URL("./review-machine-scan.png", import.meta.url).href;
const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
const dataPreference = window.matchMedia("(prefers-reduced-data: reduce)");
const pauseKey = "dnaweb-machine-paused";

const copy = {
  en: [
    "Sample audit",
    "Google reviews",
    "Guest invitation",
    "Scan the sample",
    "ReviewGuard",
    "Check review evidence",
    "Owner review",
    "Next scene",
    "Pause animation",
    "Play animation",
    "Review workflow demonstration",
  ],
  de: [
    "Beispielaudit",
    "Google-Rezensionen",
    "Gäste einladen",
    "Beispiel scannen",
    "ReviewGuard",
    "Belege prüfen",
    "Inhaber prüft",
    "Nächste Szene",
    "Animation anhalten",
    "Animation abspielen",
    "Beispiel zum Rezensionsablauf",
  ],
  es: [
    "Auditoría de muestra",
    "Reseñas en Google",
    "Invitación",
    "Escanea el ejemplo",
    "ReviewGuard",
    "Verificar pruebas",
    "Revisión del negocio",
    "Siguiente escena",
    "Pausar animación",
    "Reproducir animación",
    "Demostración del flujo de reseñas",
  ],
  fr: [
    "Exemple d’audit",
    "Avis Google",
    "Invitation",
    "Scannez l’exemple",
    "ReviewGuard",
    "Vérifier les éléments",
    "Examen par le gérant",
    "Scène suivante",
    "Suspendre l’animation",
    "Lire l’animation",
    "Démonstration du parcours des avis",
  ],
  pt: [
    "Exemplo de auditoria",
    "Avaliações Google",
    "Convite",
    "Leia o QR de exemplo",
    "ReviewGuard",
    "Verificar evidências",
    "Revisão pelo gestor",
    "Próxima cena",
    "Pausar animação",
    "Reproduzir animação",
    "Demonstração das avaliações",
  ],
  uk: [
    "Зразок аудиту",
    "Відгуки Google",
    "Запрошення",
    "Скануйте зразок",
    "ReviewGuard",
    "Перевірка доказів",
    "Перевірка власником",
    "Наступна сцена",
    "Призупинити анімацію",
    "Відновити анімацію",
    "Демонстрація роботи з відгуками",
  ],
  zh: [
    "审核示例",
    "Google 评价",
    "邀请顾客评价",
    "扫描示例",
    "ReviewGuard",
    "核对评价证据",
    "商家审核",
    "下一幕",
    "暂停动画",
    "播放动画",
    "评价工作流程演示",
  ],
};

class ReviewMachine extends HTMLElement {
  connectedCallback() {
    if (!this.plane) this.build();
    this.events = new AbortController();
    const options = { signal: this.events.signal };
    this.playButton.addEventListener(
      "click",
      () => {
        this.paused = !this.paused;
        try {
          localStorage.setItem(pauseKey, this.paused ? "yes" : "no");
        } catch {
          /* Private mode. */
        }
        this.sync();
      },
      options,
    );
    this.advance.addEventListener(
      "click",
      () => {
        const next = (this.step + 1) % 3;
        this.showStep(next);
        this.status.textContent = this.panels[next].textContent.replace(/\s+/g, " ").trim();
        // Frame-accurate seeking works for arbitrary replay order once metadata has loaded.
        if (this.film.readyState >= 1) this.film.currentTime = next * 4 + 0.1;
      },
      options,
    );
    this.film.addEventListener(
      "playing",
      () => this.toggleAttribute("data-machine-playing", true),
      options,
    );
    this.film.addEventListener(
      "timeupdate",
      () => {
        if (!this.film.paused) this.showStep(Math.min(2, Math.floor(this.film.currentTime / 4)));
      },
      options,
    );
    this.film.addEventListener(
      "error",
      () => {
        this.removeAttribute("data-machine-playing");
        if (this.film.dataset.rendition !== "standard") {
          this.useFilm("standard");
        } else {
          this.failed = true;
        }
        this.sync();
      },
      options,
    );
    document.addEventListener("visibilitychange", () => this.sync(), options);
    motionPreference.addEventListener("change", () => this.sync(), options);
    dataPreference.addEventListener("change", () => this.sync(), options);
    this.prefObserver = new MutationObserver(() => {
      this.translate();
      this.sync();
    });
    this.prefObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang", "data-motion-paused"],
    });
    this.visibility = new IntersectionObserver(
      ([entry]) => {
        this.inView = entry.isIntersecting && entry.intersectionRatio >= 0.12;
        this.sync();
      },
      { threshold: [0, 0.12] },
    );
    this.visibility.observe(this);
    this.translate();
    this.sync();
  }

  build() {
    this.classList.add("machine-enhanced");
    this.step = 0;
    this.paused = false;
    this.inView = false;
    this.failed = false;
    try {
      this.paused = localStorage.getItem(pauseKey) === "yes";
    } catch {
      /* Storage is optional. */
    }
    this.plane = document.createElement("div");
    this.plane.className = "machine-plane";
    const picture = this.querySelector("picture") || this.querySelector("img.machine-poster");
    if (picture) this.plane.append(picture);
    this.film = document.createElement("video");
    this.film.className = "machine-film";
    this.film.preload = "none";
    this.film.muted = true;
    this.film.defaultMuted = true;
    this.film.playsInline = true;
    this.film.loop = true;
    this.film.disablePictureInPicture = true;
    this.film.setAttribute("aria-hidden", "true");
    this.plane.append(this.film);
    const labels = document.createElement("div");
    labels.className = "machine-readouts";
    labels.innerHTML = `
     <div class="machine-readout machine-audit"><img class="machine-case-logo" width="650" height="369" alt="Casa Cipriani New York"><div class="machine-audit-metrics"><span class="machine-kicker" data-label="0"></span><strong>4.6 <i class="machine-star" aria-hidden="true"></i> <small>/ 5</small></strong><span>340 <span data-label="1"></span></span></div></div>
     <div class="machine-readout machine-phone" hidden><span class="machine-ear" aria-hidden="true"></span><span class="machine-kicker" data-label="2"></span><img class="machine-case-logo machine-phone-brand" width="650" height="369" alt="Casa Cipriani New York"><img class="machine-qr" width="84" height="84" alt=""><span data-label="3"></span></div>
     <div class="machine-readout machine-guard" hidden><span class="machine-kicker" data-label="4"></span><strong data-label="5"></strong><span class="machine-status"><i aria-hidden="true"></i><span data-label="6"></span></span></div>`;
    for (const logo of labels.querySelectorAll(".machine-case-logo")) logo.src = caseLogo;
    this.panels = Array.from(labels.children);
    this.plane.append(labels);
    this.controls = document.createElement("div");
    this.controls.className = "machine-controls";
    this.controls.innerHTML = `<button class="machine-next" type="button"><span data-label="7"></span><i aria-hidden="true"></i></button><button class="machine-toggle" type="button"><i aria-hidden="true"></i></button><span class="machine-sr" aria-live="polite"></span>`;
    this.advance = this.controls.querySelector(".machine-next");
    this.playButton = this.controls.querySelector(".machine-toggle");
    this.status = this.controls.querySelector(".machine-sr");
    this.append(this.plane, this.controls);
  }

  translate() {
    const lang = (document.documentElement.lang || "en").toLowerCase().split("-")[0];
    this.words = copy[lang] || copy.en;
    this.querySelectorAll("[data-label]").forEach((el) => {
      el.textContent = this.words[Number(el.dataset.label)];
    });
    this.controls.setAttribute("role", "group");
    this.controls.setAttribute("aria-label", this.words[10]);
  }

  showStep(next) {
    if (next === 1) {
      const qr = this.panels[1].querySelector(".machine-qr");
      if (!qr.hasAttribute("src")) qr.src = qrUrl;
    }
    this.step = next;
    this.panels.forEach((panel, i) => {
      panel.hidden = i !== next;
    });
  }

  preferredFilm() {
    if (window.innerWidth <= 700) {
      return window.devicePixelRatio >= 1.5 ? "mobile" : "standard";
    }
    return this.plane.getBoundingClientRect().width * window.devicePixelRatio > 1280
      ? "hd"
      : "standard";
  }

  useFilm(rendition) {
    this.film.dataset.rendition = rendition;
    this.film.src = films[rendition];
  }

  sync() {
    const staticOnly =
      motionPreference.matches ||
      document.documentElement.hasAttribute("data-motion-paused") ||
      dataPreference.matches ||
      navigator.connection?.saveData;
    this.playButton.hidden = staticOnly || this.failed;
    this.playButton.setAttribute("aria-label", this.words[this.paused ? 9 : 8]);
    this.playButton.title = this.words[this.paused ? 9 : 8];
    this.playButton.classList.toggle("machine-stopped", this.paused);
    this.toggleAttribute("data-machine-static", Boolean(staticOnly));
    if (staticOnly || this.failed || this.paused || !this.inView || document.hidden) {
      this.film.pause();
      if (staticOnly) this.removeAttribute("data-machine-playing");
      return;
    }
    if (!this.film.hasAttribute("src")) this.useFilm(this.preferredFilm());
    this.film.play().catch((error) => {
      // Navigation/visibility can interrupt play. Browser autoplay restrictions leave manual control.
      if (error.name === "NotAllowedError" && this.isConnected) {
        this.paused = true;
        this.sync();
      }
    });
  }

  disconnectedCallback() {
    this.events?.abort();
    this.prefObserver?.disconnect();
    this.visibility?.disconnect();
    this.film?.pause();
  }
}
if (!customElements.get("dna-review-machine"))
  customElements.define("dna-review-machine", ReviewMachine);
