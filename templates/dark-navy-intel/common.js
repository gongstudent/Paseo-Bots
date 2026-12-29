/* Deterministic FUI Timeline Engine — templates/dark-navy-intel/common.js
 * HARD RULE: Zero Math.random(), Date.now(), or performance.now().
 * Every visual state (including scan beam, spotlight, camera punch, counters) is a pure function of `tMs`.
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
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    h += h << 5;
    return (h >>> 0) / 4294967296;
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

  function easeInOutCubic(x) {
    const t = clamp(x, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutBack(x) {
    const t = clamp(x, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function showCard(el, p, yOffset) {
    if (!el) return;
    const ep = easeOutExpo(p);
    const dy = lerp(yOffset === undefined ? 28 : yOffset, 0, ep);
    el.style.opacity = String(clamp(p * 1.9, 0, 1));
    el.style.transform = `translate3d(0, ${dy.toFixed(2)}px, 0)`;
  }

  function slideX(el, p, xOffset) {
    if (!el) return;
    const ep = easeOutExpo(p);
    const dx = lerp(xOffset === undefined ? -52 : xOffset, 0, ep);
    el.style.opacity = String(clamp(p * 1.8, 0, 1));
    el.style.transform = `translate3d(${dx.toFixed(2)}px, 0, 0)`;
  }

  function scaleCard(el, p, fromScale) {
    if (!el) return;
    const ep = easeOutBack(p);
    const s = lerp(fromScale === undefined ? 0.88 : fromScale, 1, ep);
    el.style.opacity = String(clamp(p * 2.1, 0, 1));
    el.style.transform = `scale(${s.toFixed(4)})`;
  }

  function stampDrop(el, p, finalDeg) {
    if (!el) return;
    if (p <= 0) {
      el.style.opacity = "0";
      return;
    }
    const ep = easeOutBack(p);
    const s = lerp(1.75, 1.0, ep);
    const deg = finalDeg === undefined ? -7 : finalDeg;
    el.style.opacity = String(clamp(p * 3, 0, 1));
    el.style.transform = `rotate(${deg}deg) scale(${s.toFixed(4)})`;
  }

  /** Deterministic decaying micro-shake on impact (e.g., stamp landing). */
  function punchOffset(tMs, hitMs, durationMs, ampPx) {
    const dt = tMs - hitMs;
    const dur = durationMs || 220;
    if (dt < 0 || dt > dur) return { x: 0, y: 0 };
    const decay = 1 - dt / dur;
    const amp = (ampPx === undefined ? 9 : ampPx) * decay * decay;
    return {
      x: Math.sin(dt * 0.14) * amp,
      y: Math.cos(dt * 0.19) * amp * 0.7,
    };
  }

  function countNumber(el, fromVal, toVal, p, suffix, decimals) {
    if (!el) return;
    const val = lerp(fromVal, toVal, easeOutExpo(p));
    const fixed = decimals ? val.toFixed(decimals) : String(Math.round(val));
    el.textContent = fixed + (suffix || "");
  }

  function drawStroke(pathEl, p) {
    if (!pathEl) return;
    const len = typeof pathEl.getTotalLength === "function" ? pathEl.getTotalLength() : 400;
    pathEl.style.strokeDasharray = String(len);
    pathEl.style.strokeDashoffset = String(len * (1 - clamp(p, 0, 1)));
  }

  function pointOnPath(pathEl, p) {
    if (!pathEl || typeof pathEl.getTotalLength !== "function") return null;
    const len = pathEl.getTotalLength();
    return pathEl.getPointAtLength(clamp(p, 0, 1) * len);
  }

  function bindAtmosphere(canvasEl, tMs, durationMs) {
    if (!canvasEl) return;
    const cycle = (tMs % Math.max(1, durationMs)) / Math.max(1, durationMs);
    const scanY = lerp(-22, 108, cycle);
    const spotX = 50 + Math.sin(cycle * Math.PI * 2) * 18;
    const spotY = 44 + Math.cos(cycle * Math.PI * 2) * 8;
    canvasEl.style.setProperty("--scan-y", `${scanY.toFixed(2)}%`);
    canvasEl.style.setProperty("--spot-x", `${spotX.toFixed(2)}%`);
    canvasEl.style.setProperty("--spot-y", `${spotY.toFixed(2)}%`);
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

  function bindCamera(el, tMs, durationMs, opts) {
    if (!el) return;
    const o = opts || {};
    const p = clamp(tMs / Math.max(1, durationMs), 0, 1);
    const s = lerp(
      o.fromScale === undefined ? 1.0 : o.fromScale,
      o.toScale === undefined ? 1.028 : o.toScale,
      p,
    );
    const txBase = lerp(o.txFrom || 0, o.txTo || 0, easeInOutCubic(p));
    const tyBase = lerp(o.tyFrom || 0, o.tyTo || 0, easeInOutCubic(p));
    const punch = o.punchMs !== undefined ? punchOffset(tMs, o.punchMs, 240, 10) : { x: 0, y: 0 };
    el.style.transform = `translate3d(${(txBase + punch.x).toFixed(2)}px, ${(tyBase + punch.y).toFixed(2)}px, 0) scale(${s.toFixed(5)})`;
  }

  function readQueryTimeMs() {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get("t");
      if (raw !== null && raw.trim() !== "") {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return null;
  }

  function registerScene(durationMs, onSeek) {
    const api = {
      durationMs,
      seek(tMs) {
        const clamped = clamp(Number(tMs) || 0, 0, durationMs);
        onSeek(clamped);
      },
    };
    window.__PASEO_TIMELINE__ = api;
    window.__PASEO_VIDEO__ = window.__PASEO_VIDEO__ || { timeMs: 0 };

    function readTimeAndSeek() {
      const queryTime = readQueryTimeMs();
      if (queryTime !== null) {
        api.seek(queryTime);
        return;
      }
      const v =
        window.__PASEO_VIDEO__ && typeof window.__PASEO_VIDEO__.timeMs === "number"
          ? window.__PASEO_VIDEO__.timeMs
          : 0;
      api.seek(v);
    }

    document.addEventListener("DOMContentLoaded", readTimeAndSeek);
    if (document.readyState === "interactive" || document.readyState === "complete") {
      readTimeAndSeek();
    }
  }

  window.Timeline = {
    clamp,
    lerp,
    hash,
    progress,
    easeOutCubic,
    easeOutExpo,
    easeInOutCubic,
    easeOutBack,
    showCard,
    slideX,
    scaleCard,
    stampDrop,
    punchOffset,
    countNumber,
    drawStroke,
    pointOnPath,
    bindAtmosphere,
    bindSubtitles,
    bindCamera,
    registerScene,
  };
})();
