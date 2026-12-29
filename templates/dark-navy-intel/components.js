/* Cinema FUI Deterministic Components — templates/dark-navy-intel/components.js
 * Depends on window.Timeline from ./common.js.
 */
(function () {
  const T = window.Timeline;
  if (!T) throw new Error("Load common.js before components.js");

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function addReticles(container) {
    container.classList.add("hud-frame");
    container.appendChild(el("span", "reticle-bl"));
    container.appendChild(el("span", "reticle-br"));
  }

  /** 1. Tactical Stamp (multi-ring + micro-sublabel) */
  function mountStamp(root, opts) {
    const wrap = el("div", "dni-stamp-wrap");
    const ring = el("div", "dni-stamp-ring");
    if (opts.tone === "green") ring.style.borderColor = "rgba(52, 211, 153, 0.45)";
    if (opts.tone === "rose") ring.style.borderColor = "rgba(251, 113, 133, 0.45)";
    const stamp = el("div", `dni-stamp ${opts.tone ? `tone-${opts.tone}` : ""}`);
    stamp.appendChild(document.createTextNode(opts.label || "VERIFIED"));
    if (opts.sub) stamp.appendChild(el("small", "", opts.sub));
    wrap.appendChild(ring);
    wrap.appendChild(stamp);
    root.appendChild(wrap);
    const start = opts.startMs || 0;
    return {
      update(tMs) {
        const p = T.progress(tMs, start, 380);
        T.stampDrop(wrap, p, opts.deg === undefined ? -7 : opts.deg);
        const pulse = T.progress(tMs, start + 340, 650);
        ring.style.opacity = String(T.clamp((1 - pulse) * 0.9, 0, 0.9));
        ring.style.transform = `scale(${T.lerp(1, 1.32, T.easeOutCubic(pulse)).toFixed(3)})`;
      },
    };
  }

  /** 2. Tactical Diff Subtract (diagonal slash + counting net delta) */
  function mountDiffSubtract(root, opts) {
    const wrap = el("div", "dni-diff");
    const oldCol = el("div", "dni-diff-col old");
    addReticles(oldCol);
    const oldHead = el("div", "dni-diff-head");
    oldHead.appendChild(document.createTextNode(opts.oldTitle || "旧方式"));
    oldHead.appendChild(el("span", "dni-diff-badge old", "LEGACY"));
    oldCol.appendChild(oldHead);
    const oldItems = (opts.oldItems || []).map((text) => {
      const item = el("div", "dni-diff-item cut", text);
      oldCol.appendChild(item);
      return item;
    });

    const mid = el("div", "dni-diff-mid");
    const numEl = el("div", "dni-diff-num", "0%");
    const subEl = el("div", "dni-diff-sub", opts.deltaLabel || "TIME SAVED");
    mid.appendChild(numEl);
    mid.appendChild(subEl);

    const newCol = el("div", "dni-diff-col new");
    addReticles(newCol);
    const newHead = el("div", "dni-diff-head");
    newHead.appendChild(document.createTextNode(opts.newTitle || "新方式"));
    newHead.appendChild(el("span", "dni-diff-badge new", "PIPELINE"));
    newCol.appendChild(newHead);
    const newItems = (opts.newItems || []).map((text) => {
      const item = el("div", "dni-diff-item keep", text);
      newCol.appendChild(item);
      return item;
    });

    wrap.appendChild(oldCol);
    wrap.appendChild(mid);
    wrap.appendChild(newCol);
    root.appendChild(wrap);

    const base = opts.startMs || 0;
    const targetPct = opts.deltaPct === undefined ? 70 : opts.deltaPct;
    return {
      update(tMs) {
        T.slideX(oldCol, T.progress(tMs, base, 420), -44);
        oldItems.forEach((item, i) => {
          const strikeP = T.progress(tMs, base + 480 + i * 240, 320);
          item.style.setProperty("--strike", String(T.easeOutExpo(strikeP).toFixed(4)));
          item.style.opacity = String(T.lerp(1, 0.48, strikeP).toFixed(3));
        });
        const midP = T.progress(tMs, base + 950, 900);
        T.scaleCard(mid, T.progress(tMs, base + 920, 420), 0.72);
        T.countNumber(numEl, 0, targetPct, midP, "%", 0);
        numEl.textContent = `-${numEl.textContent}`;
        T.slideX(newCol, T.progress(tMs, base + 1080, 480), 44);
        newItems.forEach((item, i) => {
          T.showCard(item, T.progress(tMs, base + 1280 + i * 220, 380), 18);
        });
      },
    };
  }

  /** 3. Closed-Loop Energy Flow Diagram */
  function mountLoopDiagram(root, opts) {
    const nodesData = opts.nodes || [];
    const wrap = el("div", "dni-loop");
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 1728 560");
    wrap.appendChild(svg);

    const cx = 864;
    const cy = 280;
    const rx = 590;
    const ry = 188;

    const guide = document.createElementNS(svgNS, "ellipse");
    guide.setAttribute("cx", String(cx));
    guide.setAttribute("cy", String(cy));
    guide.setAttribute("rx", String(rx));
    guide.setAttribute("ry", String(ry));
    guide.setAttribute("fill", "none");
    guide.setAttribute("stroke", "rgba(148,163,184,0.16)");
    guide.setAttribute("stroke-width", "1.5");
    guide.setAttribute("stroke-dasharray", "8 10");
    svg.appendChild(guide);

    const coords = nodesData.map((_, i) => {
      const angle = -Math.PI / 2 + (i * Math.PI * 2) / nodesData.length;
      return { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
    });

    const paths = coords.map((from, i) => {
      const to = coords[(i + 1) % coords.length];
      const path = document.createElementNS(svgNS, "path");
      const mx = (from.x + to.x) / 2;
      const my = (from.y + to.y) / 2;
      const cpx = mx + (mx - cx) * 0.2;
      const cpy = my + (my - cy) * 0.2;
      path.setAttribute(
        "d",
        `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`,
      );
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "#22d3ee");
      path.setAttribute("stroke-width", "4");
      path.setAttribute("stroke-linecap", "round");
      svg.appendChild(path);
      return path;
    });

    const pulseDot = document.createElementNS(svgNS, "circle");
    pulseDot.setAttribute("r", "10");
    pulseDot.setAttribute("fill", "#22d3ee");
    pulseDot.setAttribute("stroke", "#f4f7fb");
    pulseDot.setAttribute("stroke-width", "3");
    svg.appendChild(pulseDot);

    const core = el("div", "dni-loop-core");
    core.appendChild(el("div", "big", opts.coreLabel || "LOOP"));
    core.appendChild(el("div", "small", opts.coreSub || "DETERMINISTIC"));
    wrap.appendChild(core);

    const nodeEls = nodesData.map((item, i) => {
      const node = el("div", "dni-loop-node");
      addReticles(node);
      node.style.left = `${(coords[i].x / 1728) * 100}%`;
      node.style.top = `${(coords[i].y / 560) * 100}%`;
      node.appendChild(el("div", "dni-loop-idx", item.idx || `NODE 0${i + 1}`));
      node.appendChild(el("div", "dni-loop-label", item.label));
      if (item.sub) node.appendChild(el("div", "dni-loop-sub", item.sub));
      wrap.appendChild(node);
      return node;
    });

    root.appendChild(wrap);
    const base = opts.startMs || 0;
    return {
      update(tMs) {
        const local = Math.max(0, tMs - base);
        const segFloat = (local / 780) % Math.max(1, paths.length);
        const segIdx = Math.floor(segFloat);
        const segP = segFloat - segIdx;
        const activeNode = Math.floor((local + 300) / 780) % Math.max(1, nodeEls.length);

        nodeEls.forEach((node, i) => {
          T.scaleCard(node, T.progress(tMs, base + i * 200, 420), 0.84);
          node.classList.toggle("active", tMs >= base + 200 && i === activeNode);
        });
        T.showCard(core, T.progress(tMs, base + 260, 400), 12);
        paths.forEach((p, i) => {
          T.drawStroke(p, T.progress(tMs, base + 220 + i * 260, 460));
        });
        const pt = T.pointOnPath(paths[segIdx], segP);
        if (pt && tMs >= base + 600) {
          pulseDot.style.opacity = "1";
          pulseDot.setAttribute("cx", pt.x.toFixed(1));
          pulseDot.setAttribute("cy", pt.y.toFixed(1));
        } else {
          pulseDot.style.opacity = "0";
        }
      },
    };
  }

  /** 4. Dual-Series Gradient Area/Line Chart with Live Tracking Cursor */
  function mountDualLineChart(root, opts) {
    const width = 1620;
    const height = 430;
    const padL = 78;
    const padR = 148;
    const padT = 36;
    const padB = 56;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const labels = opts.labels || [];
    const seriesA = opts.seriesA || { name: "A", color: "#22d3ee", values: [] };
    const seriesB = opts.seriesB || { name: "B", color: "#fb7185", values: [] };
    const maxVal = opts.maxVal || Math.max(1, ...seriesA.values, ...seriesB.values) * 1.15;

    const card = el("div", "dni-chart-card");
    addReticles(card);
    const header = el("div", "dni-chart-header");
    header.appendChild(el("div", "dni-chart-title", opts.title || "双指标趋势"));
    const legend = el("div", "dni-chart-legend");
    [seriesA, seriesB].forEach((s) => {
      const li = el("div", "dni-legend-item");
      const bar = el("span", "dni-legend-bar");
      bar.style.background = s.color;
      li.appendChild(bar);
      li.appendChild(document.createTextNode(s.name));
      legend.appendChild(li);
    });
    header.appendChild(legend);
    card.appendChild(header);

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.style.width = "100%";
    svg.style.height = "auto";

    const defs = document.createElementNS(svgNS, "defs");
    [
      { id: "gradA", color: seriesA.color },
      { id: "gradB", color: seriesB.color },
    ].forEach((g) => {
      const lg = document.createElementNS(svgNS, "linearGradient");
      lg.setAttribute("id", g.id);
      lg.setAttribute("x1", "0");
      lg.setAttribute("x2", "0");
      lg.setAttribute("y1", "0");
      lg.setAttribute("y2", "1");
      const s1 = document.createElementNS(svgNS, "stop");
      s1.setAttribute("offset", "0%");
      s1.setAttribute("stop-color", g.color);
      s1.setAttribute("stop-opacity", "0.28");
      const s2 = document.createElementNS(svgNS, "stop");
      s2.setAttribute("offset", "100%");
      s2.setAttribute("stop-color", g.color);
      s2.setAttribute("stop-opacity", "0");
      lg.appendChild(s1);
      lg.appendChild(s2);
      defs.appendChild(lg);
    });
    svg.appendChild(defs);

    for (let g = 0; g <= 4; g += 1) {
      const y = padT + (plotH * g) / 4;
      const line = document.createElementNS(svgNS, "line");
      line.setAttribute("x1", String(padL));
      line.setAttribute("x2", String(width - padR));
      line.setAttribute("y1", String(y));
      line.setAttribute("y2", String(y));
      line.setAttribute("stroke", "rgba(148,163,184,0.16)");
      line.setAttribute("stroke-dasharray", g === 4 ? "" : "6 8");
      svg.appendChild(line);

      const yText = document.createElementNS(svgNS, "text");
      yText.setAttribute("x", String(padL - 16));
      yText.setAttribute("y", String(y + 7));
      yText.setAttribute("text-anchor", "end");
      yText.setAttribute("fill", "#7f92aa");
      yText.setAttribute("font-size", "21");
      yText.textContent = String(Math.round(maxVal * (1 - g / 4)));
      svg.appendChild(yText);
    }

    labels.forEach((lbl, i) => {
      const x = padL + (plotW * i) / Math.max(1, labels.length - 1);
      const t = document.createElementNS(svgNS, "text");
      t.setAttribute("x", String(x));
      t.setAttribute("y", String(height - 14));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("fill", "#7f92aa");
      t.setAttribute("font-size", "22");
      t.textContent = lbl;
      svg.appendChild(t);
    });

    const scanLine = document.createElementNS(svgNS, "line");
    scanLine.setAttribute("y1", String(padT));
    scanLine.setAttribute("y2", String(padT + plotH));
    scanLine.setAttribute("stroke", "rgba(34,211,238,0.45)");
    scanLine.setAttribute("stroke-width", "2");
    scanLine.setAttribute("stroke-dasharray", "6 6");
    svg.appendChild(scanLine);

    function buildSeries(series, gradId) {
      const pts = series.values.map((v, i) => ({
        x: padL + (plotW * i) / Math.max(1, series.values.length - 1),
        y: padT + plotH * (1 - T.clamp(v / maxVal, 0, 1)),
        v,
      }));
      const lineD = pts
        .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
        .join(" ");
      const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

      const area = document.createElementNS(svgNS, "path");
      area.setAttribute("d", areaD);
      area.setAttribute("fill", `url(#${gradId})`);
      svg.appendChild(area);

      const path = document.createElementNS(svgNS, "path");
      path.setAttribute("d", lineD);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", series.color);
      path.setAttribute("stroke-width", "5");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path);

      const head = document.createElementNS(svgNS, "circle");
      head.setAttribute("r", "9");
      head.setAttribute("fill", "#070b10");
      head.setAttribute("stroke", series.color);
      head.setAttribute("stroke-width", "4");
      svg.appendChild(head);

      const last = pts[pts.length - 1];
      const endText = document.createElementNS(svgNS, "text");
      endText.setAttribute("x", String((last ? last.x : padL) + 18));
      endText.setAttribute("y", String((last ? last.y : padT) + 9));
      endText.setAttribute("fill", series.color);
      endText.setAttribute("font-size", "28");
      endText.setAttribute("font-weight", "900");
      endText.textContent = "0";
      svg.appendChild(endText);
      return { path, area, head, endText, target: last ? last.v : 0 };
    }

    const sB = buildSeries(seriesB, "gradB");
    const sA = buildSeries(seriesA, "gradA");
    card.appendChild(svg);
    root.appendChild(card);

    const base = opts.startMs || 0;
    return {
      update(tMs) {
        T.showCard(card, T.progress(tMs, base, 360), 20);
        const p = T.easeInOutCubic(T.progress(tMs, base + 240, opts.drawMs || 1800));
        const scanX = T.lerp(padL, width - padR, p);
        scanLine.setAttribute("x1", scanX.toFixed(1));
        scanLine.setAttribute("x2", scanX.toFixed(1));
        scanLine.style.opacity = p > 0.02 && p < 0.99 ? "1" : "0";
        [sA, sB].forEach((s) => {
          T.drawStroke(s.path, p);
          s.area.style.opacity = String(T.clamp(p * 1.1, 0, 1));
          const pt = T.pointOnPath(s.path, p);
          if (pt) {
            s.head.setAttribute("cx", pt.x.toFixed(1));
            s.head.setAttribute("cy", pt.y.toFixed(1));
            s.head.style.opacity = p > 0.01 ? "1" : "0";
          }
          s.endText.textContent = `${Math.round(T.lerp(0, s.target, p))}${opts.unit || ""}`;
          s.endText.style.opacity = p > 0.2 ? "1" : "0";
        });
      },
    };
  }

  /** 5. Target-Lock Quadrant + Funnel */
  function mountQuadrantFunnel(root, opts) {
    const wrap = el("div", "dni-funnel-wrap");
    const grid = el("div", "dni-quadrants");
    const quadEls = (opts.quadrants || []).map((q) => {
      const card = el("div", `dni-quad${q.winner ? " winner" : ""}`);
      if (q.winner) addReticles(card);
      card.appendChild(el("div", "dni-quad-tag", q.tag));
      card.appendChild(el("div", "dni-quad-title", q.title));
      if (q.note) card.appendChild(el("div", "dni-quad-note", q.note));
      grid.appendChild(card);
      return card;
    });

    const funnel = el("div", "dni-funnel");
    const tierEls = (opts.tiers || []).map((tier, idx, arr) => {
      const row = el("div", `dni-funnel-tier${idx === arr.length - 1 ? " last" : ""}`);
      row.style.width = `${tier.widthPct || Math.max(48, 100 - idx * 17)}%`;
      row.appendChild(el("span", "", tier.label));
      const cnt = el("span", "dni-funnel-count", "0");
      row.appendChild(cnt);
      funnel.appendChild(row);
      return { row, cnt, target: Number(tier.count) || 0 };
    });

    wrap.appendChild(grid);
    wrap.appendChild(funnel);
    root.appendChild(wrap);

    const base = opts.startMs || 0;
    return {
      update(tMs) {
        quadEls.forEach((card, i) => {
          T.showCard(card, T.progress(tMs, base + i * 160, 380), 22);
        });
        tierEls.forEach((item, i) => {
          const p = T.progress(tMs, base + 420 + i * 260, 480);
          T.scaleCard(item.row, p, 0.88);
          T.countNumber(item.cnt, 0, item.target, p, "", 0);
        });
      },
    };
  }

  /** 6. Tactical Three-Card List */
  function mountThreeCardList(root, opts) {
    const wrap = el("div", "dni-three");
    const cards = (opts.items || []).slice(0, 3).map((item, i) => {
      const card = el("div", `dni-three-card${item.tone ? ` ${item.tone}` : ""}`);
      addReticles(card);
      const meter = el("div", "dni-three-meter");
      const fill = el("i");
      meter.appendChild(fill);
      card.appendChild(el("div", "dni-three-num", item.num || `0${i + 1}`));
      card.appendChild(meter);
      card.appendChild(el("div", "dni-three-title", item.title));
      card.appendChild(el("div", "dni-three-body", item.body));
      wrap.appendChild(card);
      return { card, fill };
    });
    root.appendChild(wrap);
    const base = opts.startMs || 0;
    return {
      update(tMs) {
        cards.forEach((item, i) => {
          const enterP = T.progress(tMs, base + i * 260, 460);
          T.showCard(item.card, enterP, 30);
          const barP = T.easeOutExpo(T.progress(tMs, base + 200 + i * 260, 620));
          item.fill.style.setProperty("--meter", barP.toFixed(4));
        });
      },
    };
  }

  /** 7. Frosted Tactical Subtitle Pill */
  function mountSubtitlePill(root, cues) {
    const wrap = el("div", "subtitle-wrap");
    const pill = el("div", "subtitle-pill empty");
    wrap.appendChild(pill);
    root.appendChild(wrap);
    return {
      update(tMs) {
        T.bindSubtitles(pill, cues || [], tMs);
      },
    };
  }

  window.IntelComponents = {
    mountStamp,
    mountDiffSubtract,
    mountLoopDiagram,
    mountDualLineChart,
    mountQuadrantFunnel,
    mountThreeCardList,
    mountSubtitlePill,
  };
})();
