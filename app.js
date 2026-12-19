/* WayneApps Portal · Interactive Kinetic Field, Tools Loader & Instant ⌘K Launcher */

(() => {
  const REPO_URL = "https://github.com/gold-fire-earth/WayneApps-Portal";
  const ID_URL = "https://id.wayne-apps.online";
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
   * 2. Spring-Physics Kinetic Dot Field (supports cursor glide & drag ripples)
   * ------------------------------------------------------------------------- */
  const canvas = document.getElementById("kinetic-field");
  const coordEl = document.getElementById("coord-readout");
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
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderFrame(true);
    }

    function pushRipple(x, y, strength = 1) {
      if (reducedMotion) return;
      ripples.push({ x, y, r: 6, maxR: 220 * strength, alpha: 0.42 * strength });
      if (ripples.length > 8) ripples.shift();
      ensureLoop();
    }

    function renderFrame(staticOnly = false) {
      ctx.clearRect(0, 0, width, height);

      // Spring interpolation toward target pointer (feels weighted, not mechanical)
      if (!staticOnly && pointer.active) {
        const stiffness = pointer.dragging ? 0.22 : 0.14;
        const damping = 0.76;
        pointer.vx = (pointer.vx + (pointer.tx - pointer.x) * stiffness) * damping;
        pointer.vy = (pointer.vy + (pointer.ty - pointer.y) * stiffness) * damping;
        pointer.x += pointer.vx;
        pointer.y += pointer.vy;
      }

      const speed = Math.hypot(pointer.vx, pointer.vy);
      const radius = pointer.dragging ? 230 : 185;
      const gap = width < 640 ? 34 : 30;
      const offsetX = (width % gap) / 2;
      const offsetY = (height % gap) / 2;

      // Update ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 4.6;
        rp.alpha *= 0.94;
        if (rp.alpha < 0.015 || rp.r > rp.maxR) {
          ripples.splice(i, 1);
        }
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
              const pull = falloff * falloff * (pointer.dragging ? 12 : 6.5);
              // Subtle drag shear along pointer velocity
              dx += (rx / dist) * -pull + pointer.vx * falloff * 0.22;
              dy += (ry / dist) * -pull + pointer.vy * falloff * 0.22;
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
                dx += ((gx - rp.x) / dist) * wave * 12;
                dy += ((gy - rp.y) / dist) * wave * 12;
              }
              energy = Math.max(energy, wave * 1.4);
            }
          }

          const alpha = Math.min(0.75, 0.11 + energy * 0.48 + (speed > 2 ? energy * 0.12 : 0));
          const size = 1 + energy * 1.35;
          ctx.fillStyle = energy > 0.15
            ? `rgba(196, 214, 245, ${alpha.toFixed(3)})`
            : `rgba(154, 162, 177, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(gx + dx, gy + dy, size, 0, Math.PI * 2);
          ctx.fill();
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

        if (coordEl) {
          coordEl.textContent = `${String(Math.round(e.clientX)).padStart(4, "0")} · ${String(Math.round(e.clientY)).padStart(4, "0")}`;
        }

        if (pointer.dragging && performance.now() - lastRippleTime > 110) {
          lastRippleTime = performance.now();
          pushRipple(e.clientX, e.clientY, 0.72);
        }

        // Update pointer-tracked spotlight on cards
        document.querySelectorAll(".surface-card").forEach((card) => {
          const rect = card.getBoundingClientRect();
          card.style.setProperty("--mx", `${e.clientX - rect.left}px`);
          card.style.setProperty("--my", `${e.clientY - rect.top}px`);
        });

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

      window.addEventListener("pointerup", () => {
        pointer.dragging = false;
      }, { passive: true });

      window.addEventListener("pointerleave", () => {
        pointer.dragging = false;
        pointer.active = false;
        ensureLoop();
      });
    }
  }

  /* -------------------------------------------------------------------------
   * 3. Render Tools from tools.json (cache: "no-store")
   * ------------------------------------------------------------------------- */
  let loadedTools = [];
  const appsGrid = document.getElementById("apps-grid");
  const appsCountEl = document.getElementById("apps-count");
  const statusBanner = document.getElementById("status-banner");

  function cleanHost(url) {
    if (!url) return "未分配域名";
    return url.replace(/^https?:\/\//, "").replace(/^\/\//, "");
  }

  function createArrowIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", "15");
    svg.setAttribute("height", "15");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.75");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const p1 = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p1.setAttribute("d", "M7 17L17 7");
    const p2 = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p2.setAttribute("d", "M8 7h9v9");
    svg.append(p1, p2);
    return svg;
  }

  function renderAppCard(tool) {
    const isLive = tool.status === "live" && Boolean(tool.url);
    const card = document.createElement(isLive ? "a" : "article");
    card.className = `surface-card app-card ${isLive ? "is-live" : "is-soon"}`;
    if (tool.accent) card.dataset.accent = tool.accent;
    if (isLive) {
      card.href = tool.url;
    } else {
      card.setAttribute("aria-disabled", "true");
    }

    const topGroup = document.createElement("div");

    const head = document.createElement("div");
    head.className = "app-head";

    const mark = document.createElement("div");
    mark.className = "app-mark";
    const glyph = document.createElement("span");
    glyph.className = "app-glyph";
    glyph.textContent = tool.glyph || (tool.name ? tool.name.slice(0, 1) : "•");
    const domain = document.createElement("span");
    domain.className = "app-domain";
    domain.textContent = cleanHost(tool.url);
    mark.append(glyph, domain);

    const badge = document.createElement("span");
    badge.className = `status-pill ${isLive ? "live" : "soon"}`;
    badge.textContent = isLive ? "Live" : "Soon";

    head.append(mark, badge);
    topGroup.append(head);

    const titleRow = document.createElement("div");
    titleRow.className = "app-title-row";
    titleRow.style.marginTop = "20px";

    const h3 = document.createElement("h3");
    h3.className = "app-name";
    h3.textContent = tool.name || "未命名应用";
    titleRow.append(h3);

    if (tool.enName) {
      const en = document.createElement("span");
      en.className = "app-en";
      en.textContent = tool.enName;
      titleRow.append(en);
    }
    topGroup.append(titleRow);

    if (tool.desc) {
      const p = document.createElement("p");
      p.className = "app-desc";
      p.textContent = tool.desc;
      topGroup.append(p);
    }

    if (tool.highlights) {
      const hi = document.createElement("p");
      hi.className = "app-highlights";
      hi.textContent = tool.highlights;
      topGroup.append(hi);
    }

    const foot = document.createElement("div");
    foot.className = "app-foot";

    const tags = document.createElement("div");
    tags.className = "stack-tags";
    const stackList = Array.isArray(tool.stack) && tool.stack.length
      ? tool.stack
      : (tool.tag ? [tool.tag] : []);
    stackList.forEach((item) => {
      const tag = document.createElement("span");
      tag.className = "stack-tag";
      tag.textContent = item;
      tags.append(tag);
    });

    const action = document.createElement("span");
    action.className = "app-action";
    if (isLive) {
      action.textContent = "进入应用";
      action.append(createArrowIcon());
    } else {
      action.textContent = tool.sso || "筹备上线";
    }

    foot.append(tags, action);
    card.append(topGroup, foot);
    return card;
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
      const soonCount = loadedTools.length - liveCount;
      if (appsCountEl) {
        appsCountEl.textContent = `${liveCount} Live · ${soonCount} Soon`;
      }

      if (appsGrid) {
        appsGrid.innerHTML = "";
        loadedTools.forEach((tool) => appsGrid.append(renderAppCard(tool)));
      }
      buildCommandItems();
    } catch (err) {
      if (statusBanner) {
        statusBanner.hidden = false;
        statusBanner.textContent = `工具清单加载失败（${err.message}）。你仍可直接访问 fapiaohe.wayne-apps.online。`;
      }
    }
  }

  /* -------------------------------------------------------------------------
   * 4. Instant ⌘K Command Palette (0ms animation, full keyboard navigation)
   * ------------------------------------------------------------------------- */
  const cmdBackdrop = document.getElementById("cmd-backdrop");
  const cmdInput = document.getElementById("cmd-input");
  const cmdList = document.getElementById("cmd-list");
  const openCmdBtn = document.getElementById("open-cmd");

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
            showToast(`${tool.name} 正在筹备上线，敬请留意`);
          }
        }
      };
    });

    allCommands = [
      ...toolCmds,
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
        label: "复制门户网址",
        keywords: "copy url link 复制 链接",
        meta: "www.wayne-apps.online",
        run: () => {
          navigator.clipboard?.writeText("https://www.wayne-apps.online")
            .then(() => showToast("已复制 https://www.wayne-apps.online"))
            .catch(() => showToast("请手动复制浏览器地址栏"));
        }
      }
    ];
    renderCommands("");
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
      li.textContent = "没有匹配的命令或应用";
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
    const items = cmdList.querySelectorAll(".cmd-item");
    items.forEach((item, i) => {
      item.setAttribute("aria-selected", i === selectedIndex ? "true" : "false");
    });
  }

  function openCmd() {
    if (!cmdBackdrop) return;
    closeIdSheet();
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
   * 5. Wayne ID Unified Identity Sheet (Pre-wired slot for future cloud Agent)
   * ------------------------------------------------------------------------- */
  const idBackdrop = document.getElementById("id-backdrop");
  const closeIdBtn = document.getElementById("close-id");
  const goIdLink = document.getElementById("go-id-link");
  const accountLink = document.getElementById("account-link");
  const accountLabel = document.getElementById("account-link-label");
  const accountDot = document.getElementById("account-dot");
  const accountLock = document.getElementById("account-lock");
  const LOGIN_HREF = `${ID_URL}/login?next=${encodeURIComponent(location.origin + "/")}`;
  const LOGOUT_HREF = `${ID_URL}/logout?post_logout_redirect_uri=${encodeURIComponent(location.origin + "/")}`;
  let currentUser = null;

  function openIdSheet() {
    if (!idBackdrop) return;
    closeCmd();
    idBackdrop.classList.add("open");
    closeIdBtn?.focus();
  }

  function closeIdSheet() {
    if (!idBackdrop) return;
    idBackdrop.classList.remove("open");
  }

  if (closeIdBtn) closeIdBtn.addEventListener("click", closeIdSheet);

  function applyAccount(me) {
    currentUser = me && me.preferred_username ? me : null;
    if (currentUser) {
      if (accountLabel) accountLabel.textContent = currentUser.preferred_username;
      if (accountDot) accountDot.hidden = false;
      if (accountLock) accountLock.hidden = true;
      if (accountLink) {
        accountLink.classList.remove("primary");
        accountLink.classList.add("is-signed-in");
        accountLink.href = ID_URL;
        accountLink.title = `Wayne ID · ${currentUser.preferred_username}`;
      }
      if (goIdLink) {
        goIdLink.href = ID_URL;
        goIdLink.textContent = "进入账号中心";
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
      if (accountLabel) accountLabel.textContent = "登录";
      if (accountDot) accountDot.hidden = true;
      if (accountLock) accountLock.hidden = false;
      if (accountLink) {
        accountLink.classList.add("primary");
        accountLink.classList.remove("is-signed-in");
        accountLink.href = LOGIN_HREF;
        accountLink.title = "登录 Wayne ID";
      }
      if (goIdLink) {
        goIdLink.href = LOGIN_HREF;
        goIdLink.textContent = "登录 Wayne ID";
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

  if (goIdLink) goIdLink.href = LOGIN_HREF;
  fetch(`${ID_URL}/api/session`, { credentials: "include", cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((me) => applyAccount(me && me.authenticated ? me : null))
    .catch(() => applyAccount(null));
  if (idBackdrop) {
    idBackdrop.addEventListener("click", (e) => {
      if (e.target === idBackdrop) closeIdSheet();
    });
  }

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
    }
  });

  buildCommandItems();
  loadTools();
})();
