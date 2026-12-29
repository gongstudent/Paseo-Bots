/* Deterministic Bauhaus Timeline Engine — templates/bauhaus-geo/common.js
 * Reuses the exact same __PASEO_TIMELINE__.seek(tMs) + ?t=<ms> contract as dark-navy-intel.
 * HARD RULE: Zero Math.random(), Date.now(), or performance.now().
 */
(function () {
  if (typeof HTMLCollection !== "undefined" && !HTMLCollection.prototype.map) {
    HTMLCollection.prototype.map = Array.prototype.map;
  }

  function clamp(v, min, max) {
    if (v < min) return min;
    if (v > max) return max;
    return v;
  }

  function lerp(a, b, p) {
    return a + (b - a) * p;
  }

  function hash(seed) {
    const str = String(seed);
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ((h >>> 0) % 10000) / 10000;
  }

  function progress(tMs, startMs, durationMs) {
    if (durationMs <= 0) return tMs >= startMs ? 1 : 0;
    return clamp((tMs - startMs) / durationMs, 0, 1);
  }

  function easeOutCubic(x) {
    const t = clamp(x, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function easeOutExpo(x) {
    const t = clamp(x, 0, 1);
    return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }

  function easeOutBack(x) {
    const t = clamp(x, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function snapSlide(el, p, dx, dy) {
    if (!el) return;
    const ep = easeOutExpo(p);
    const tx = lerp(dx || 0, 0, ep);
    const ty = lerp(dy || 0, 0, ep);
    el.style.opacity = String(clamp(p * 3, 0, 1));
    el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
  }

  function popBlock(el, p, fromScale) {
    if (!el) return;
    const ep = easeOutBack(p);
    const s = lerp(fromScale === undefined ? 0.72 : fromScale, 1, ep);
    el.style.opacity = String(clamp(p * 3, 0, 1));
    el.style.transform = `scale(${s.toFixed(4)})`;
  }

  function stampDrop(el, p, finalDeg) {
    if (!el) return;
    if (p <= 0) {
      el.style.opacity = "0";
      return;
    }
    const ep = easeOutBack(p);
    const s = lerp(1.65, 1, ep);
    const deg = finalDeg === undefined ? -5 : finalDeg;
    el.style.opacity = String(clamp(p * 3.5, 0, 1));
    el.style.transform = `rotate(${deg}deg) scale(${s.toFixed(4)})`;
  }

  function drawStroke(pathEl, p) {
    if (!pathEl) return;
    const len = typeof pathEl.getTotalLength === "function" ? pathEl.getTotalLength() : 400;
    pathEl.style.strokeDasharray = String(len);
    pathEl.style.strokeDashoffset = String(len * (1 - clamp(p, 0, 1)));
  }

  function bindGeoAccents(orbEl, triEl, tMs, durationMs) {
    const cycle = (tMs % Math.max(1, durationMs)) / Math.max(1, durationMs);
    if (orbEl) {
      const oy = Math.sin(cycle * Math.PI * 2) * 18;
      orbEl.style.transform = `translate3d(0, ${oy.toFixed(1)}px, 0)`;
    }
    if (triEl) {
      const rot = cycle * 360;
      triEl.style.transform = `rotate(${rot.toFixed(1)}deg)`;
    }
  }

  function bindSubtitles(el, cues, tMs) {
    if (!el) return;
    let active = "";
    for (let i = 0; i < cues.length; i += 1) {
      const c = cues[i];
      if (tMs >= c.startMs && tMs < c.endMs) {
        active = c.text;
        break;
      }
    }
    if (!active) {
      el.textContent = "";
      el.classList.add("empty");
    } else {
      el.textContent = active;
      el.classList.remove("empty");
    }
  }

  function registerScene(durationMs, onSeek) {
    const api = {
      durationMs,
      seek(tMs) {
        onSeek(clamp(Number(tMs) || 0, 0, durationMs));
      },
    };
    window.__PASEO_TIMELINE__ = api;
    window.__PASEO_VIDEO__ = window.__PASEO_VIDEO__ || { timeMs: 0 };

    function readAndSeek() {
      try {
        const raw = new URLSearchParams(window.location.search).get("t");
        if (raw !== null && raw.trim() !== "" && Number.isFinite(Number(raw))) {
          api.seek(Number(raw));
          return;
        }
      } catch {
        // ignore
      }
      api.seek(
        typeof window.__PASEO_VIDEO__.timeMs === "number" ? window.__PASEO_VIDEO__.timeMs : 0,
      );
    }

    document.addEventListener("DOMContentLoaded", readAndSeek);
    if (document.readyState === "interactive" || document.readyState === "complete") {
      readAndSeek();
    }
  }

  window.Bauhaus = {
    clamp,
    lerp,
    hash,
    progress,
    easeOutCubic,
    easeOutExpo,
    easeOutBack,
    snapSlide,
    popBlock,
    stampDrop,
    drawStroke,
    bindGeoAccents,
    bindSubtitles,
    registerScene,
  };
})();
