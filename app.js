/* Wayne Studio V2 · Prompt-Driven Exhibition, Kinetic Canvas, Tools Loader & ⌘K Launcher */

(() => {
  const REPO_URL = "https://github.com/gold-fire-earth/WayneApps-Portal";
  const ID_URL = "https://id.wayne-apps.online";
  const EDITION_STORAGE_KEY = "wayne_portal_edition";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  /* -------------------------------------------------------------------------
   * 1. Toast feedback
   * ------------------------------------------------------------------------- */
  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("visible"), 2200);
  }

  /* -------------------------------------------------------------------------
   * 2. Edition State & Open Prompt Exhibition Loader (prompts/manifest.json)
   * ------------------------------------------------------------------------- */
  const FALLBACK_MANIFEST = {
    defaultEdition: "cassette-riso",
    editions: [
      {
        id: "woodblock-atelier",
        code: "01",
        name: "和纸木刻",
        enName: "Woodblock Atelier",
        badge: "木刻新版画",
        medium: "高透光和纸 · 墨蓝卷浪黑松 · 印泥朱砂 #C84231",
        themeColor: "#F4F8FB",
        promptFile: "prompts/01-woodblock-atelier/DESIGN_PROMPT.md",
        palette: ["#F4F8FB", "#12396B", "#C84231", "#040F20"]
      },
      {
        id: "kinetic-obsidian",
        code: "02",
        name: "黑曜石工作台",
        enName: "Kinetic Obsidian",
        badge: "独立骨架",
        medium: "深空黑曜石 · Bento 精密控制台 · 全域弹簧点阵",
        themeColor: "#090a0d",
        promptFile: "prompts/02-kinetic-obsidian/DESIGN_PROMPT.md",
        layoutFile: "prompts/02-kinetic-obsidian/layout.html",
        palette: ["#090a0d", "#14161c", "#e4e8f0", "#34d399"]
      },
      {
        id: "cyanotype-archive",
        code: "03",
        name: "普鲁士蓝晒",
        enName: "Cyanotype Archive",
        badge: "蓝晒档案",
        public: true,
        medium: "深普鲁士蓝晒 · 暖白棉纸 · 植物与刻度反白剪影",
        themeColor: "#0E3A6E",
        promptFile: "prompts/03-cyanotype-archive/DESIGN_PROMPT.md",
        palette: ["#0E3A6E", "#1E56A0", "#F8F6F0", "#FFFFFF"]
      },
      {
        id: "cassette-riso",
        code: "04",
        name: "卡带孔版",
        enName: "Cassette Riso",
        badge: "默认展陈",
        public: true,
        medium: "暖米纸孔版印刷 · 深墨青与珊瑚红 · 复古卡带货架",
        themeColor: "#F6F2E9",
        promptFile: "prompts/04-cassette-riso/DESIGN_PROMPT.md",
        artPromptsFile: "assets/art/04-cassette-riso/ART_PROMPTS.md",
        layoutFile: "prompts/04-cassette-riso/layout.html",
        palette: ["#F6F2E9", "#1B3B48", "#D9A441", "#F0544F"]
      }
    ]
  };

  let defaultEditionId = FALLBACK_MANIFEST.defaultEdition;
  let editions = FALLBACK_MANIFEST.editions.slice();
  let publicEditionIds = new Set(editions.filter((e) => e.public !== false).map((e) => e.id));
  let isAdminUser = false;
  let activeEditionId = document.documentElement.getAttribute("data-edition") || defaultEditionId;
  const adminVisBar = document.getElementById("admin-visibility-bar");
  const adminDefaultSelect = document.getElementById("admin-default-select");
  const saveVisBtn = document.getElementById("save-visibility-btn");

  function getAvailableEditions() {
    if (isAdminUser) return editions;
    const list = editions.filter((ed) => publicEditionIds.has(ed.id));
    return list.length ? list : [editions[0]];
  }
  let inspectedEditionId = activeEditionId;
  const promptCache = new Map();

  const stageEl = document.getElementById("edition-stage");
  const defaultStageHtml = stageEl ? stageEl.innerHTML : "";
  const layoutCache = new Map();
  let mountedLayoutKey = "default";

  const metaThemeColor = document.getElementById("meta-theme-color");
  const editionPillLabel = document.getElementById("edition-pill-label");
  let deskEditionNote = document.getElementById("desk-edition-note");
  const promptsBackdrop = document.getElementById("prompts-backdrop");
  const editionListEl = document.getElementById("edition-list");
  const readerFileEl = document.getElementById("reader-file");
  const readerCodeEl = document.getElementById("reader-code");
  const copyPromptBtn = document.getElementById("copy-prompt-btn");
  const applyEditionBtn = document.getElementById("apply-edition-btn");

  let repaintCanvas = () => {};
  let refreshMotionPlates = () => {};
  let rebindStageDOM = () => {};

  function getEditionById(id) {
    return editions.find((ed) => ed.id === id) || editions[0];
  }

  async function mountEditionLayout(ed) {
    if (!stageEl) return;
    const targetKey = ed.layoutFile || "default";
    if (targetKey === mountedLayoutKey) return;

    const prevQuery = document.getElementById("desk-filter")?.value || "";
    let nextHtml = defaultStageHtml;

    if (ed.layoutFile) {
      if (layoutCache.has(ed.layoutFile)) {
        nextHtml = layoutCache.get(ed.layoutFile);
      } else {
        try {
          const res = await fetch(ed.layoutFile, { cache: "no-store" });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          nextHtml = await res.text();
          layoutCache.set(ed.layoutFile, nextHtml);
        } catch (err) {
          nextHtml = defaultStageHtml;
        }
      }
    }

    if (activeEditionId !== ed.id) return;
    stageEl.innerHTML = nextHtml;
    mountedLayoutKey = nextHtml === defaultStageHtml ? "default" : targetKey;
    rebindStageDOM(prevQuery);
    refreshMotionPlates();
  }

  const readerPaletteEl = document.getElementById("reader-palette");
  const readerGalleryEl = document.getElementById("reader-gallery");
  const readerSecondaryTab = document.getElementById("reader-secondary-tab");
  const readerTabBtns = document.querySelectorAll(".reader-tab");
  const artLightbox = document.getElementById("art-lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const closeLightboxBtn = document.getElementById("close-lightbox");
  let activeReaderTab = "design";

  function openLightbox(src, caption) {
    if (!artLightbox || !lightboxImg) return;
    lightboxImg.src = src;
    lightboxImg.alt = caption || "";
    if (lightboxCaption) lightboxCaption.textContent = caption || "";
    artLightbox.classList.add("open");
  }

  function closeLightbox() {
    if (!artLightbox) return;
    artLightbox.classList.remove("open");
  }

  if (closeLightboxBtn) closeLightboxBtn.addEventListener("click", closeLightbox);
  if (artLightbox) {
    artLightbox.addEventListener("click", (e) => {
      if (e.target === artLightbox) closeLightbox();
    });
  }

  function applyEdition(id, { persist = true, silent = false } = {}) {
    const ed = getEditionById(id);
    if (!ed) return;
    const commit = () => {
      activeEditionId = ed.id;
      document.documentElement.setAttribute("data-edition", ed.id);
      if (metaThemeColor && ed.themeColor) {
        metaThemeColor.setAttribute("content", ed.themeColor);
      }
      if (editionPillLabel) editionPillLabel.textContent = ed.name;
      if (deskEditionNote) deskEditionNote.textContent = `当前展陈：${ed.code} · ${ed.name}`;

      if (persist) {
        try {
          localStorage.setItem(EDITION_STORAGE_KEY, ed.id);
        } catch (e) {}
        try {
          const url = new URL(window.location.href);
          if (ed.id === defaultEditionId) {
            url.searchParams.delete("edition");
          } else {
            url.searchParams.set("edition", ed.id);
          }
          window.history.replaceState({}, "", url.toString());
        } catch (e) {}
      }

      mountEditionLayout(ed);
      repaintCanvas();
      renderEditionList();
      syncApplyButton();
      buildCommandItems();
      if (typeof syncIdLinks === "function") syncIdLinks();
    };

    if (!silent && !reducedMotion && typeof document.startViewTransition === "function") {
      document.startViewTransition(commit);
    } else {
      commit();
    }
    if (!silent) showToast(`已切换至「${ed.code} · ${ed.name}」展陈`);
  }

  function syncApplyButton() {
    if (!applyEditionBtn) return;
    const isCurrent = inspectedEditionId === activeEditionId;
    applyEditionBtn.textContent = isCurrent ? "已应用当前风格" : "应用此提示词展陈";
    applyEditionBtn.disabled = isCurrent;
  }

  function renderReaderPalette(ed) {
    if (!readerPaletteEl) return;
    readerPaletteEl.innerHTML = "";
    (ed.palette || []).forEach((hex) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "palette-chip";
      chip.title = `点击复制 ${hex}`;
      const dot = document.createElement("i");
      dot.style.backgroundColor = hex;
      const code = document.createElement("span");
      code.textContent = hex.toUpperCase();
      chip.append(dot, code);
      chip.addEventListener("click", () => {
        navigator.clipboard?.writeText(hex.toUpperCase())
          .then(() => showToast(`已复制色值 ${hex.toUpperCase()}`))
          .catch(() => showToast(`色值：${hex.toUpperCase()}`));
      });
      readerPaletteEl.append(chip);
    });
    const hint = document.createElement("span");
    hint.className = "palette-hint";
    hint.textContent = "点击色块复制 Hex";
    readerPaletteEl.append(hint);
  }

  function renderReaderGallery(ed) {
    if (!readerGalleryEl) return;
    const showArt = activeReaderTab === "secondary" && ed.artDir && Array.isArray(ed.artPlates) && ed.artPlates.length > 0;
    readerGalleryEl.hidden = !showArt;
    readerGalleryEl.innerHTML = "";
    if (!showArt) return;
    ed.artPlates.forEach((plate) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gallery-thumb";
      const src = `${ed.artDir}${plate.file}`;
      const img = document.createElement("img");
      img.src = src;
      img.alt = plate.label;
      img.loading = "lazy";
      const cap = document.createElement("span");
      cap.textContent = plate.label;
      btn.append(img, cap);
      btn.addEventListener("click", () => openLightbox(src, `${ed.code} · ${ed.name} — ${plate.label}`));
      readerGalleryEl.append(btn);
    });
  }

  readerTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.getAttribute("data-tab");
      if (!tab || tab === activeReaderTab) return;
      activeReaderTab = tab;
      inspectEdition(inspectedEditionId, tab);
    });
  });

  async function inspectEdition(id, tab = "design") {
    const ed = getEditionById(id);
    if (!ed) return;
    inspectedEditionId = ed.id;

    const secondaryFile = ed.artPromptsFile || ed.layoutFile || null;
    if (readerSecondaryTab) {
      readerSecondaryTab.hidden = !secondaryFile;
      readerSecondaryTab.textContent = ed.artPromptsFile ? "ART_PROMPTS · 原画" : "layout.html · 独立骨架";
    }
    activeReaderTab = (tab === "secondary" && secondaryFile) ? "secondary" : "design";
    readerTabBtns.forEach((btn) => {
      const active = btn.getAttribute("data-tab") === activeReaderTab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    renderEditionList();
    syncApplyButton();
    renderReaderPalette(ed);
    renderReaderGallery(ed);

    const targetFile = activeReaderTab === "secondary" && secondaryFile ? secondaryFile : ed.promptFile;
    if (readerFileEl) readerFileEl.textContent = targetFile;
    if (readerCodeEl) readerCodeEl.textContent = "正在读取展陈原稿…";

    if (promptCache.has(targetFile)) {
      if (readerCodeEl) readerCodeEl.textContent = promptCache.get(targetFile);
      return;
    }

    try {
      const res = await fetch(targetFile, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      promptCache.set(targetFile, text);
      if (inspectedEditionId === ed.id && readerCodeEl) {
        readerCodeEl.textContent = text;
      }
    } catch (err) {
      if (readerCodeEl) {
        readerCodeEl.textContent = `原稿文件读取失败（${err.message}）。请通过 HTTP 静态服务访问页面以加载本地文件。`;
      }
    }
  }

  function syncAdminDefaultSelect() {
    if (!adminDefaultSelect) return;
    adminDefaultSelect.innerHTML = "";
    editions.forEach((ed) => {
      const opt = document.createElement("option");
      opt.value = ed.id;
      opt.textContent = `${ed.code} · ${ed.name}`;
      if (ed.id === defaultEditionId) opt.selected = true;
      adminDefaultSelect.append(opt);
    });
    if (!adminDefaultSelect.dataset.bound) {
      adminDefaultSelect.dataset.bound = "1";
      adminDefaultSelect.addEventListener("change", () => {
        const nextDefault = adminDefaultSelect.value;
        if (!nextDefault || !editions.some((ed) => ed.id === nextDefault)) return;
        defaultEditionId = nextDefault;
        publicEditionIds.add(nextDefault);
        renderEditionList();
      });
    }
  }

  function renderEditionList() {
    if (!editionListEl) return;
    editionListEl.innerHTML = "";
    if (adminVisBar) adminVisBar.hidden = !isAdminUser;
    if (isAdminUser) syncAdminDefaultSelect();

    getAvailableEditions().forEach((ed) => {
      const card = document.createElement("div");
      card.className = `edition-option${ed.id === inspectedEditionId ? " is-selected" : ""}`;
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");

      const head = document.createElement("div");
      head.className = "edition-option-head";
      const name = document.createElement("span");
      name.className = "edition-option-name";
      name.textContent = `${ed.code} · ${ed.name}`;
      const badge = document.createElement("span");
      badge.className = "edition-option-badge";
      const isPublic = publicEditionIds.has(ed.id);
      const isDefault = ed.id === defaultEditionId;
      badge.textContent = (ed.id === activeEditionId && isDefault)
        ? "默认 · 当前使用"
        : (ed.id === activeEditionId
          ? "当前使用"
          : (isDefault ? "默认展陈" : (isAdminUser && !isPublic ? "仅管理员" : ed.badge)));
      head.append(name, badge);

      const medium = document.createElement("p");
      medium.className = "edition-option-medium";
      medium.textContent = ed.medium;

      const foot = document.createElement("div");
      foot.className = "edition-swatches";
      const dots = document.createElement("div");
      dots.className = "edition-swatch-dots";
      (ed.palette || []).forEach((hex) => {
        const dot = document.createElement("i");
        dot.style.backgroundColor = hex;
        dots.append(dot);
      });
      foot.append(dots);

      if (isAdminUser) {
        const ctrls = document.createElement("div");
        ctrls.className = "admin-card-ctrls";
        ctrls.addEventListener("click", (e) => e.stopPropagation());

        const defLabel = document.createElement("label");
        defLabel.className = "admin-vis-toggle is-default-radio";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "admin-default-edition";
        radio.checked = isDefault;
        radio.addEventListener("change", () => {
          if (radio.checked) {
            defaultEditionId = ed.id;
            publicEditionIds.add(ed.id);
            renderEditionList();
          }
        });
        const defTxt = document.createElement("span");
        defTxt.textContent = "默认";
        defLabel.append(radio, defTxt);

        const visLabel = document.createElement("label");
        visLabel.className = "admin-vis-toggle";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = isPublic;
        cb.addEventListener("change", () => {
          if (cb.checked) {
            publicEditionIds.add(ed.id);
          } else if (ed.id === defaultEditionId) {
            cb.checked = true;
            showToast("默认展示主题必须对访客可见，请先将其他主题设为默认");
          } else if (publicEditionIds.size > 1) {
            publicEditionIds.delete(ed.id);
          } else {
            cb.checked = true;
            showToast("至少需要保留 1 套对访客可见的主题");
          }
          renderEditionList();
        });
        const txt = document.createElement("span");
        txt.textContent = "可见";
        visLabel.append(cb, txt);

        ctrls.append(defLabel, visLabel);
        foot.append(ctrls);
      }

      card.append(head, medium, foot);
      const selectEd = () => {
        inspectEdition(ed.id);
        applyEdition(ed.id);
      };
      card.addEventListener("click", selectEd);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectEd();
        }
      });
      editionListEl.append(card);
    });
  }

  function enforceVisibleEdition() {
    const allowed = getAvailableEditions();
    if (!allowed.some((ed) => ed.id === activeEditionId)) {
      const fallback = allowed.find((ed) => ed.id === defaultEditionId) || allowed[0];
      applyEdition(fallback.id, { persist: false, silent: true });
    } else {
      renderEditionList();
      buildCommandItems();
    }
  }

  if (saveVisBtn) {
    saveVisBtn.addEventListener("click", async () => {
      const list = Array.from(publicEditionIds);
      if (!list.includes(defaultEditionId)) list.push(defaultEditionId);
      saveVisBtn.disabled = true;
      try {
        const res = await fetch(`${ID_URL}/api/portal/editions`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visible_editions: list,
            default_edition: defaultEditionId
          })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const resp = await res.json().catch(() => ({}));
        if (Array.isArray(resp.visible_editions) && resp.visible_editions.length) {
          publicEditionIds = new Set(resp.visible_editions);
        }
        if (resp.default_edition && editions.some((e) => e.id === resp.default_edition)) {
          defaultEditionId = resp.default_edition;
        }
        renderEditionList();
        applyEdition(activeEditionId, { persist: true, silent: true });
        const defName = getEditionById(defaultEditionId)?.name || defaultEditionId;
        showToast(`已保存：访客可见 ${publicEditionIds.size} 套，默认展示「${defName}」`);
      } catch (err) {
        showToast(`保存失败（${err.message}），请确认已登录管理员账号`);
      } finally {
        saveVisBtn.disabled = false;
      }
    });
  }

  function openPromptsSheet() {
    if (!promptsBackdrop) return;
    closeCmd();
    closeIdSheet();
    promptsBackdrop.classList.add("open");
    inspectEdition(activeEditionId);
  }

  function closePromptsSheet() {
    if (!promptsBackdrop) return;
    promptsBackdrop.classList.remove("open");
  }

  ["open-prompts", "hero-open-prompt", "closing-prompt-btn", "footer-open-prompts"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", openPromptsSheet);
  });

  const closePromptsBtn = document.getElementById("close-prompts");
  if (closePromptsBtn) closePromptsBtn.addEventListener("click", closePromptsSheet);
  if (promptsBackdrop) {
    promptsBackdrop.addEventListener("click", (e) => {
      if (e.target === promptsBackdrop) closePromptsSheet();
    });
  }
  if (applyEditionBtn) {
    applyEditionBtn.addEventListener("click", () => applyEdition(inspectedEditionId));
  }
  if (copyPromptBtn) {
    copyPromptBtn.addEventListener("click", () => {
      const text = readerCodeEl?.textContent || "";
      navigator.clipboard?.writeText(text)
        .then(() => showToast("已复制当前 DESIGN_PROMPT.md"))
        .catch(() => showToast("复制失败，请手动选中复制"));
    });
  }

  async function loadPromptManifest() {
    let hasExplicitSelection = false;
    try {
      const urlEd = new URLSearchParams(window.location.search).get("edition");
      const savedEd = localStorage.getItem(EDITION_STORAGE_KEY);
      hasExplicitSelection = Boolean(urlEd || savedEd);
    } catch (e) {}

    // Mount the initial edition skeleton immediately without blocking on remote API
    applyEdition(activeEditionId, { persist: false, silent: true });

    try {
      const res = await fetch("prompts/manifest.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.defaultEdition) defaultEditionId = data.defaultEdition;
      if (Array.isArray(data.editions) && data.editions.length) {
        editions = data.editions;
        publicEditionIds = new Set(editions.filter((e) => e.public !== false).map((e) => e.id));
      }
      if (!hasExplicitSelection && editions.some((e) => e.id === defaultEditionId)) {
        activeEditionId = defaultEditionId;
      }
      applyEdition(activeEditionId, { persist: false, silent: true });
    } catch (e) {}
    try {
      const visRes = await fetch(`${ID_URL}/api/portal/editions`, { cache: "no-store" });
      if (visRes.ok) {
        const visData = await visRes.json();
        if (Array.isArray(visData.visible_editions) && visData.visible_editions.length) {
          publicEditionIds = new Set(visData.visible_editions);
        }
        if (visData.default_edition && editions.some((e) => e.id === visData.default_edition)) {
          defaultEditionId = visData.default_edition;
          if (!hasExplicitSelection) activeEditionId = defaultEditionId;
        }
      }
    } catch (e) {}
    enforceVisibleEdition();
    applyEdition(activeEditionId, { persist: false, silent: true });
  }

  /* -------------------------------------------------------------------------
   * 3. Spring-Physics Kinetic Dot Field (adapts palette to active edition)
   * ------------------------------------------------------------------------- */
  const canvas = document.getElementById("kinetic-field");
  if (canvas && canvas.getContext) {
    const ctx = canvas.getContext("2d");
    let width = 0;
    let height = 0;
    let dpr = 1;

    const pointer = {
      tx: -999, ty: -999,
      x: -999, y: -999,
      vx: 0, vy: 0,
      active: false,
      dragging: false
    };

    const ripples = [];
    let rafId = null;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = rect.width || window.innerWidth;
      height = rect.height || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderFrame(true);
    }

    function pushRipple(x, y, strength = 1) {
      if (reducedMotion) return;
      ripples.push({ x, y, r: 6, maxR: 210 * strength, alpha: 0.4 * strength });
      if (ripples.length > 8) ripples.shift();
      ensureLoop();
    }

    function renderFrame(staticOnly = false) {
      ctx.clearRect(0, 0, width, height);
      const isDark = activeEditionId === "kinetic-obsidian";

      if (!staticOnly && pointer.active) {
        const stiffness = pointer.dragging ? 0.22 : 0.14;
        const damping = 0.76;
        pointer.vx = (pointer.vx + (pointer.tx - pointer.x) * stiffness) * damping;
        pointer.vy = (pointer.vy + (pointer.ty - pointer.y) * stiffness) * damping;
        pointer.x += pointer.vx;
        pointer.y += pointer.vy;
      }

      const speed = Math.hypot(pointer.vx, pointer.vy);
      const radius = pointer.dragging ? 220 : 175;
      const gap = width < 640 ? 36 : 32;
      const offsetX = (width % gap) / 2;
      const offsetY = (height % gap) / 2;

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 4.6;
        rp.alpha *= 0.94;
        if (rp.alpha < 0.015 || rp.r > rp.maxR) ripples.splice(i, 1);
      }

      for (let gx = offsetX; gx <= width; gx += gap) {
        for (let gy = offsetY; gy <= height; gy += gap) {
          let dx = 0;
          let dy = 0;
          let energy = 0;

          if (!reducedMotion && pointer.active) {
            const rx = gx - pointer.x;
            const ry = gy - pointer.y;
            const dist = Math.hypot(rx, ry);
            if (dist < radius && dist > 0.001) {
              const falloff = 1 - dist / radius;
              const pull = falloff * falloff * (pointer.dragging ? 11 : 6);
              dx += (rx / dist) * -pull + pointer.vx * falloff * 0.2;
              dy += (ry / dist) * -pull + pointer.vy * falloff * 0.2;
              energy = Math.max(energy, falloff);
            }
          }

          for (let i = 0; i < ripples.length; i++) {
            const rp = ripples[i];
            const dist = Math.hypot(gx - rp.x, gy - rp.y);
            const band = Math.abs(dist - rp.r);
            if (band < 34) {
              const wave = (1 - band / 34) * rp.alpha;
              if (dist > 0.001) {
                dx += ((gx - rp.x) / dist) * wave * 11;
                dy += ((gy - rp.y) / dist) * wave * 11;
              }
              energy = Math.max(energy, wave * 1.35);
            }
          }

          if (isDark) {
            const alpha = Math.min(0.72, 0.11 + energy * 0.48 + (speed > 2 ? energy * 0.12 : 0));
            const size = 1 + energy * 1.3;
            ctx.fillStyle = energy > 0.15
              ? `rgba(196, 214, 245, ${alpha.toFixed(3)})`
              : `rgba(154, 162, 177, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx + dx, gy + dy, size, 0, Math.PI * 2);
            ctx.fill();
          } else if (activeEditionId === "cyanotype-archive") {
            const alpha = Math.min(0.45, 0.09 + energy * 0.28);
            const size = 0.9 + energy * 1.1;
            ctx.fillStyle = `rgba(248, 246, 240, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx + dx, gy + dy, size, 0, Math.PI * 2);
            ctx.fill();
          } else if (activeEditionId === "cassette-riso") {
            const alpha = Math.min(0.42, 0.08 + energy * 0.28);
            const size = 1.0 + energy * 1.2;
            ctx.fillStyle = energy > 0.18
              ? `rgba(240, 84, 79, ${alpha.toFixed(3)})`
              : `rgba(27, 59, 72, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx + dx, gy + dy, size, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const alpha = Math.min(0.36, 0.075 + energy * 0.24);
            const size = 0.9 + energy * 1.1;
            ctx.fillStyle = `rgba(22, 44, 70, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(gx + dx, gy + dy, size, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      if (staticOnly) return;

      const settled = (!pointer.active || (Math.abs(pointer.tx - pointer.x) < 0.25 && Math.abs(pointer.ty - pointer.y) < 0.25 && speed < 0.08))
        && ripples.length === 0;

      if (!settled) {
        rafId = requestAnimationFrame(() => renderFrame(false));
      } else {
        rafId = null;
      }
    }

    function ensureLoop() {
      if (reducedMotion || rafId !== null) return;
      rafId = requestAnimationFrame(() => renderFrame(false));
    }

    repaintCanvas = () => resize();
    resize();
    window.addEventListener("resize", resize);

    if (finePointer && !reducedMotion) {
      let lastRippleTime = 0;
      window.addEventListener("pointermove", (e) => {
        if (!pointer.active) {
          pointer.x = e.clientX;
          pointer.y = e.clientY;
        }
        pointer.active = true;
        pointer.tx = e.clientX;
        pointer.ty = e.clientY;
        if (pointer.dragging && performance.now() - lastRippleTime > 110) {
          lastRippleTime = performance.now();
          pushRipple(e.clientX, e.clientY, 0.72);
        }
        ensureLoop();
      }, { passive: true });

      window.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button, a, input")) return;
        pointer.dragging = true;
        pointer.active = true;
        pointer.tx = e.clientX;
        pointer.ty = e.clientY;
        pushRipple(e.clientX, e.clientY, 1.0);
      }, { passive: true });

      window.addEventListener("pointerup", () => { pointer.dragging = false; }, { passive: true });
      window.addEventListener("pointerleave", () => {
        pointer.dragging = false;
        pointer.active = false;
        ensureLoop();
      });
    }
  }

  /* -------------------------------------------------------------------------
   * 4. Tools Loader (tools.json, cache: "no-store") -> Hero Desk & Selected Works
   * ------------------------------------------------------------------------- */
  let loadedTools = [];
  let featuredWorkIndex = 0;

  let deskListEl = document.getElementById("desk-list");
  let deskFilterEl = document.getElementById("desk-filter");
  let appsCountEl = document.getElementById("apps-count");
  let metricLiveCountEl = document.getElementById("metric-live-count");
  let statusBanner = document.getElementById("status-banner");
  let worksTabsEl = document.getElementById("works-tabs");
  let worksStageEl = document.getElementById("works-stage");

  function cleanHost(url) {
    if (!url) return "未分配域名";
    return url.replace(/^https?:\/\//, "").replace(/^\/\//, "");
  }

  function renderDeskRows(query = "") {
    if (!deskListEl) return;
    const q = query.trim().toLowerCase();
    const list = q
      ? loadedTools.filter((t) => {
          const hay = `${t.name} ${t.enName || ""} ${t.desc || ""} ${t.tag || ""} ${(t.stack || []).join(" ")} ${cleanHost(t.url)}`.toLowerCase();
          return hay.includes(q);
        })
      : loadedTools;

    deskListEl.innerHTML = "";
    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "desk-empty";
      empty.textContent = "没有匹配的应用，试试清空筛选词或按 ⌘K 搜索命令";
      deskListEl.append(empty);
      return;
    }

    list.forEach((tool) => {
      const isLive = tool.status === "live" && Boolean(tool.url);
      const row = document.createElement(isLive ? "a" : "div");
      row.className = "desk-row";
      if (isLive) row.href = tool.url;

      const main = document.createElement("div");
      main.className = "desk-row-main";

      const glyph = document.createElement("span");
      glyph.className = "desk-glyph";
      if (tool.accent) glyph.dataset.accent = tool.accent;
      glyph.textContent = tool.glyph || tool.name.slice(0, 1);

      const textWrap = document.createElement("div");
      textWrap.className = "desk-row-text";

      const title = document.createElement("div");
      title.className = "desk-row-title";
      const strong = document.createElement("strong");
      strong.textContent = tool.name;
      title.append(strong);
      if (tool.enName) {
        const en = document.createElement("span");
        en.className = "desk-row-en";
        en.textContent = tool.enName;
        title.append(en);
      }

      const sub = document.createElement("p");
      sub.className = "desk-row-sub";
      sub.textContent = tool.highlights || tool.desc || "";

      textWrap.append(title, sub);
      main.append(glyph, textWrap);

      const right = document.createElement("div");
      right.className = "desk-row-right";

      const host = document.createElement("span");
      host.className = "desk-host";
      host.textContent = cleanHost(tool.url);

      const pill = document.createElement("span");
      pill.className = `status-pill ${isLive ? "live" : "soon"}`;
      pill.textContent = isLive ? "Live ↗" : "Soon";

      right.append(host, pill);
      row.append(main, right);
      deskListEl.append(row);
    });
  }

  function renderSelectedWorks() {
    if (!worksTabsEl || !worksStageEl) return;
    worksTabsEl.innerHTML = "";
    worksStageEl.innerHTML = "";

    loadedTools.forEach((tool, idx) => {
      const tab = document.createElement("button");
      tab.type = "button";
      tab.className = `work-tab${idx === featuredWorkIndex ? " is-active" : ""}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", idx === featuredWorkIndex ? "true" : "false");
      tab.textContent = `${tool.name} · ${tool.tag || "应用"}`;
      tab.addEventListener("click", () => {
        featuredWorkIndex = idx;
        renderSelectedWorks();
      });
      worksTabsEl.append(tab);

      const isLive = tool.status === "live" && Boolean(tool.url);
      const card = document.createElement("article");
      card.className = `work-card${idx === featuredWorkIndex ? " is-featured" : ""}`;
      if (tool.accent) card.dataset.accent = tool.accent;

      const top = document.createElement("div");

      const head = document.createElement("div");
      head.className = "work-card-head";
      const kicker = document.createElement("span");
      kicker.className = "work-kicker";
      kicker.textContent = cleanHost(tool.url);
      const sso = document.createElement("span");
      sso.className = "work-sso";
      sso.textContent = tool.sso || "独立部署";
      head.append(kicker, sso);

      const titleRow = document.createElement("div");
      titleRow.className = "work-title-row";
      const h3 = document.createElement("h3");
      h3.className = "work-title";
      h3.textContent = tool.name;
      titleRow.append(h3);
      if (tool.enName) {
        const en = document.createElement("span");
        en.className = "work-en";
        en.textContent = tool.enName;
        titleRow.append(en);
      }

      const desc = document.createElement("p");
      desc.className = "work-desc";
      desc.textContent = tool.desc || "";

      const highlights = document.createElement("p");
      highlights.className = "work-highlights";
      highlights.textContent = tool.highlights || "";

      top.append(head, titleRow, desc, highlights);

      const foot = document.createElement("div");
      foot.className = "work-foot";

      const stack = document.createElement("div");
      stack.className = "work-stack";
      (tool.stack || []).forEach((s) => {
        const sp = document.createElement("span");
        sp.textContent = s;
        stack.append(sp);
      });

      if (isLive) {
        const cta = document.createElement("a");
        cta.className = "work-cta";
        cta.href = tool.url;
        cta.textContent = "打开应用 ↗";
        foot.append(stack, cta);
      } else {
        const soon = document.createElement("span");
        soon.className = "work-sso";
        soon.textContent = "筹备上线";
        foot.append(stack, soon);
      }

      card.append(top, foot);
      worksStageEl.append(card);
    });
  }

  if (deskFilterEl) {
    deskFilterEl.addEventListener("input", (e) => renderDeskRows(e.target.value));
  }

  function syncDeskSearchVisibility() {
    const wrap = deskFilterEl?.closest(".desk-search-wrap");
    if (wrap) wrap.hidden = loadedTools.length < 4;
  }

  async function loadTools() {
    try {
      const res = await fetch("tools.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      loadedTools = (data.tools || [])
        .slice()
        .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

      const liveCount = loadedTools.filter((t) => t.status === "live" && t.url).length;
      if (appsCountEl) appsCountEl.textContent = `${liveCount} Live · 2 Lab`;
      if (metricLiveCountEl) metricLiveCountEl.textContent = String(liveCount);

      syncDeskSearchVisibility();
      renderDeskRows(deskFilterEl?.value || "");
      renderSelectedWorks();
      renderRisoConsole();
      buildCommandItems();
    } catch (err) {
      if (statusBanner) {
        statusBanner.hidden = false;
        statusBanner.textContent = `工具清单加载失败（${err.message}）。你仍可直接访问 fapiaohe.wayne-apps.online 或 health.wayne-apps.online。`;
      }
    }
  }

  /* -------------------------------------------------------------------------
   * 5. Ongoing Explorations Interactive Switcher (ming & OFF-DUTY)
   * ------------------------------------------------------------------------- */
  const LAB_ITEMS = {
    ming: {
      name: "ming",
      status: "概念验证 · Ver. 0.1",
      desc: "正在打磨中的独立实验方向。先验证核心体验与日常手感，成熟后再决定是否正式挂入独立子域名。",
      meta: "Lab 01 · 架构草图与交互手感验证中"
    },
    plush: {
      name: "OFF-DUTY",
      status: "即将上线 · Ver. 0.2",
      desc: "AI 驱动的潮牌棉花娃娃形象展示与零门槛纯玩互动体验，已完成 Ver. 0.2 设定与材质打样，即将正式上线。",
      meta: "Lab 02 · 即将上线，纯玩数字展柜筹备中"
    }
  };

  let activeLabKey = "ming";
  let labNameEl = document.getElementById("lab-name");
  let labStatusEl = document.getElementById("lab-status");
  let labDescEl = document.getElementById("lab-desc");
  let labMetaEl = document.getElementById("lab-meta");
  let labPills = document.querySelectorAll(".lab-pill");

  function renderLab(key = activeLabKey) {
    const item = LAB_ITEMS[key];
    if (!item) return;
    activeLabKey = key;
    labPills.forEach((p) => {
      const active = p.getAttribute("data-lab") === key;
      p.classList.toggle("is-active", active);
      p.setAttribute("aria-selected", active ? "true" : "false");
    });
    if (labNameEl) labNameEl.textContent = item.name;
    if (labStatusEl) labStatusEl.textContent = item.status;
    if (labDescEl) labDescEl.textContent = item.desc;
    if (labMetaEl) labMetaEl.textContent = item.meta;
  }

  function bindLabPills() {
    labPills.forEach((pill) => {
      pill.addEventListener("click", () => renderLab(pill.getAttribute("data-lab")));
    });
    renderLab(activeLabKey);
  }
  bindLabPills();

  /* -------------------------------------------------------------------------
   * 6. Instant ⌘K Command Palette (0ms open, full keyboard nav)
   * ------------------------------------------------------------------------- */
  const cmdBackdrop = document.getElementById("cmd-backdrop");
  const cmdInput = document.getElementById("cmd-input");
  const cmdList = document.getElementById("cmd-list");
  const openCmdBtn = document.getElementById("open-cmd");
  let closingCmdBtn = document.getElementById("closing-cmd-btn");

  let allCommands = [];
  let filteredCommands = [];
  let selectedIndex = 0;

  function buildCommandItems() {
    const toolCmds = loadedTools.map((tool) => {
      const isLive = tool.status === "live" && Boolean(tool.url);
      return {
        label: isLive ? `打开 ${tool.name}` : `${tool.name}（筹备中）`,
        keywords: `${tool.name} ${tool.enName || ""} ${tool.tag || ""} ${(tool.stack || []).join(" ")}`.toLowerCase(),
        meta: isLive ? cleanHost(tool.url) : "Soon",
        run: () => {
          if (isLive) {
            window.location.href = tool.url;
          } else {
            showToast(`${tool.name} 正在筹备上线`);
          }
        }
      };
    });

    const editionCmds = getAvailableEditions().map((ed) => ({
      label: `切换展陈：${ed.code} · ${ed.name}`,
      keywords: `prompt theme edition 皮肤 风格 展陈 ${ed.name} ${ed.enName || ""} ${ed.id}`.toLowerCase(),
      meta: ed.id === activeEditionId ? "当前使用" : ed.enName,
      run: () => applyEdition(ed.id)
    }));

    allCommands = [
      ...toolCmds,
      ...editionCmds,
      {
        label: "打开提示词展陈库（阅读 DESIGN_PROMPT.md）",
        keywords: "prompt design_prompt 提示词 展陈 查看 复制",
        meta: "prompts/manifest.json",
        run: () => openPromptsSheet()
      },
      {
        label: "查看 GitHub 开源仓库",
        keywords: "github git repo source code 开源 仓库 wayneapps-portal",
        meta: "gold-fire-earth/WayneApps-Portal",
        run: () => window.open(REPO_URL, "_blank", "noopener,noreferrer")
      },
      {
        label: "Wayne ID 统一身份说明",
        keywords: "id sso login auth 登录 统一身份 通行证",
        meta: "id.wayne-apps.online",
        run: () => openIdSheet()
      },
      {
        label: "复制当前展陈直链（?edition=...）",
        keywords: "copy share edition link theme 分享 主题 直链 复制",
        meta: `?edition=${activeEditionId}`,
        run: () => {
          const u = new URL(window.location.href);
          u.searchParams.set("edition", activeEditionId);
          navigator.clipboard?.writeText(u.toString())
            .then(() => showToast(`已复制当前展陈直链：?edition=${activeEditionId}`))
            .catch(() => showToast(u.toString()));
        }
      },
      {
        label: "复制门户网址",
        keywords: "copy url link 复制 链接",
        meta: window.location.host || "wayne-apps.online",
        run: () => {
          const base = `${window.location.origin}/`;
          navigator.clipboard?.writeText(base)
            .then(() => showToast(`已复制 ${base}`))
            .catch(() => showToast("请手动复制浏览器地址栏"));
        }
      }
    ];
    renderCommands(cmdInput?.value || "");
  }

  function renderCommands(query) {
    if (!cmdList) return;
    const q = query.trim().toLowerCase();
    filteredCommands = q
      ? allCommands.filter((c) => c.label.toLowerCase().includes(q) || c.keywords.includes(q))
      : allCommands;

    selectedIndex = 0;
    cmdList.innerHTML = "";

    if (!filteredCommands.length) {
      const li = document.createElement("li");
      li.className = "cmd-empty";
      li.textContent = "没有匹配的命令、应用或展陈风格";
      cmdList.append(li);
      return;
    }

    filteredCommands.forEach((cmd, idx) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cmd-item";
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", idx === selectedIndex ? "true" : "false");

      const left = document.createElement("span");
      left.textContent = cmd.label;
      const right = document.createElement("span");
      right.className = "cmd-item-meta";
      right.textContent = cmd.meta;

      btn.append(left, right);
      btn.addEventListener("mouseenter", () => setSelectedIndex(idx));
      btn.addEventListener("click", () => {
        closeCmd();
        cmd.run();
      });

      li.append(btn);
      cmdList.append(li);
    });
  }

  function setSelectedIndex(idx) {
    if (!filteredCommands.length) return;
    selectedIndex = (idx + filteredCommands.length) % filteredCommands.length;
    cmdList.querySelectorAll(".cmd-item").forEach((item, i) => {
      item.setAttribute("aria-selected", i === selectedIndex ? "true" : "false");
    });
  }

  function openCmd() {
    if (!cmdBackdrop) return;
    closeIdSheet();
    closePromptsSheet();
    cmdBackdrop.classList.add("open");
    if (cmdInput) {
      cmdInput.value = "";
      renderCommands("");
      cmdInput.focus();
    }
  }

  function closeCmd() {
    if (!cmdBackdrop) return;
    cmdBackdrop.classList.remove("open");
  }

  if (openCmdBtn) openCmdBtn.addEventListener("click", openCmd);
  if (closingCmdBtn) closingCmdBtn.addEventListener("click", openCmd);
  if (cmdBackdrop) {
    cmdBackdrop.addEventListener("click", (e) => {
      if (e.target === cmdBackdrop) closeCmd();
    });
  }
  if (cmdInput) {
    cmdInput.addEventListener("input", (e) => renderCommands(e.target.value));
    cmdInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex(selectedIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex(selectedIndex - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const target = filteredCommands[selectedIndex];
        if (target) {
          closeCmd();
          target.run();
        }
      }
    });
  }

  /* -------------------------------------------------------------------------
   * 7. Wayne ID Unified Identity Session Integration (/api/session)
   * ------------------------------------------------------------------------- */
  const idBackdrop = document.getElementById("id-backdrop");
  const closeIdBtn = document.getElementById("close-id");
  const goIdLink = document.getElementById("go-id-link");
  let closingIdLink = document.getElementById("closing-id-link");
  const accountLink = document.getElementById("account-link");
  const accountLabel = document.getElementById("account-link-label");
  const accountDot = document.getElementById("account-dot");
  const accountLock = document.getElementById("account-lock");
  function getLoginHref() {
    return `${ID_URL}/login?next=${encodeURIComponent(location.origin + "/")}&edition=${encodeURIComponent(activeEditionId)}`;
  }
  function getIdHomeHref() {
    return `${ID_URL}/?edition=${encodeURIComponent(activeEditionId)}`;
  }
  const LOGOUT_HREF = `${ID_URL}/logout?post_logout_redirect_uri=${encodeURIComponent(location.origin + "/")}`;
  let currentUser = null;

  function openIdSheet() {
    if (!idBackdrop) return;
    closeCmd();
    closePromptsSheet();
    idBackdrop.classList.add("open");
    closeIdBtn?.focus();
  }

  function closeIdSheet() {
    if (!idBackdrop) return;
    idBackdrop.classList.remove("open");
  }

  if (closeIdBtn) closeIdBtn.addEventListener("click", closeIdSheet);
  if (idBackdrop) {
    idBackdrop.addEventListener("click", (e) => {
      if (e.target === idBackdrop) closeIdSheet();
    });
  }

  function applyAccount(me) {
    currentUser = me && me.preferred_username ? me : null;
    isAdminUser = Boolean(currentUser && currentUser.role === "owner");
    enforceVisibleEdition();
    if (currentUser) {
      if (accountLabel) accountLabel.textContent = currentUser.preferred_username;
      if (accountDot) accountDot.hidden = false;
      if (accountLock) {
        accountLock.hidden = true;
        accountLock.style.display = "none";
      }
      const idHome = getIdHomeHref();
      if (accountLink) {
        accountLink.classList.remove("primary");
        accountLink.classList.add("is-signed-in");
        accountLink.href = idHome;
        accountLink.title = `Wayne ID · ${currentUser.preferred_username}`;
      }
      if (goIdLink) {
        goIdLink.href = idHome;
        goIdLink.textContent = "进入账号中心";
      }
      if (closingIdLink) {
        closingIdLink.href = idHome;
        closingIdLink.textContent = `账号中心 · ${currentUser.preferred_username}`;
      }
      const actions = document.querySelector(".id-card-actions");
      if (actions && !document.getElementById("id-logout-link")) {
        const logout = document.createElement("a");
        logout.id = "id-logout-link";
        logout.className = "ctrl-btn";
        logout.href = LOGOUT_HREF;
        logout.textContent = "退出登录";
        actions.prepend(logout);
      }
    } else {
      const loginHref = getLoginHref();
      if (accountLabel) accountLabel.textContent = "登录";
      if (accountDot) accountDot.hidden = true;
      if (accountLock) {
        accountLock.hidden = false;
        accountLock.style.display = "";
      }
      if (accountLink) {
        accountLink.classList.add("primary");
        accountLink.classList.remove("is-signed-in");
        accountLink.href = loginHref;
        accountLink.title = "登录 Wayne ID";
      }
      if (goIdLink) {
        goIdLink.href = loginHref;
        goIdLink.textContent = "登录 Wayne ID";
      }
      if (closingIdLink) {
        closingIdLink.href = loginHref;
        closingIdLink.textContent = "前往 Wayne ID";
      }
      const oldLogout = document.getElementById("id-logout-link");
      if (oldLogout) oldLogout.remove();
    }
  }

  if (accountLink) {
    accountLink.addEventListener("click", (e) => {
      if (currentUser) {
        e.preventDefault();
        openIdSheet();
      }
    });
  }

  function syncIdLinks() {
    const href = currentUser ? getIdHomeHref() : getLoginHref();
    if (accountLink) accountLink.href = href;
    if (goIdLink) goIdLink.href = href;
    if (closingIdLink) closingIdLink.href = href;
  }

  syncIdLinks();
  fetch(`${ID_URL}/api/session`, { credentials: "include", cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((me) => applyAccount(me && me.authenticated ? me : null))
    .catch(() => applyAccount(null));

  /* Global Keyboard Shortcuts */
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (cmdBackdrop?.classList.contains("open")) {
        closeCmd();
      } else {
        openCmd();
      }
    } else if (e.key === "Escape") {
      closeCmd();
      closeIdSheet();
      closePromptsSheet();
    }
  });

  /* Re-bind Shared Data & Interactive Slots after Multi-Skeleton Layout Swap */
  rebindStageDOM = (preservedQuery = "") => {
    deskEditionNote = document.getElementById("desk-edition-note");
    deskListEl = document.getElementById("desk-list");
    deskFilterEl = document.getElementById("desk-filter");
    appsCountEl = document.getElementById("apps-count");
    metricLiveCountEl = document.getElementById("metric-live-count");
    statusBanner = document.getElementById("status-banner");
    worksTabsEl = document.getElementById("works-tabs");
    worksStageEl = document.getElementById("works-stage");
    labNameEl = document.getElementById("lab-name");
    labStatusEl = document.getElementById("lab-status");
    labDescEl = document.getElementById("lab-desc");
    labMetaEl = document.getElementById("lab-meta");
    labPills = document.querySelectorAll(".lab-pill");
    closingCmdBtn = document.getElementById("closing-cmd-btn");
    closingIdLink = document.getElementById("closing-id-link");

    const ed = getEditionById(activeEditionId);
    if (ed && deskEditionNote) deskEditionNote.textContent = `当前展陈：${ed.code} · ${ed.name}`;

    if (deskFilterEl) {
      deskFilterEl.value = preservedQuery;
      deskFilterEl.addEventListener("input", (e) => renderDeskRows(e.target.value));
    }
    if (closingCmdBtn) closingCmdBtn.addEventListener("click", openCmd);
    ["hero-open-prompt", "closing-prompt-btn"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", openPromptsSheet);
    });

    bindLabPills();
    applyAccount(currentUser);

    if (loadedTools.length) {
      const liveCount = loadedTools.filter((t) => t.status === "live" && t.url).length;
      if (appsCountEl) appsCountEl.textContent = `${liveCount} Live · 2 Lab`;
      if (metricLiveCountEl) metricLiveCountEl.textContent = String(liveCount);
      syncDeskSearchVisibility();
      renderDeskRows(preservedQuery);
      renderSelectedWorks();
    }
    renderRisoConsole();
  };

  /* -------------------------------------------------------------------------
   * 7.5 Edition 04 Hardware Desk (Cartridge Case Carousel + 4-Stage Swap + Per-Cart BGM)
   * ------------------------------------------------------------------------- */
  let insertedCartId = null;
  let risoUserEjected = false;
  let focusedCartIndex = 0;
  let audioCtx = null;
  let swapTimers = [];
  let risoBgmAudio = null;
  let currentBgmSrc = "";
  let bgmFadeRaf = null;
  let staticNodes = null;
  let risoKeyHandler = null;
  const BGM_MUTE_KEY = "wayne_riso_bgm_muted";
  const BGM_TARGET_VOL = 0.36;
  const MYSTERY_COVER = "assets/art/04-cassette-riso/cart-mystery.webp";

  let risoBgmMuted = false;
  try {
    risoBgmMuted = localStorage.getItem(BGM_MUTE_KEY) === "1";
  } catch (e) {}

  function clearSwapTimers() {
    swapTimers.forEach((id) => clearTimeout(id));
    swapTimers = [];
  }

  function scheduleSwap(fn, ms) {
    const id = setTimeout(fn, ms);
    swapTimers.push(id);
    return id;
  }

  function ensureAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function createNoiseBuffer(ctx, durationSec) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function playCartSound(type = "insert") {
    try {
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (type === "tick") {
        // Crisp 14ms mechanical plastic ratchet click for cartridge case browsing
        const click = ctx.createBufferSource();
        click.buffer = createNoiseBuffer(ctx, 0.016);
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 2150;
        bp.Q.value = 2.4;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        click.connect(bp).connect(gain).connect(ctx.destination);
        click.start(now);
        click.stop(now + 0.016);

        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        body.type = "triangle";
        body.frequency.setValueAtTime(860, now);
        body.frequency.exponentialRampToValueAtTime(340, now + 0.014);
        bodyGain.gain.setValueAtTime(0.055, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);
        body.connect(bodyGain).connect(ctx.destination);
        body.start(now);
        body.stop(now + 0.016);
      } else if (type === "insert") {
        // 1) Slow plastic rail slide ("嚓————", 0 -> 390ms)
        const slideSrc = ctx.createBufferSource();
        slideSrc.buffer = createNoiseBuffer(ctx, 0.42);
        const slideBp = ctx.createBiquadFilter();
        slideBp.type = "bandpass";
        slideBp.frequency.setValueAtTime(640, now);
        slideBp.frequency.exponentialRampToValueAtTime(1180, now + 0.36);
        slideBp.Q.value = 1.9;
        const slideGain = ctx.createGain();
        slideGain.gain.setValueAtTime(0.001, now);
        slideGain.gain.linearRampToValueAtTime(0.068, now + 0.08);
        slideGain.gain.setValueAtTime(0.062, now + 0.30);
        slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.40);
        slideSrc.connect(slideBp).connect(slideGain).connect(ctx.destination);
        slideSrc.start(now);
        slideSrc.stop(now + 0.41);

        // 2) Tactile pin contact ("咔" at 395ms) + firm latch seat ("嗒!" at 475ms)
        [
          { t: 0.395, f0: 145, f1: 56, clickF: 2600, vol: 0.13 },
          { t: 0.475, f0: 108, f1: 40, clickF: 3500, vol: 0.21 }
        ].forEach(({ t, f0, f1, clickF, vol }) => {
          const thud = ctx.createOscillator();
          const thudGain = ctx.createGain();
          thud.type = "triangle";
          thud.frequency.setValueAtTime(f0, now + t);
          thud.frequency.exponentialRampToValueAtTime(f1, now + t + 0.036);
          thudGain.gain.setValueAtTime(vol, now + t);
          thudGain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.042);
          thud.connect(thudGain).connect(ctx.destination);
          thud.start(now + t);
          thud.stop(now + t + 0.045);

          const snap = ctx.createBufferSource();
          snap.buffer = createNoiseBuffer(ctx, 0.022);
          const hp = ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.value = clickF;
          const snapGain = ctx.createGain();
          snapGain.gain.setValueAtTime(vol * 0.72, now + t);
          snapGain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.02);
          snap.connect(hp).connect(snapGain).connect(ctx.destination);
          snap.start(now + t);
          snap.stop(now + t + 0.022);
        });
      } else if (type === "chime") {
        // Crisp handheld 8-bit boot chime ("叮—咚")
        [
          { t: 0.0, freq: 1046.5, dur: 0.08 },
          { t: 0.075, freq: 1567.98, dur: 0.19 }
        ].forEach(({ t, freq, dur }) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "square";
          osc.frequency.setValueAtTime(freq, now + t);
          gain.gain.setValueAtTime(0.028, now + t);
          gain.gain.exponentialRampToValueAtTime(0.001, now + t + dur);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + dur + 0.01);
        });
      } else {
        // Spring eject snap + gentle upward rail slide ("啪嗒—嚓")
        const snap = ctx.createBufferSource();
        snap.buffer = createNoiseBuffer(ctx, 0.025);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = 2400;
        const snapGain = ctx.createGain();
        snapGain.gain.setValueAtTime(0.15, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
        snap.connect(hp).connect(snapGain).connect(ctx.destination);
        snap.start(now);
        snap.stop(now + 0.025);

        const spring = ctx.createOscillator();
        const springGain = ctx.createGain();
        spring.type = "triangle";
        spring.frequency.setValueAtTime(240, now + 0.01);
        spring.frequency.exponentialRampToValueAtTime(84, now + 0.095);
        springGain.gain.setValueAtTime(0.12, now + 0.01);
        springGain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
        spring.connect(springGain).connect(ctx.destination);
        spring.start(now + 0.01);
        spring.stop(now + 0.105);
      }
    } catch (e) {}
  }

  function startMysteryStatic() {
    try {
      stopMysteryStatic(true);
      const ctx = ensureAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 2.2);
      noise.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1280;
      bp.Q.value = 1.15;

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.028, now + 0.28);

      const hum = ctx.createOscillator();
      hum.type = "sine";
      hum.frequency.value = 62;
      const humGain = ctx.createGain();
      humGain.gain.setValueAtTime(0.0001, now);
      humGain.gain.linearRampToValueAtTime(0.014, now + 0.28);

      noise.connect(bp).connect(noiseGain).connect(ctx.destination);
      hum.connect(humGain).connect(ctx.destination);
      noise.start(now);
      hum.start(now);
      staticNodes = { noise, hum, noiseGain, humGain };
    } catch (e) {}
  }

  function stopMysteryStatic(immediate = false) {
    if (!staticNodes) return;
    const nodes = staticNodes;
    staticNodes = null;
    try {
      const ctx = audioCtx;
      if (ctx && !immediate) {
        const now = ctx.currentTime;
        nodes.noiseGain.gain.cancelScheduledValues(now);
        nodes.humGain.gain.cancelScheduledValues(now);
        nodes.noiseGain.gain.setValueAtTime(nodes.noiseGain.gain.value, now);
        nodes.humGain.gain.setValueAtTime(nodes.humGain.gain.value, now);
        nodes.noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        nodes.humGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        setTimeout(() => {
          try { nodes.noise.stop(); } catch (e) {}
          try { nodes.hum.stop(); } catch (e) {}
        }, 160);
      } else {
        try { nodes.noise.stop(); } catch (e) {}
        try { nodes.hum.stop(); } catch (e) {}
      }
    } catch (e) {}
  }

  function ensureRisoBgm(src) {
    if (!risoBgmAudio) {
      risoBgmAudio = new Audio();
      risoBgmAudio.loop = true;
      risoBgmAudio.preload = "none";
      risoBgmAudio.volume = 0;
    }
    if (src && currentBgmSrc !== src) {
      currentBgmSrc = src;
      risoBgmAudio.src = src;
      risoBgmAudio.currentTime = 0;
    }
    return risoBgmAudio;
  }

  function fadeRisoBgm(targetVol, durationMs, onDone) {
    if (bgmFadeRaf) cancelAnimationFrame(bgmFadeRaf);
    if (!risoBgmAudio) {
      if (onDone) onDone();
      return;
    }
    const audio = risoBgmAudio;
    const startVol = audio.volume;
    const startTime = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * p));
      if (p < 1) {
        bgmFadeRaf = requestAnimationFrame(step);
      } else {
        bgmFadeRaf = null;
        if (onDone) onDone();
      }
    };
    bgmFadeRaf = requestAnimationFrame(step);
  }

  function playCartBgm(cart) {
    if (risoBgmMuted || activeEditionId !== "cassette-riso" || !cart) return;
    if (cart.bgm) {
      stopMysteryStatic(true);
      const audio = ensureRisoBgm(cart.bgm);
      audio.currentTime = 0;
      const p = audio.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
      fadeRisoBgm(BGM_TARGET_VOL, 420);
    } else {
      stopRisoBgmOnly(true);
      startMysteryStatic();
    }
  }

  function stopRisoBgmOnly(immediate = false) {
    if (!risoBgmAudio) return;
    if (immediate) {
      if (bgmFadeRaf) cancelAnimationFrame(bgmFadeRaf);
      risoBgmAudio.volume = 0;
      risoBgmAudio.pause();
      risoBgmAudio.currentTime = 0;
      return;
    }
    fadeRisoBgm(0, 220, () => {
      if (risoBgmAudio) {
        risoBgmAudio.pause();
        risoBgmAudio.currentTime = 0;
      }
    });
  }

  function stopAllRisoAudio(immediate = false) {
    stopRisoBgmOnly(immediate);
    stopMysteryStatic(immediate);
  }

  function getRisoCartridges() {
    const liveCarts = loadedTools.map((t, i) => ({
      id: `tool-${t.id || i}`,
      code: `CART-${String(i + 1).padStart(2, "0")}`,
      name: t.name,
      enName: t.enName || "",
      slogan: t.slogan || t.highlights || t.desc || "",
      cover: t.cover || MYSTERY_COVER,
      bgm: t.bgm || "",
      host: cleanHost(t.url),
      url: t.status === "live" && t.url ? t.url : "",
      badge: t.status === "live" ? "LIVE" : "SOON",
      stack: (t.stack || []).slice(0, 3),
      tone: t.accent === "jade" ? "jade" : (t.accent === "crimson" ? "coral" : "ochre")
    }));
    const labCarts = [
      {
        id: "lab-ming",
        code: `SECRET-${String(liveCarts.length + 1).padStart(2, "0")}`,
        name: LAB_ITEMS.ming.name,
        enName: "Mystery Prototype",
        slogan: "零信息好奇心小实验 · 神秘封存研发中",
        cover: MYSTERY_COVER,
        bgm: "",
        host: "SECRET CARTRIDGE",
        url: "",
        badge: "开发中",
        stack: ["纯玩实验", "敬请期待"],
        tone: "indigo"
      },
      {
        id: "lab-plush",
        code: `SECRET-${String(liveCarts.length + 2).padStart(2, "0")}`,
        name: LAB_ITEMS.plush.name,
        enName: "AI Designer Doll",
        slogan: "AI 潮牌棉花娃娃 · Ver. 0.2 即将解封上线",
        cover: MYSTERY_COVER,
        bgm: "",
        host: "即将上线 · 纯玩零门槛",
        url: "",
        badge: "即将上线",
        stack: ["OFF-DUTY", "Ver. 0.2"],
        tone: "ochre"
      }
    ];
    return [...liveCarts, ...labCarts];
  }

  function renderRisoConsole() {
    const rackEl = document.getElementById("riso-rack");
    const slotEl = document.getElementById("riso-slot");
    if (!rackEl || !slotEl) {
      clearSwapTimers();
      stopAllRisoAudio(true);
      if (risoKeyHandler) {
        window.removeEventListener("keydown", risoKeyHandler);
        risoKeyHandler = null;
      }
      return;
    }

    const carts = getRisoCartridges();
    if (!carts.length) return;
    if (focusedCartIndex >= carts.length) focusedCartIndex = 0;

    const caseIndexEl = document.getElementById("riso-case-index");
    const prevBtn = document.getElementById("riso-prev-btn");
    const nextBtn = document.getElementById("riso-next-btn");
    const insertFocusedBtn = document.getElementById("riso-insert-focused-btn");
    const ledEl = document.getElementById("riso-led");
    const stateEl = document.getElementById("riso-slot-state");
    const audioBtn = document.getElementById("riso-audio-btn");
    const insertedEl = document.getElementById("riso-inserted-cart");
    const insertedThumbEl = document.getElementById("riso-inserted-thumb");
    const insertedCodeEl = document.getElementById("riso-inserted-code");
    const insertedTitleEl = document.getElementById("riso-inserted-title");
    const ejectBtn = document.getElementById("riso-eject-btn");
    const randomBtn = document.getElementById("riso-random-btn");
    const crtScreen = document.getElementById("riso-crt-screen");
    const crtIdle = document.getElementById("riso-crt-idle");
    const crtReading = document.getElementById("riso-crt-reading");
    const crtReadName = document.getElementById("riso-crt-read-name");
    const crtLoaded = document.getElementById("riso-crt-loaded");
    const crtPwr = document.getElementById("riso-crt-pwr");
    const crtHost = document.getElementById("riso-crt-host");
    const crtBadge = document.getElementById("riso-crt-badge");
    const crtCover = document.getElementById("riso-crt-cover");
    const crtTitle = document.getElementById("riso-crt-title");
    const crtEn = document.getElementById("riso-crt-en");
    const crtSlogan = document.getElementById("riso-crt-slogan");
    const crtStack = document.getElementById("riso-crt-stack");
    const launchBtn = document.getElementById("riso-launch-btn");
    const labBadge = document.getElementById("riso-lab-badge");

    function getActiveCart() {
      return carts.find((c) => c.id === insertedCartId) || null;
    }

    function syncAudioBtn() {
      if (!audioBtn) return;
      const active = getActiveCart();
      if (risoBgmMuted) {
        audioBtn.textContent = "♪ 静音";
        audioBtn.dataset.mode = "off";
      } else if (active) {
        audioBtn.textContent = active.bgm ? "♪ 8-BIT" : "≈ 调频杂音";
        audioBtn.dataset.mode = active.bgm ? "8bit" : "tape";
      } else {
        audioBtn.textContent = "♪ 待机";
        audioBtn.dataset.mode = "ready";
      }
      audioBtn.setAttribute("aria-pressed", !risoBgmMuted ? "true" : "false");
    }

    function syncCaseUI(scrollIntoView = false) {
      const pad = (n) => String(n).padStart(2, "0");
      if (caseIndexEl) caseIndexEl.textContent = `${pad(focusedCartIndex + 1)} / ${pad(carts.length)}`;
      const focusedCart = carts[focusedCartIndex];
      if (insertFocusedBtn && focusedCart) {
        const isAlreadyLoaded = focusedCart.id === insertedCartId;
        insertFocusedBtn.textContent = isAlreadyLoaded
          ? `⏏ 退回「${focusedCart.name}」`
          : `⬇ 插入「${focusedCart.name}」`;
      }
      rackEl.querySelectorAll(".riso-slot-cell").forEach((cell, idx) => {
        const isFocused = idx === focusedCartIndex;
        const isLoaded = cell.dataset.cartId === insertedCartId;
        cell.classList.toggle("is-focused", isFocused);
        cell.classList.toggle("is-slot-empty", isLoaded);
        const btn = cell.querySelector(".riso-cart");
        if (btn) {
          btn.classList.toggle("is-loaded", isLoaded);
          btn.setAttribute("aria-pressed", isLoaded ? "true" : "false");
        }
        if (isFocused && scrollIntoView) {
          cell.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest", inline: "center" });
        }
      });
    }

    function focusCart(index, { playTick = true, scroll = true } = {}) {
      focusedCartIndex = ((index % carts.length) + carts.length) % carts.length;
      if (playTick) playCartSound("tick");
      syncCaseUI(scroll);
    }

    function showCrtIdle() {
      if (ledEl) ledEl.classList.remove("is-on");
      if (crtPwr) crtPwr.classList.remove("is-on");
      if (crtIdle) crtIdle.hidden = false;
      if (crtReading) crtReading.hidden = true;
      if (crtLoaded) crtLoaded.hidden = true;
      if (launchBtn) launchBtn.hidden = true;
      if (labBadge) labBadge.hidden = true;
    }

    function showCrtReading(cart) {
      if (ledEl) ledEl.classList.add("is-on");
      if (crtPwr) crtPwr.classList.add("is-on");
      if (crtIdle) crtIdle.hidden = true;
      if (crtLoaded) crtLoaded.hidden = true;
      if (crtReading) {
        crtReading.hidden = false;
        const bar = crtReading.querySelector(".riso-read-bar span");
        if (bar) {
          bar.style.animation = "none";
          void bar.offsetWidth;
          bar.style.animation = "";
        }
      }
      if (crtReadName) {
        crtReadName.textContent = cart.bgm
          ? `正在读取《${cart.name}》封绘与专属 8-bit 音轨…`
          : `正在扫描神秘卡带《${cart.name}》频段信号…`;
      }
    }

    function applyCrtLoaded(activeCart, triggerBoot) {
      if (ledEl) ledEl.classList.add("is-on");
      if (crtPwr) crtPwr.classList.add("is-on");
      if (stateEl) stateEl.textContent = `LOADED · ${activeCart.code}`;
      if (ejectBtn) ejectBtn.disabled = false;
      if (crtIdle) crtIdle.hidden = true;
      if (crtReading) crtReading.hidden = true;
      if (crtLoaded) crtLoaded.hidden = false;
      if (crtHost) crtHost.textContent = activeCart.host;
      if (crtBadge) crtBadge.textContent = activeCart.badge;
      if (crtCover) {
        crtCover.src = activeCart.cover;
        crtCover.alt = `${activeCart.name} 复古卡带封面`;
      }
      if (crtTitle) crtTitle.textContent = activeCart.name;
      if (crtEn) crtEn.textContent = activeCart.enName;
      if (crtSlogan) crtSlogan.textContent = activeCart.slogan;
      if (crtStack) {
        crtStack.innerHTML = "";
        activeCart.stack.forEach((s) => {
          const sp = document.createElement("span");
          sp.textContent = s;
          crtStack.append(sp);
        });
      }
      if (triggerBoot && crtScreen) {
        crtScreen.classList.remove("is-booting");
        void crtScreen.offsetWidth;
        crtScreen.classList.add("is-booting");
      }
      if (activeCart.url) {
        if (launchBtn) {
          launchBtn.hidden = false;
          launchBtn.href = activeCart.url;
        }
        if (labBadge) labBadge.hidden = true;
      } else {
        if (launchBtn) launchBtn.hidden = true;
        if (labBadge) labBadge.hidden = false;
      }
      syncAudioBtn();
    }

    function scrollConsoleIntoViewOnMobile() {
      if (window.innerWidth > 960) return;
      const crtEl = document.querySelector(".riso-crt-shell") || document.getElementById("riso-console");
      if (crtEl) {
        const rect = crtEl.getBoundingClientRect();
        if (rect.top < 64 || rect.bottom > window.innerHeight) {
          crtEl.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
        }
      }
    }

    function runInsertSequence(targetCart) {
      const targetIdx = carts.findIndex((c) => c.id === targetCart.id);
      if (targetIdx >= 0) {
        focusedCartIndex = targetIdx;
        syncCaseUI(true);
      }
      scrollConsoleIntoViewOnMobile();

      // Stage: DRAWING from storage box
      const cell = rackEl.querySelector(`.riso-slot-cell[data-cart-id="${targetCart.id}"]`);
      if (cell) cell.classList.add("is-drawing");
      if (stateEl) stateEl.textContent = `DRAWING · 取出 ${targetCart.name}…`;
      if (ejectBtn) ejectBtn.disabled = true;

      scheduleSwap(() => {
        if (cell) cell.classList.remove("is-drawing");
        insertedCartId = targetCart.id;
        syncCaseUI(false);

        // Stage: INSERTING into reader deck
        slotEl.classList.add("is-loaded");
        if (insertedEl) {
          insertedEl.hidden = false;
          insertedEl.dataset.tone = targetCart.tone;
          insertedEl.classList.remove("is-ejecting", "is-inserting");
          void insertedEl.offsetWidth;
          insertedEl.classList.add("is-inserting");
        }
        if (insertedThumbEl) {
          insertedThumbEl.src = targetCart.cover;
          insertedThumbEl.alt = targetCart.name;
        }
        if (insertedCodeEl) insertedCodeEl.textContent = targetCart.code;
        if (insertedTitleEl) insertedTitleEl.textContent = targetCart.name;
        if (stateEl) stateEl.textContent = "INSERTING · 缓缓插卡中…";
        playCartSound("insert");

        // Stage: READING on CRT
        scheduleSwap(() => {
          if (insertedCartId !== targetCart.id) return;
          if (stateEl) stateEl.textContent = "READING · 正在读盘…";
          showCrtReading(targetCart);

          // Stage: LOADED + Chime + Per-Cartridge BGM / Mystery Static
          scheduleSwap(() => {
            if (insertedCartId !== targetCart.id) return;
            playCartSound("chime");
            applyCrtLoaded(targetCart, true);
            playCartBgm(targetCart);
          }, 240);
        }, 420);
      }, 120);
    }

    function selectOrSwapCart(id) {
      const target = carts.find((c) => c.id === id);
      if (!target) return;
      risoUserEjected = false;
      if (insertedCartId === id) {
        ejectCart();
        return;
      }

      clearSwapTimers();
      rackEl.querySelectorAll(".riso-slot-cell.is-drawing").forEach((el) => el.classList.remove("is-drawing"));

      if (insertedCartId) {
        // Stage 1: EJECTING old cart -> immediately cut old BGM!
        stopAllRisoAudio(true);
        playCartSound("eject");
        showCrtIdle();
        if (stateEl) stateEl.textContent = "EJECTING · 旧卡退回归位…";
        if (ejectBtn) ejectBtn.disabled = true;
        if (insertedEl && !insertedEl.hidden) {
          insertedEl.classList.remove("is-inserting", "is-ejecting");
          void insertedEl.offsetWidth;
          insertedEl.classList.add("is-ejecting");
        }
        scheduleSwap(() => {
          slotEl.classList.remove("is-loaded");
          if (insertedEl) {
            insertedEl.hidden = true;
            insertedEl.classList.remove("is-ejecting");
          }
          insertedCartId = null;
          syncCaseUI(false);
          syncAudioBtn();
          runInsertSequence(target);
        }, 260);
      } else {
        runInsertSequence(target);
      }
    }

    function ejectCart() {
      if (!insertedCartId) return;
      risoUserEjected = true;
      clearSwapTimers();
      stopAllRisoAudio(true);
      playCartSound("eject");
      showCrtIdle();
      if (stateEl) stateEl.textContent = "EJECTING · 退卡归位中…";
      if (ejectBtn) ejectBtn.disabled = true;
      if (insertedEl && !insertedEl.hidden) {
        insertedEl.classList.remove("is-inserting", "is-ejecting");
        void insertedEl.offsetWidth;
        insertedEl.classList.add("is-ejecting");
      }
      scheduleSwap(() => {
        slotEl.classList.remove("is-loaded");
        if (insertedEl) {
          insertedEl.hidden = true;
          insertedEl.classList.remove("is-ejecting");
        }
        insertedCartId = null;
        if (stateEl) stateEl.textContent = "STANDBY · 等待插卡";
        syncCaseUI(false);
        syncAudioBtn();
      }, 240);
    }

    if (audioBtn) {
      syncAudioBtn();
      audioBtn.onclick = () => {
        risoBgmMuted = !risoBgmMuted;
        try {
          localStorage.setItem(BGM_MUTE_KEY, risoBgmMuted ? "1" : "0");
        } catch (e) {}
        if (risoBgmMuted) {
          stopAllRisoAudio(false);
        } else {
          const active = getActiveCart();
          if (active) playCartBgm(active);
        }
        syncAudioBtn();
      };
    }

    rackEl.innerHTML = "";
    carts.forEach((cart, idx) => {
      const cell = document.createElement("div");
      cell.className = "riso-slot-cell";
      cell.dataset.cartId = cart.id;
      cell.setAttribute("role", "listitem");

      const recess = document.createElement("button");
      recess.type = "button";
      recess.className = "riso-case-recess";
      recess.innerHTML = `
        <span class="riso-recess-code">${cart.code}</span>
        <span class="riso-recess-state">已插入主机</span>
        <span class="riso-recess-hint">点击退回卡盒</span>
      `;
      recess.addEventListener("click", () => {
        if (insertedCartId === cart.id) ejectCart();
      });

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "riso-cart";
      btn.dataset.cartId = cart.id;
      btn.dataset.tone = cart.tone;
      btn.draggable = true;
      btn.innerHTML = `
        <span class="riso-cart-top" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="riso-cart-art">
          <img src="${cart.cover}" alt="${cart.name}" width="240" height="180" loading="lazy">
          <span class="riso-cart-pill">${cart.url ? "LIVE" : "?"}</span>
        </span>
        <span class="riso-cart-body">
          <span class="riso-cart-code">${cart.code}</span>
          <span class="riso-cart-foot">
            <strong class="riso-cart-name">${cart.name}</strong>
            ${cart.url ? `<a class="riso-cart-fast" href="${cart.url}" title="跳过读盘直接打开 ${cart.name}">直达 ↗</a>` : ""}
          </span>
        </span>
      `;
      const fastLink = btn.querySelector(".riso-cart-fast");
      if (fastLink) {
        fastLink.addEventListener("click", (e) => e.stopPropagation());
      }
      btn.addEventListener("click", () => {
        focusedCartIndex = idx;
        selectOrSwapCart(cart.id);
      });
      if (cart.url) {
        btn.addEventListener("dblclick", (e) => {
          e.preventDefault();
          window.location.href = cart.url;
        });
      }
      btn.addEventListener("dragstart", (e) => {
        e.dataTransfer?.setData("text/plain", cart.id);
        btn.classList.add("is-dragging");
      });
      btn.addEventListener("dragend", () => btn.classList.remove("is-dragging"));

      cell.append(recess, btn);
      rackEl.append(cell);
    });

    if (prevBtn) prevBtn.onclick = () => focusCart(focusedCartIndex - 1);
    if (nextBtn) nextBtn.onclick = () => focusCart(focusedCartIndex + 1);
    if (insertFocusedBtn) {
      insertFocusedBtn.onclick = () => {
        const target = carts[focusedCartIndex];
        if (target) selectOrSwapCart(target.id);
      };
    }

    if (risoKeyHandler) window.removeEventListener("keydown", risoKeyHandler);
    risoKeyHandler = (e) => {
      if (activeEditionId !== "cassette-riso") return;
      if (e.target && e.target.closest("input, textarea, [contenteditable='true']")) return;
      if (cmdBackdrop?.classList.contains("open") || promptsBackdrop?.classList.contains("open") || idBackdrop?.classList.contains("open")) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        focusCart(focusedCartIndex - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        focusCart(focusedCartIndex + 1);
      } else if (e.key === "Enter" && !e.target.closest("a, button")) {
        const target = carts[focusedCartIndex];
        if (target) {
          e.preventDefault();
          selectOrSwapCart(target.id);
        }
      }
    };
    window.addEventListener("keydown", risoKeyHandler);

    if (!slotEl.dataset.bound) {
      slotEl.dataset.bound = "1";
      slotEl.addEventListener("dragover", (e) => {
        e.preventDefault();
        slotEl.classList.add("is-dragover");
      });
      slotEl.addEventListener("dragleave", () => slotEl.classList.remove("is-dragover"));
      slotEl.addEventListener("drop", (e) => {
        e.preventDefault();
        slotEl.classList.remove("is-dragover");
        const id = e.dataTransfer?.getData("text/plain");
        if (id) selectOrSwapCart(id);
      });
    }

    if (ejectBtn) ejectBtn.onclick = ejectCart;
    if (randomBtn) {
      randomBtn.onclick = () => {
        const pool = carts.filter((c) => c.id !== insertedCartId);
        const pick = pool[Math.floor(Math.random() * pool.length)] || carts[0];
        if (pick) selectOrSwapCart(pick.id);
      };
    }

    // Restore initial visual state (silently pre-load first live cartridge on first visit so CRT is never blank)
    let existing = getActiveCart();
    if (!existing && !risoUserEjected) {
      const firstLive = carts.find((c) => Boolean(c.url)) || carts[0];
      if (firstLive) {
        insertedCartId = firstLive.id;
        existing = firstLive;
      }
    }
    if (existing) {
      slotEl.classList.add("is-loaded");
      if (insertedEl) {
        insertedEl.hidden = false;
        insertedEl.dataset.tone = existing.tone;
      }
      if (insertedThumbEl) {
        insertedThumbEl.src = existing.cover;
        insertedThumbEl.alt = existing.name;
      }
      if (insertedCodeEl) insertedCodeEl.textContent = existing.code;
      if (insertedTitleEl) insertedTitleEl.textContent = existing.name;
      applyCrtLoaded(existing, false);
    } else {
      slotEl.classList.remove("is-loaded");
      if (insertedEl) insertedEl.hidden = true;
      if (stateEl) stateEl.textContent = "STANDBY · 等待插卡";
      if (ejectBtn) ejectBtn.disabled = true;
      showCrtIdle();
    }
    syncCaseUI(false);
    syncAudioBtn();
  }

  /* Subtle Single-Stroke Scroll Drift & Parallax (no rubbery rebound, prefers-reduced-motion aware) */
  if (!reducedMotion) {
    let artPlates = [];
    let spotPlates = [];
    refreshMotionPlates = () => {
      artPlates = Array.from(document.querySelectorAll(".hero-art, .bay-art, .pine-art, .twilight-art, .headland-art"))
        .map((el) => ({ el, currentY: 0 }));
      spotPlates = Array.from(document.querySelectorAll(".spot-vignette"));
      if (motionRaf === null) motionRaf = requestAnimationFrame(stepArtMotion);
    };
    artPlates = Array.from(document.querySelectorAll(".hero-art, .bay-art, .pine-art, .twilight-art, .headland-art"))
      .map((el) => ({ el, currentY: 0 }));
    spotPlates = Array.from(document.querySelectorAll(".spot-vignette"));

    let lastScrollY = window.scrollY;
    let targetNudge = 0;
    let currentNudge = 0;
    let motionRaf = null;

    function stepArtMotion() {
      const vh = window.innerHeight || 900;
      // Critically damped single-stroke decay: drifts once and settles smoothly to 0 with zero oscillation
      targetNudge *= 0.82;
      currentNudge += (targetNudge - currentNudge) * 0.22;
      if (Math.abs(targetNudge) < 0.03) targetNudge = 0;
      if (Math.abs(currentNudge) < 0.03 && targetNudge === 0) currentNudge = 0;

      let needsMore = currentNudge !== 0 || targetNudge !== 0;

      artPlates.forEach((item) => {
        const parent = item.el.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        if (rect.bottom < -160 || rect.top > vh + 160) return;
        const progress = (rect.top + rect.height / 2 - vh / 2) / vh;
        const targetY = Math.max(-22, Math.min(22, progress * -30));
        item.currentY += (targetY - item.currentY) * 0.11;
        if (Math.abs(targetY - item.currentY) > 0.06) needsMore = true;
        item.el.style.setProperty("--parallax-y", `${item.currentY.toFixed(2)}px`);
        item.el.style.setProperty("--scroll-bob", `${currentNudge.toFixed(2)}px`);
      });

      const spotNudge = currentNudge * 0.35;
      spotPlates.forEach((el) => {
        el.style.setProperty("--spot-bob", `${spotNudge.toFixed(2)}px`);
      });

      if (needsMore) {
        motionRaf = requestAnimationFrame(stepArtMotion);
      } else {
        motionRaf = null;
      }
    }

    function nudgeMotion(delta) {
      // Single restrained directional shift (max ±7px), zero bounce back
      const step = Math.max(-4.5, Math.min(4.5, -delta * 0.045));
      targetNudge = Math.max(-7, Math.min(7, targetNudge + step));
      if (motionRaf === null) {
        motionRaf = requestAnimationFrame(stepArtMotion);
      }
    }

    window.addEventListener("scroll", () => {
      const nowY = window.scrollY;
      const delta = nowY - lastScrollY;
      lastScrollY = nowY;
      nudgeMotion(delta);
    }, { passive: true });

    window.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) > 0) {
        nudgeMotion(e.deltaY * 0.25);
      }
    }, { passive: true });

    window.addEventListener("resize", () => {
      if (motionRaf === null) motionRaf = requestAnimationFrame(stepArtMotion);
    }, { passive: true });

    motionRaf = requestAnimationFrame(stepArtMotion);
  }

  /* Subtle Theme-Aware Cursor Halo (desktop fine pointer only, preserves native cursor) */
  const cursorRing = document.getElementById("cursor-ring");
  if (cursorRing && finePointer && !reducedMotion) {
    let cx = -100;
    let cy = -100;
    let tx = -100;
    let ty = -100;
    let visible = false;
    let ringRaf = null;
    const INTERACTIVE_SEL = "a, button, [role='button'], [role='tab'], label, .desk-row, .edition-option";

    function stepRing() {
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      const w = cursorRing.offsetWidth || 24;
      const h = cursorRing.offsetHeight || 24;
      cursorRing.style.transform = `translate3d(${(cx - w / 2).toFixed(2)}px, ${(cy - h / 2).toFixed(2)}px, 0)`;
      if (Math.abs(tx - cx) > 0.15 || Math.abs(ty - cy) > 0.15) {
        ringRaf = requestAnimationFrame(stepRing);
      } else {
        ringRaf = null;
      }
    }

    window.addEventListener("pointermove", (e) => {
      tx = e.clientX;
      ty = e.clientY;
      if (!visible) {
        cx = tx;
        cy = ty;
        visible = true;
      }
      const inInput = Boolean(e.target.closest("input, textarea, [contenteditable='true']"));
      cursorRing.classList.toggle("is-visible", !inInput);
      cursorRing.classList.toggle("is-hover", !inInput && Boolean(e.target.closest(INTERACTIVE_SEL)));
      if (ringRaf === null) ringRaf = requestAnimationFrame(stepRing);
    }, { passive: true });

    window.addEventListener("pointerdown", () => {
      cursorRing.classList.add("is-down");
    }, { passive: true });

    window.addEventListener("pointerup", () => {
      cursorRing.classList.remove("is-down");
    }, { passive: true });

    document.addEventListener("mouseleave", () => {
      visible = false;
      cursorRing.classList.remove("is-visible", "is-hover", "is-down");
    });
  }

  loadPromptManifest();
  loadTools();
})();
