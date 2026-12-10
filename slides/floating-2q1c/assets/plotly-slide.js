(() => {
  const start = () => {
    const host = document.getElementById("regional-participation-plot");
    if (!host || !window.Plotly) return;
    const slider = document.getElementById("regional-mixing-angle");

    // A transparent, mass-normalized two-coordinate eigenproblem. Rotating its
    // eigenvectors preserves eigenvalues but redistributes coordinate weight.
    let angle = Number(slider?.value ?? 45);
    const weights = (degrees) => {
      const phi = degrees * Math.PI / 180;
      const c2 = Math.cos(phi) ** 2;
      const s2 = Math.sin(phi) ** 2;
      return [c2, s2, s2, c2];
    };
    const zh = document.documentElement.lang.toLowerCase().startsWith("zh");
    if (zh) {
      window.Plotly.register({
        moduleType: "locale",
        name: "zh-TW",
        dictionary: {
          "Download plot as a PNG": "下載圖表 PNG",
          "Zoom": "縮放",
          "Pan": "平移",
          "Zoom in": "放大",
          "Zoom out": "縮小",
          "Autoscale": "自動縮放",
          "Reset axes": "重設座標軸",
          "Show closest data on hover": "顯示最近資料",
          "Compare data on hover": "比較懸停資料",
          "Toggle Spike Lines": "切換參考線"
        }
      });
    }
    const modeLabels = zh
      ? ["模態 1 · 座標 1", "模態 1 · 座標 2", "模態 2 · 座標 1", "模態 2 · 座標 2"]
      : ["Mode 1 · coordinate 1", "Mode 1 · coordinate 2", "Mode 2 · coordinate 1", "Mode 2 · coordinate 2"];
    const tickLabels = zh
      ? ["模態 1<br>座標 1", "模態 1<br>座標 2", "模態 2<br>座標 1", "模態 2<br>座標 2"]
      : ["Mode 1<br>Coord. 1", "Mode 1<br>Coord. 2", "Mode 2<br>Coord. 1", "Mode 2<br>Coord. 2"];
    const palette = () => {
      const css = getComputedStyle(document.documentElement);
      const get = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
      const theme = document.documentElement.dataset.askrTheme || "light";
      return {
        theme,
        paper: get("--askr-chart-paper", theme === "dark" ? "#202328" : "#fbfffb"),
        plot: get("--askr-chart-plot", theme === "dark" ? "#292d33" : "#edf9ec"),
        text: get("--askr-chart-text", theme === "dark" ? "#edf0f2" : "#1f3428"),
        muted: get("--askr-chart-muted", theme === "dark" ? "#b3bdc4" : "#647b68"),
        grid: get("--askr-chart-grid", theme === "dark" ? "#46515b" : "#d7ead6"),
        axis: get("--askr-chart-axis", theme === "dark" ? "#b3bdc4" : "#647b68")
      };
    };

    const initial = palette();
    const barColors = (theme) => theme === "dark"
      ? ["#88b6d0", "#e1a18a", "#c1a5dc", "#9ecbb3"]
      : ["#527f9b", "#ad6954", "#806199", "#527e67"];
    const data = [{
      type: "bar", x: tickLabels, text: modeLabels, textposition: "none", y: weights(angle),
      marker: { color: barColors(initial.theme) },
      hovertemplate: zh ? "%{text}<br>正規化座標權重：%{y:.3f}<extra></extra>" : "%{text}<br>normalized coordinate weight: %{y:.3f}<extra></extra>"
    }];
    const layout = {
      autosize: true,
      // The starter uses a shorter chart than the Quarto lesson.
      height: Number.parseFloat(getComputedStyle(host).height) || 360,
      margin: { l: 50, r: 20, t: 40, b: 64 },
      paper_bgcolor: initial.paper,
      plot_bgcolor: initial.plot,
      font: { family: "system-ui, sans-serif", color: initial.text, size: 16 },
      yaxis: { range: [0, 1.05], tickformat: ".0%", gridcolor: initial.grid, zerolinecolor: initial.axis, color: initial.muted },
      xaxis: { tickangle: 0, tickfont: { size: 12 }, gridcolor: initial.grid, color: initial.muted },
      showlegend: false,
      dragmode: "zoom"
    };
    const config = {
      responsive: true,
      displaylogo: false,
      scrollZoom: true,
      locale: zh ? "zh-TW" : "en-US",
      modeBarButtonsToRemove: ["select2d", "lasso2d"]
    };
    const isPrintView = document.documentElement.classList.contains("print-pdf") ||
      document.body.classList.contains("print-pdf") || new URLSearchParams(location.search).has("print-pdf");
    const reveal = window.Reveal;
    let chartCreation = null;
    const resizeVisible = () => {
      if (!host.getClientRects().length || host.clientWidth <= 0 || host.clientHeight <= 0) return;
      window.Plotly.Plots.resize(host);
    };
    const resizeAfterPdfLayout = () => {
      reveal?.off?.("pdf-ready", resizeAfterPdfLayout);
      requestAnimationFrame(() => requestAnimationFrame(resizeVisible));
    };
    const draw = () => {
      const p = palette();
      layout.paper_bgcolor = p.paper;
      layout.plot_bgcolor = p.plot;
      layout.font.color = p.text;
      window.Plotly.restyle(host, { "marker.color": [barColors(p.theme)] }, [0]);
      layout.yaxis.gridcolor = p.grid;
      layout.yaxis.zerolinecolor = p.axis;
      layout.yaxis.color = p.muted;
      layout.xaxis.gridcolor = p.grid;
      layout.xaxis.color = p.muted;
      window.Plotly.relayout(host, {
        paper_bgcolor: p.paper,
        plot_bgcolor: p.plot,
        "font.color": p.text,
        "yaxis.gridcolor": p.grid,
        "yaxis.zerolinecolor": p.axis,
        "yaxis.color": p.muted,
        "xaxis.gridcolor": p.grid,
        "xaxis.color": p.muted
      });
    };
    chartCreation = window.Plotly.newPlot(host, data, layout, config);
    chartCreation.then(() => {
      if (!isPrintView) return;
      if (host.closest(".pdf-page")) resizeAfterPdfLayout();
      else reveal?.on?.("pdf-ready", resizeAfterPdfLayout);
    });
    const output = document.getElementById("regional-mixing-angle-value");
    const updateAngle = () => {
      angle = Number(slider.value);
      if (output) output.textContent = `${angle}°`;
      window.Plotly.restyle(host, { y: [weights(angle)] }, [0]);
    };
    slider?.addEventListener("input", updateAngle);
    slider?.addEventListener("keydown", (event) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) event.stopPropagation();
    });
    if (output) output.textContent = `${angle}°`;
    document.addEventListener("askr:theme-change", draw);
    if (!isPrintView) {
      document.addEventListener("slidechanged", resizeVisible);
      window.addEventListener("resize", resizeVisible);
    }
  };
  if (window.Plotly) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
})();
