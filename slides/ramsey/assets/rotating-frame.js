// "Ride along with the drive": the lab frame, the rotating frame and the
// drive's effective field.
//
// Free evolution under −(ħω_q/2)σ_z turns the Bloch vector about −z, so the
// state turns clockwise seen from above. Step 0 shows it in the lab frame,
// far too fast to follow (drawn slowed down, with a blur). Step 1 rides with
// the drive: only Δ_qd = ω_q − ω_d is left, a slow drift in the same sense.
// Step 2 turns the drive on: H_rot = −(ħ/2) 𝛀·𝛔 with 𝛀 = (Ω, 0, Δ_qd)
// for φ_d = 0, and the state turns about −𝛀 at |𝛀| (SCQ Design,
// microwave-qubit-drive). Speeds on screen are illustrative.
(() => {
  const kit = window.RamseyKit;
  const Z = 0.42;
  const LAB_TURNS = 2.2; // turns per second on screen
  const DRIFT_TURNS = 0.09;
  const DRIVE_PERIOD = 4.5; // seconds per turn about −𝛀
  const RATIO = 0.6; // Δ_qd / Ω in step 2
  const FIELD = kit.unit([1, 0, RATIO]);
  const BLUR = 30;

  const onLatitude = (longitude) => [Math.sqrt(1 - Z * Z) * Math.cos(longitude), Math.sqrt(1 - Z * Z) * Math.sin(longitude), Z];

  const LABELS = {
    aria: {
      en: "A Bloch sphere. In the lab frame the state spins around the vertical axis too fast to follow; in the frame that turns with the drive it drifts slowly; with the drive on it turns around a tilted axis.",
      "zh-TW": "Bloch 球。在實驗室座標裡狀態繞垂直軸快得看不清；在跟著驅動轉的座標系裡只剩緩慢漂移；開啟驅動後繞一根傾斜的軸轉。"
    },
    lab: { en: "lab frame", "zh-TW": "實驗室座標" },
    labRate: { en: "turns at *ω*_{*q*}, ≈ 2π × 5 GHz", "zh-TW": "以 *ω*_{*q*} 轉，約 2π × 5 GHz" },
    rotating: { en: "frame turning at *ω*_{*d*}", "zh-TW": "以 *ω*_{*d*} 轉的座標系" },
    drift: { en: "drift at *Δ*_{*qd*}", "zh-TW": "以 *Δ*_{*qd*} 漂移" },
    drive: { en: "drive on, *φ*_{*d*} = 0", "zh-TW": "開啟驅動，*φ*_{*d*} = 0" },
    axis: { en: "turns about −~Ω~", "zh-TW": "繞 −~Ω~ 轉" },
    slowed: { en: "slowed down on screen", "zh-TW": "畫面已放慢" }
  };

  window.AskrMotion.define("rotating-frame", (host, ctx) => {
    const say = (key) => kit.say(ctx, LABELS[key]);
    const root = kit.canvas(host, 560, 470, say("aria"));
    const { view, top } = kit.drawBloch(root, ctx, { cx: 280, cy: 262, r: 166 });

    const caption = kit.svg("g", {}, root);
    const title = kit.text(caption, 0, 24, "", { class: "rf-label rf-text rf-strong" });
    const detail = kit.text(caption, 0, 50, "", { class: "rf-label rf-small rf-muted" });

    // Step 2: the effective field and its parts.
    const field = kit.svg("g", { "data-askr-from": 2 }, top);
    const vector = (v, className, width, label, dx, dy) => {
      const [x0, y0] = view.project([0, 0, 0]);
      const [x1, y1] = view.project(v);
      const group = kit.svg("g", { class: className }, field);
      kit.svg("path", { d: `M${x0} ${y0} L${x1.toFixed(1)} ${y1.toFixed(1)} ${kit.head(x1, y1, Math.atan2(y1 - y0, x1 - x0), 11)}`, class: "rf-stroke", "stroke-width": width }, group);
      kit.text(group, x1 + dx, y1 + dy, label, { class: "rf-label" });
    };
    const scale = 0.95;
    vector([scale * FIELD[0], 0, 0], "askr-hl-2", 3, "*Ω*", -18, 14);
    vector([0, 0, scale * FIELD[2]], "askr-hl-1", 3, "*Δ*_{*qd*}", 16, 4);
    vector(kit.scale(FIELD, scale), "rf-text", 2.4, "~Ω~", -30, -4);
    const cone = kit.svg("g", { class: "rf-accent", "data-askr-from": 2 }, top);
    const coneRing = kit.circlePoints((t) => kit.rotate([0, 0, 1], kit.scale(FIELD, -1), t));
    kit.svg("path", { d: kit.blochCurve(view, coneRing, true), class: "rf-stroke", "stroke-width": 1.5, "stroke-dasharray": "5 6", opacity: 0.7 }, cone);
    kit.svg("path", { d: kit.blochCurve(view, coneRing, false), class: "rf-stroke", "stroke-width": 1.2, "stroke-dasharray": "2 6", opacity: 0.4 }, cone);

    const blur = kit.svg("g", { class: "rf-accent" }, top);
    const segments = Array.from({ length: BLUR }, () => kit.svg("path", { class: "rf-stroke", "stroke-width": 5 }, blur));
    const arrow = kit.blochArrow(top, view);

    const drawTrail = (points, strength) => {
      segments.forEach((segment, i) => {
        const a = points[i];
        const b = points[i + 1];
        if (!a || !b) {
          kit.set(segment, { d: "" });
          return;
        }
        const [x1, y1] = view.project(a);
        const [x2, y2] = view.project(b);
        kit.set(segment, { d: `M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}`, opacity: (strength * (1 - i / BLUR)).toFixed(3) });
      });
    };

    return kit.timed(ctx, (step, seconds) => {
      const t = Number.isFinite(seconds) ? seconds : 0;
      if (step === 0) {
        kit.write(title, say("lab"));
        kit.write(detail, `${say("labRate")}; ${say("slowed")}`);
        const longitude = Number.isFinite(seconds) ? 1.2 - kit.TURN * LAB_TURNS * t : 1.2;
        arrow.to(onLatitude(longitude));
        // The blur covers most of a turn: the eye sees a ring, not an arrow.
        drawTrail(Array.from({ length: BLUR + 1 }, (_, i) => onLatitude(longitude + (i * 0.88 * kit.TURN) / BLUR)), 0.6);
      } else if (step === 1) {
        kit.write(title, say("rotating"));
        kit.write(detail, say("drift"));
        const longitude = 1.2 - kit.TURN * DRIFT_TURNS * (Number.isFinite(seconds) ? t : 3);
        arrow.to(onLatitude(longitude));
        drawTrail(Array.from({ length: BLUR + 1 }, (_, i) => onLatitude(longitude + (i * 0.5) / BLUR)), 0.7);
      } else {
        kit.write(title, say("drive"));
        kit.write(detail, say("axis"));
        const angle = kit.TURN * (Number.isFinite(seconds) ? t / DRIVE_PERIOD : 0.36);
        const state = kit.rotate([0, 0, 1], kit.scale(FIELD, -1), angle);
        arrow.to(state);
        const span = Math.min(angle, 1.6);
        drawTrail(Array.from({ length: BLUR + 1 }, (_, i) => kit.rotate([0, 0, 1], kit.scale(FIELD, -1), angle - (span * i) / BLUR)), 0.7);
      }
    });
  });
})();
