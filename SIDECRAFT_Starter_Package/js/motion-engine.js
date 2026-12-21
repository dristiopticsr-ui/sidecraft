/* SIDECRAFT global motion engine — dependency-free progressive enhancement */
(() => {
  "use strict";
  if (window.__SIDECRAFT_MOTION_ENGINE__) return;
  window.__SIDECRAFT_MOTION_ENGINE__ = true;

  const reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  document.documentElement.dataset.scMotion = reduced ? "reduced" : "ready";
  const revealSelector = "[data-sc-reveal],.tool-card,.project-card,.sc-launch-card,.service-list article,.panel,.card,.workspace-card,.creator-card,.useful-link-card,.image-panel,.account-card,.auth-card,.blox-card,.game-card,.flow-card,.workspace-panel,.workspace-badgegroup,.workspace-reply,.workspace-taskgroup,.flow-step,.filex-memory-panel,.filex-sidebar-note,.filex-image-link,.filex-depth-option,.filex-secondary,.filex-mode-switch button,.workspace-chip,.workspace-pill,.workspace-tab,.creator-tab,.creator-quick-links a";
  let revealObserver = null;
  if (!reduced && "IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("sc-visible");
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -3% 0px" });
  }

  function reveal(element, order) {
    if (!(element instanceof Element) || element.dataset.scRevealBound === "true") return;
    element.dataset.scRevealBound = "true";
    element.classList.add("sc-reveal", "sc-card-motion");
    if (order > 0) element.style.setProperty("--sc-reveal-delay", Math.min(order, 7) * 35 + "ms");
    if (reduced || !revealObserver) element.classList.add("sc-visible");
    else revealObserver.observe(element);
  }

  function magnetic(element) {
    if (!(element instanceof HTMLElement) || element.dataset.scMagneticBound === "true") return;
    if (!element.matches("[data-magnetic],.btn.dark,.hero .btn,.sc-search-trigger,.autopilot-fab,.floating-autopilot")) return;
    element.dataset.scMagneticBound = "true";
    element.classList.add("sc-magnetic");
    if (reduced || !window.matchMedia("(hover:hover) and (pointer:fine)").matches) return;
    let frame = 0;
    element.addEventListener("pointermove", (event) => {
      if (event.pointerType === "touch") return;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = element.getBoundingClientRect();
        const dx = (event.clientX - rect.left - rect.width / 2) / Math.max(rect.width, 1);
        const dy = (event.clientY - rect.top - rect.height / 2) / Math.max(rect.height, 1);
        element.style.translate = Math.max(-5, Math.min(5, dx * 5)).toFixed(1) + "px " + Math.max(-4, Math.min(4, dy * 4)).toFixed(1) + "px";
      });
    }, { passive: true });
    element.addEventListener("pointerleave", () => {
      if (frame) cancelAnimationFrame(frame);
      element.style.translate = "0 0";
    }, { passive: true });
  }

  function updateGlider(container) {
    const items = Array.from(container.querySelectorAll(":scope > button,:scope > a,:scope > [role='tab']"))
      .filter((item) => item.offsetParent !== null);
    if (!items.length) return;
    const active = items.find((item) => item.getAttribute("aria-selected") === "true" ||
      item.getAttribute("aria-pressed") === "true" || item.classList.contains("active") ||
      item.classList.contains("selected")) || items[0];
    const outer = container.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    const glider = container.querySelector(":scope > .sc-tab-glider");
    if (!glider) return;
    glider.style.width = rect.width + "px";
    glider.style.height = rect.height + "px";
    glider.style.transform = "translate3d(" + (rect.left - outer.left + container.scrollLeft) + "px,0,0)";
    glider.style.top = (rect.top - outer.top + container.scrollTop) + "px";
  }

  function segmented(container) {
    if (!(container instanceof HTMLElement) || container.dataset.scSegmentedBound === "true") return;
    const tabs = container.querySelectorAll(":scope > button,:scope > a,:scope > [role='tab']");
    if (tabs.length < 2) return;
    container.dataset.scSegmentedBound = "true";
    container.classList.add("sc-segmented");
    const glider = document.createElement("span");
    glider.className = "sc-tab-glider";
    glider.setAttribute("aria-hidden", "true");
    container.prepend(glider);
    container.addEventListener("click", (event) => {
      if (event.target.closest("button,a,[role='tab']")) requestAnimationFrame(() => updateGlider(container));
    });
    updateGlider(container);
    if ("ResizeObserver" in window) new ResizeObserver(() => updateGlider(container)).observe(container);
  }

  function rangePill(input) {
    if (!(input instanceof HTMLInputElement) || input.type !== "range" || input.dataset.scRangeBound === "true") return;
    input.dataset.scRangeBound = "true";
    if (reduced || !input.parentElement) return;
    const host = input.parentElement;
    host.classList.add("sc-range-wrap");
    let pill = host.querySelector(":scope > .sc-range-value");
    if (!pill) {
      pill = document.createElement("span");
      pill.className = "sc-range-value";
      pill.setAttribute("aria-hidden", "true");
      host.append(pill);
    }
    let lastX = 0, lastAt = 0;
    const paint = (tilt) => {
      const min = Number(input.min || 0), max = Number(input.max || 100), value = Number(input.value || min);
      const ratio = max > min ? (value - min) / (max - min) : 0;
      pill.textContent = input.value;
      pill.style.left = (ratio * 100) + "%";
      pill.style.transform = "translateX(-50%) rotate(" + tilt.toFixed(1) + "deg)";
    };
    input.addEventListener("input", (event) => {
      const now = performance.now(), x = event.clientX || lastX, dt = Math.max(1, now - lastAt);
      paint(Math.max(-10, Math.min(10, (x - lastX) / dt * 2.6)));
      lastX = x;
      lastAt = now;
    }, { passive: true });
    input.addEventListener("change", () => paint(0));
    input.addEventListener("pointerup", () => paint(0));
    paint(0);
  }

  function holdConfirm(button) {
    if (!(button instanceof HTMLElement) || button.dataset.scHoldBound === "true" || !button.hasAttribute("data-hold-confirm")) return;
    button.dataset.scHoldBound = "true";
    let timer = 0;
    const start = () => {
      if (timer || button.dataset.scHoldReady === "true") return;
      button.classList.add("sc-hold-arming");
      timer = window.setTimeout(() => {
        timer = 0;
        button.dataset.scHoldReady = "true";
        button.classList.remove("sc-hold-arming");
        button.classList.add("sc-hold-ready");
        if (navigator.vibrate) navigator.vibrate(15);
      }, 750);
    };
    const cancel = () => {
      if (timer) window.clearTimeout(timer);
      timer = 0;
      if (button.dataset.scHoldReady !== "true") button.classList.remove("sc-hold-arming");
    };
    button.addEventListener("pointerdown", (event) => {
      if (event.button === undefined || event.button === 0) start();
    });
    button.addEventListener("pointerup", cancel);
    button.addEventListener("pointercancel", cancel);
    button.addEventListener("pointerleave", cancel);
    button.addEventListener("keydown", (event) => {
      if (event.key === " " || event.key === "Enter") start();
    });
    button.addEventListener("keyup", cancel);
    button.addEventListener("click", (event) => {
      if (button.dataset.scHoldReady !== "true") {
        event.preventDefault();
        event.stopImmediatePropagation();
        button.classList.add("sc-hold-required");
        window.setTimeout(() => button.classList.remove("sc-hold-required"), 260);
        return;
      }
      delete button.dataset.scHoldReady;
      button.classList.remove("sc-hold-ready");
    }, true);
  }

  function bindDynamicFeedback() {
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const toggle = target.closest(".sc-theme-control,[role='switch'],.sc-toggle,.theme-toggle");
      if (toggle && !reduced) {
        toggle.classList.remove("sc-toggle-squash");
        void toggle.offsetWidth;
        toggle.classList.add("sc-toggle-squash");
        window.setTimeout(() => toggle.classList.remove("sc-toggle-squash"), 400);
      }
      const progress = target.closest("[data-progress-btn]");
      if (progress && !progress.hasAttribute("disabled")) {
        progress.classList.add("sc-progress-active");
        window.setTimeout(() => progress.dispatchEvent(new CustomEvent("sc:done", {bubbles:true})), 1600);
      }
      const like = target.closest("[data-like],[data-upvote],.sc-like-btn");
      if (like && !reduced) {
        like.classList.add("sc-like-btn", "sc-like-pop");
        const rect = like.getBoundingClientRect();
        for (let i=0;i<6;i++) {
          const particle=document.createElement("i");
          particle.style.cssText="position:absolute;width:5px;height:5px;border-radius:50%;background:#8a9a7d;pointer-events:none;z-index:4;left:"+(rect.width/2)+"px;top:"+(rect.height/2)+"px;animation:sc-like-particle 520ms ease-out forwards";
          particle.style.setProperty("--sc-px",Math.round(Math.cos(i*Math.PI/3)*22)+"px");
          particle.style.setProperty("--sc-py",Math.round(Math.sin(i*Math.PI/3)*22)+"px");
          like.append(particle);particle.addEventListener("animationend",()=>particle.remove(),{once:true});
        }
        if (!document.getElementById("sc-like-particle-style")) {
          const style=document.createElement("style");style.id="sc-like-particle-style";style.textContent="@keyframes sc-like-particle{to{opacity:0;transform:translate(var(--sc-px),var(--sc-py)) scale(.2)}}";document.head.append(style);
        }
        if (navigator.vibrate) navigator.vibrate(8);
        window.setTimeout(() => like.classList.remove("sc-like-pop"), 560);
      }
    }, true);
    document.addEventListener("sc:done", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-progress-btn]") : null;
      if (!button) return;
      button.classList.remove("sc-progress-active");
      button.classList.add("sc-progress-done");
      window.setTimeout(() => button.classList.remove("sc-progress-done"), 1100);
    });
    document.addEventListener("sc:copied", (event) => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element) return;
      element.classList.add("sc-copy-success");
      window.setTimeout(() => element.classList.remove("sc-copy-success"), 900);
    });
    document.addEventListener("sc:shared", (event) => {
      const element = event.target instanceof Element ? event.target : null;
      if (!element) return;
      element.classList.add("sc-share-success");
      window.setTimeout(() => element.classList.remove("sc-share-success"), 900);
    });
  }

  function bindImages() {
    document.addEventListener("load", (event) => {
      const image = event.target;
      if (!(image instanceof HTMLImageElement) || !image.closest(".image-result")) return;
      image.classList.add("sc-image-reveal");
      requestAnimationFrame(() => image.classList.add("sc-image-ready"));
    }, true);
    document.querySelectorAll(".image-result img").forEach((image) => {
      image.classList.add("sc-image-reveal");
      if (image.complete && image.naturalWidth > 0) image.classList.add("sc-image-ready");
      else image.addEventListener("load", () => image.classList.add("sc-image-ready"), { once: true });
    });
  }

  function process(rootNode) {
    if (!rootNode) return;
    const found = [];
    if (rootNode instanceof Element && rootNode.matches(revealSelector)) found.push(rootNode);
    if (rootNode.querySelectorAll) found.push(...rootNode.querySelectorAll(revealSelector));
    const counters = new Map();
    found.forEach((element) => {
      const parent = element.parentElement || document.body;
      const order = counters.get(parent) || 0;
      counters.set(parent, order + 1);
      reveal(element, order);
    });
    const selector = "button,a,[role='button'],[data-magnetic],.btn.dark,.hero .btn,.sc-search-trigger,.autopilot-fab,.floating-autopilot,[data-hold-confirm],input[type='range'],.sc-segmented,[role='tablist'],[data-role-switcher],.filex-mode-switch";
    const bindings = [];
    if (rootNode instanceof Element) bindings.push(rootNode);
    if (rootNode.querySelectorAll) bindings.push(...rootNode.querySelectorAll(selector));
    bindings.forEach((element) => {
      if (element instanceof HTMLButtonElement && /^(clear|reset|delete|remove)(\b|\s)/i.test(element.textContent.trim())) element.setAttribute("data-hold-confirm", "");
      if (element instanceof HTMLButtonElement && /^(generate|run|submit|create|enhance)(\b|\s)/i.test(element.textContent.trim())) element.setAttribute("data-progress-btn", "");
      magnetic(element);
      holdConfirm(element);
      rangePill(element);
      if (element.matches(".sc-segmented,[role='tablist'],[data-role-switcher]")) segmented(element);
    });
  }

  function boot() {
    process(document);
    bindDynamicFeedback();
    bindImages();
    if ("MutationObserver" in window && document.body) {
      const observer = new MutationObserver((records) => records.forEach((record) =>
        record.addedNodes.forEach((node) => { if (node instanceof Element) process(node); })
      ));
      observer.observe(document.body, { childList: true, subtree: true });
    }
    window.addEventListener("resize", () => {
      document.querySelectorAll(".sc-segmented,[role='tablist'],[data-role-switcher]").forEach(updateGlider);
    }, { passive: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();