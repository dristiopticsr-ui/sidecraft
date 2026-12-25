(() => {
  "use strict";
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  async function open(file, options = {}) {
    if (!file || !String(file.type || "").startsWith("image/")) throw new Error("Choose a valid image file.");
    if (typeof createImageBitmap !== "function") throw new Error("This browser cannot open the image crop tool. Please update your browser.");

    let bitmap;
    try { bitmap = await createImageBitmap(file); }
    catch (_) { throw new Error("This image could not be opened. Try a JPG, PNG or WEBP file."); }

    const ratio = Number(options.aspectRatio) > 0 ? Number(options.aspectRatio) : 1;
    const dialog = document.createElement("dialog");
    dialog.className = "sc-image-crop-dialog";
    dialog.setAttribute("aria-labelledby", "sc-crop-title");
    dialog.innerHTML =
      '<div class="sc-crop-head"><div><span class="sc-crop-kicker">SIDECRAFT / IMAGE EDITOR</span><h2 id="sc-crop-title">Crop your image</h2></div><button class="sc-crop-close" type="button" aria-label="Close crop tool">×</button></div>' +
      '<p class="sc-crop-intro">Drag the image to position it. Use the zoom control to frame it neatly.</p>' +
      '<div class="sc-crop-viewport" aria-label="Image crop area"><img class="sc-crop-image" alt="Image being cropped" draggable="false"></div>' +
      '<div class="sc-crop-zoom"><label for="sc-crop-zoom-range">ZOOM</label><input id="sc-crop-zoom-range" type="range" min="1" max="3" step="0.01" value="1"><span id="sc-crop-zoom-value">100%</span></div>' +
      '<div class="sc-crop-actions"><button class="sc-crop-cancel" type="button">Cancel</button><button class="sc-crop-confirm" type="button">Use this crop</button></div>';
    dialog.style.setProperty("--sc-crop-aspect", String(ratio));
    dialog.querySelector(".sc-crop-kicker").textContent = options.kicker || "SIDECRAFT / IMAGE EDITOR";
    dialog.querySelector("#sc-crop-title").textContent = options.title || "Crop your image";

    const viewport = dialog.querySelector(".sc-crop-viewport");
    const image = dialog.querySelector(".sc-crop-image");
    const zoom = dialog.querySelector("#sc-crop-zoom-range");
    const zoomValue = dialog.querySelector("#sc-crop-zoom-value");
    const sourceUrl = URL.createObjectURL(file);

    let scale = 1, baseScale = 1, zoomFactor = 1;
    let renderedWidth = 0, renderedHeight = 0, left = 0, top = 0;
    let offsetX = 0, offsetY = 0, dragging = null, settled = false;
    let resizeObserver = null, resolveOnce;
    const result = new Promise((resolve) => { resolveOnce = resolve; });

    const cleanup = () => {
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener("resize", layout);
      image.removeAttribute("src");
      URL.revokeObjectURL(sourceUrl);
      try { bitmap.close(); } catch (_) {}
      dialog.remove();
    };
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      cleanup();
      resolveOnce(value);
    };
    const layout = () => {
      const rect = viewport.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      baseScale = Math.max(rect.width / bitmap.width, rect.height / bitmap.height);
      scale = baseScale * zoomFactor;
      renderedWidth = bitmap.width * scale;
      renderedHeight = bitmap.height * scale;
      const centeredLeft = (rect.width - renderedWidth) / 2;
      const centeredTop = (rect.height - renderedHeight) / 2;
      left = clamp(centeredLeft + offsetX, rect.width - renderedWidth, 0);
      top = clamp(centeredTop + offsetY, rect.height - renderedHeight, 0);
      offsetX = left - centeredLeft;
      offsetY = top - centeredTop;
      image.style.width = renderedWidth + "px";
      image.style.height = renderedHeight + "px";
      image.style.left = left + "px";
      image.style.top = top + "px";
    };

    const cancel = () => finish(null);
    dialog.querySelector(".sc-crop-close").addEventListener("click", cancel);
    dialog.querySelector(".sc-crop-cancel").addEventListener("click", cancel);
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); cancel(); });
    dialog.addEventListener("click", (event) => { if (event.target === dialog) cancel(); });
    zoom.addEventListener("input", () => {
      zoomFactor = Number(zoom.value) || 1;
      zoomValue.textContent = Math.round(zoomFactor * 100) + "%";
      layout();
    });

    viewport.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 && event.pointerType === "mouse") return;
      dragging = { x: event.clientX, y: event.clientY, offsetX, offsetY };
      viewport.classList.add("is-dragging");
      try { viewport.setPointerCapture(event.pointerId); } catch (_) {}
    });
    viewport.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      offsetX = dragging.offsetX + event.clientX - dragging.x;
      offsetY = dragging.offsetY + event.clientY - dragging.y;
      layout();
    });
    const stopDragging = () => { dragging = null; viewport.classList.remove("is-dragging"); };
    viewport.addEventListener("pointerup", stopDragging);
    viewport.addEventListener("pointercancel", stopDragging);
    viewport.addEventListener("lostpointercapture", stopDragging);

    dialog.querySelector(".sc-crop-confirm").addEventListener("click", async () => {
      const button = dialog.querySelector(".sc-crop-confirm");
      button.disabled = true;
      button.textContent = "Preparing image…";
      try {
        const rect = viewport.getBoundingClientRect();
        layout();
        const sourceX = clamp(-left / scale, 0, bitmap.width);
        const sourceY = clamp(-top / scale, 0, bitmap.height);
        const sourceWidth = Math.min(bitmap.width - sourceX, rect.width / scale);
        const sourceHeight = Math.min(bitmap.height - sourceY, rect.height / scale);
        const outputWidth = Math.max(320, Math.min(1600, Number(options.outputWidth) || 1200));
        const outputHeight = Math.max(1, Math.round(outputWidth / ratio));
        const canvas = document.createElement("canvas");
        canvas.width = outputWidth;
        canvas.height = outputHeight;
        const context = canvas.getContext("2d", { alpha: true });
        if (!context) throw new Error("Image processing is unavailable in this browser.");
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";
        context.drawImage(bitmap, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, outputWidth, outputHeight);
        const blob = await new Promise((resolve, reject) => {
          canvas.toBlob((value) => {
            if (value && value.size) resolve(value);
            else reject(new Error("The cropped image could not be prepared. Please try again."));
          }, "image/webp", Number(options.quality) || 0.9);
        });
        finish(blob);
      } catch (error) {
        button.disabled = false;
        button.textContent = "Use this crop";
        const intro = dialog.querySelector(".sc-crop-intro");
        intro.textContent = error.message || "The image could not be prepared. Please try again.";
        intro.classList.add("is-error");
      }
    });

    document.body.append(dialog);
    try { dialog.showModal(); }
    catch (_) {
      cleanup();
      throw new Error("The image crop tool could not be opened in this browser.");
    }

    image.addEventListener("load", layout, { once: true });
    image.src = sourceUrl;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(layout);
      resizeObserver.observe(viewport);
    } else {
      window.addEventListener("resize", layout);
    }
    return result;
  }

  window.SidecraftImageCropper = Object.freeze({ open });
})();