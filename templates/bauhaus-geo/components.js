/* Bauhaus Poster Deterministic Components — templates/bauhaus-geo/components.js */
(function () {
  const B = window.Bauhaus;
  if (!B) throw new Error("Load common.js before components.js");

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function mountStamp(root, opts) {
    const cls = `bh-stamp${opts.shape === "circle" ? " circle" : ""}${opts.tone === "yellow" ? " yellow" : ""}`;
    const node = el("div", cls, opts.label || "OK");
    root.appendChild(node);
    return {
      update(tMs) {
        B.stampDrop(
          node,
          B.progress(tMs, opts.startMs || 0, 340),
          opts.deg === undefined ? -5 : opts.deg,
        );
      },
    };
  }

  function mountDiffSubtract(root, opts) {
    const wrap = el("div", "bh-diff");
    const oldCol = el("div", "bh-block bh-diff-col old");
    oldCol.appendChild(el("div", "bh-diff-head", opts.oldTitle || "旧方式"));
    const oldItems = (opts.oldItems || []).map((t) => {
      const item = el("div", "bh-diff-item cut", t);
      oldCol.appendChild(item);
      return item;
    });

    const mid = el("div", "bh-diff-mid");
    const pctEl = el("div", "bh-diff-pct", "0%");
    mid.appendChild(pctEl);
    mid.appendChild(el("div", "bh-diff-lbl", opts.deltaLabel || "效率提升"));

    const newCol = el("div", "bh-block bh-diff-col new");
    newCol.appendChild(el("div", "bh-diff-head", opts.newTitle || "新方式"));
    const newItems = (opts.newItems || []).map((t) => {
      const item = el("div", "bh-diff-item keep", t);
      newCol.appendChild(item);
      return item;
    });

    wrap.appendChild(oldCol);
    wrap.appendChild(mid);
    wrap.appendChild(newCol);
    root.appendChild(wrap);

    const base = opts.startMs || 0;
    const targetPct = opts.deltaPct || 72;
    return {
      update(tMs) {
        B.snapSlide(oldCol, B.progress(tMs, base, 380), -56, 0);
        oldItems.forEach((it, i) => {
          const sp = B.easeOutExpo(B.progress(tMs, base + 450 + i * 220, 280));
          it.style.setProperty("--strike", sp.toFixed(4));
        });
        B.popBlock(mid, B.progress(tMs, base + 850, 380), 0.65);
        pctEl.textContent = `-${Math.round(B.lerp(0, targetPct, B.easeOutExpo(B.progress(tMs, base + 880, 760))))}%`;
        B.snapSlide(newCol, B.progress(tMs, base + 1020, 420), 56, 0);
        newItems.forEach((it, i) => {
          B.snapSlide(it, B.progress(tMs, base + 1220 + i * 190, 340), 26, 0);
        });
      },
    };
  }

  function mountLoopDiagram(root, opts) {
    const nodesData = opts.nodes || [];
    const wrap = el("div", "bh-loop");
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 1728 540");
    wrap.appendChild(svg);

    const cx = 864;
    const cy = 270;
    const rx = 590;
    const ry = 175;
    const ring = document.createElementNS(svgNS, "ellipse");
    ring.setAttribute("cx", String(cx));
    ring.setAttribute("cy", String(cy));
    ring.setAttribute("rx", String(rx));
    ring.setAttribute("ry", String(ry));
    ring.setAttribute("fill", "none");
    ring.setAttribute("stroke", "#141414");
    ring.setAttribute("stroke-width", "6");
    svg.appendChild(ring);

    const arc = document.createElementNS(svgNS, "ellipse");
    arc.setAttribute("cx", String(cx));
    arc.setAttribute("cy", String(cy));
    arc.setAttribute("rx", String(rx));
    arc.setAttribute("ry", String(ry));
    arc.setAttribute("fill", "none");
    arc.setAttribute("stroke", "#D63626");
    arc.setAttribute("stroke-width", "10");
    svg.appendChild(arc);

    const center = document.createElementNS(svgNS, "circle");
    center.setAttribute("cx", String(cx));
    center.setAttribute("cy", String(cy));
    center.setAttribute("r", "74");
    center.setAttribute("fill", "#F2B705");
    center.setAttribute("stroke", "#141414");
    center.setAttribute("stroke-width", "5");
    svg.appendChild(center);

    const nodeEls = nodesData.map((d, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / nodesData.length;
      const node = el("div", "bh-loop-node");
      node.style.left = `${((cx + Math.cos(a) * rx) / 1728) * 100}%`;
      node.style.top = `${((cy + Math.sin(a) * ry) / 540) * 100}%`;
      node.appendChild(el("div", "bh-loop-idx", d.idx || String(i + 1)));
      node.appendChild(el("div", "bh-loop-label", d.label));
      wrap.appendChild(node);
      return node;
    });

    root.appendChild(wrap);
    const base = opts.startMs || 0;
    return {
      update(tMs) {
        const local = Math.max(0, tMs - base);
        B.drawStroke(arc, (local % 2800) / 2800);
        const active = Math.floor(local / 700) % Math.max(1, nodeEls.length);
        nodeEls.forEach((n, i) => {
          B.popBlock(n, B.progress(tMs, base + i * 190, 360), 0.72);
          n.classList.toggle("active", tMs >= base + 200 && i === active);
        });
      },
    };
  }

  function mountDualLineChart(root, opts) {
    const W = 1600;
    const H = 410;
    const pL = 80;
    const pR = 130;
    const pT = 32;
    const pB = 54;
    const plotW = W - pL - pR;
    const plotH = H - pT - pB;
    const labels = opts.labels || [];
    const sA = opts.seriesA;
    const sB = opts.seriesB;
    const maxV = Math.max(1, ...sA.values, ...sB.values) * 1.15;

    const card = el("div", "bh-block bh-chart");
    const head = el("div", "bh-chart-head");
    head.appendChild(el("div", "bh-chart-title", opts.title || "数据对比"));
    const leg = el("div", "bh-legend");
    [sA, sB].forEach((s) => {
      const sp = el("span", "");
      const sq = el("i", "");
      sq.style.background = s.color;
      sp.appendChild(sq);
      sp.appendChild(document.createTextNode(s.name));
      leg.appendChild(sp);
    });
    head.appendChild(leg);
    card.appendChild(head);

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.style.width = "100%";

    labels.forEach((l, i) => {
      const x = pL + (plotW * i) / Math.max(1, labels.length - 1);
      const t = document.createElementNS(svgNS, "text");
      t.setAttribute("x", String(x));
      t.setAttribute("y", String(H - 12));
      t.setAttribute("text-anchor", "middle");
      t.setAttribute("fill", "#141414");
      t.setAttribute("font-size", "22");
      t.setAttribute("font-weight", "900");
      t.textContent = l;
      svg.appendChild(t);
    });

    const axis = document.createElementNS(svgNS, "line");
    axis.setAttribute("x1", String(pL));
    axis.setAttribute("x2", String(W - pR));
    axis.setAttribute("y1", String(pT + plotH));
    axis.setAttribute("y2", String(pT + plotH));
    axis.setAttribute("stroke", "#141414");
    axis.setAttribute("stroke-width", "5");
    svg.appendChild(axis);

    const barW = 46;
    const bars = sA.values.map((v, i) => {
      const x = pL + (plotW * i) / Math.max(1, sA.values.length - 1) - barW / 2;
      const h = (v / maxV) * plotH;
      const r = document.createElementNS(svgNS, "rect");
      r.setAttribute("x", String(x));
      r.setAttribute("width", String(barW));
      r.setAttribute("fill", sA.color);
      r.setAttribute("stroke", "#141414");
      r.setAttribute("stroke-width", "3");
      svg.appendChild(r);
      return { r, h };
    });

    const pts = sB.values.map((v, i) => ({
      x: pL + (plotW * i) / Math.max(1, sB.values.length - 1),
      y: pT + plotH * (1 - v / maxV),
    }));
    const poly = document.createElementNS(svgNS, "path");
    poly.setAttribute("d", pts.map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x} ${pt.y}`).join(" "));
    poly.setAttribute("fill", "none");
    poly.setAttribute("stroke", sB.color);
    poly.setAttribute("stroke-width", "9");
    poly.setAttribute("stroke-linecap", "square");
    svg.appendChild(poly);

    card.appendChild(svg);
    root.appendChild(card);

    const base = opts.startMs || 0;
    return {
      update(tMs) {
        B.snapSlide(card, B.progress(tMs, base, 360), 0, 28);
        bars.forEach((b, i) => {
          const bp = B.easeOutExpo(B.progress(tMs, base + 220 + i * 120, 480));
          const curH = b.h * bp;
          b.r.setAttribute("y", String(pT + plotH - curH));
          b.r.setAttribute("height", String(Math.max(0, curH)));
        });
        B.drawStroke(poly, B.easeOutCubic(B.progress(tMs, base + 420, 1400)));
      },
    };
  }

  function mountQuadrantFunnel(root, opts) {
    const wrap = el("div", "bh-qf");
    const qGrid = el("div", "bh-quads");
    const qEls = (opts.quadrants || []).map((q) => {
      const box = el("div", `bh-quad${q.winner ? " win" : ""}`);
      box.appendChild(el("div", "bh-quad-tag", q.tag));
      box.appendChild(el("div", "bh-quad-title", q.title));
      qGrid.appendChild(box);
      return box;
    });
    const fCol = el("div", "bh-funnel");
    const tEls = (opts.tiers || []).map((t, i) => {
      const row = el("div", `bh-tier t${i}`);
      row.style.width = `${t.widthPct}%`;
      row.appendChild(el("span", "", t.label));
      row.appendChild(el("span", "", String(t.count)));
      fCol.appendChild(row);
      return row;
    });
    wrap.appendChild(qGrid);
    wrap.appendChild(fCol);
    root.appendChild(wrap);
    const base = opts.startMs || 0;
    return {
      update(tMs) {
        qEls.forEach((q, i) => B.popBlock(q, B.progress(tMs, base + i * 140, 320), 0.8));
        tEls.forEach((r, i) => B.snapSlide(r, B.progress(tMs, base + 360 + i * 200, 360), 48, 0));
      },
    };
  }

  function mountThreeCardList(root, opts) {
    const wrap = el("div", "bh-three");
    const cards = (opts.items || []).slice(0, 3).map((item, i) => {
      const c = el("div", `bh-block bh-card c${i}`);
      c.appendChild(el("div", "bh-card-num", item.num || `0${i + 1}`));
      c.appendChild(el("div", "bh-card-title", item.title));
      c.appendChild(el("div", "bh-card-body", item.body));
      wrap.appendChild(c);
      return c;
    });
    root.appendChild(wrap);
    const base = opts.startMs || 0;
    return {
      update(tMs) {
        cards.forEach((c, i) => B.snapSlide(c, B.progress(tMs, base + i * 220, 380), 0, 44));
      },
    };
  }

  function mountSubtitlePill(root, cues) {
    const wrap = el("div", "subtitle-wrap");
    const pill = el("div", "subtitle-pill empty");
    wrap.appendChild(pill);
    root.appendChild(wrap);
    return {
      update(tMs) {
        B.bindSubtitles(pill, cues || [], tMs);
      },
    };
  }

  window.BauhausComponents = {
    mountStamp,
    mountDiffSubtract,
    mountLoopDiagram,
    mountDualLineChart,
    mountQuadrantFunnel,
    mountThreeCardList,
    mountSubtitlePill,
  };
})();
