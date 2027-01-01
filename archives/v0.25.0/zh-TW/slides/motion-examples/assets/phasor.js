// A phasor turns a quarter turn per second. Step 1 adds its shadow on the
// horizontal axis, which moves as cos θ. The resting frame is θ = 45°.
AskrMotion.define("phasor", (host, ctx) => {
  host.innerHTML = `
    <svg viewBox="-130 -110 260 220" width="520" height="440" role="img" style="display: block; margin: 0 auto"
         aria-label="A phasor turning at constant speed, and its shadow on the horizontal axis">
      <circle r="90" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/>
      <line x1="-120" x2="120" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/>
      <g class="askr-hl-2" data-askr-from="1">
        <line class="shadow" stroke="currentColor" stroke-width="2" stroke-dasharray="4 5"/>
        <circle class="foot" r="7" fill="currentColor"/>
      </g>
      <g class="askr-hl-1">
        <line class="arm" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
        <circle class="tip" r="8" fill="currentColor"/>
      </g>
    </svg>`;
  const part = (name) => host.querySelector(`.${name}`);
  const REST = Math.PI / 4;
  let angle = REST;

  const draw = () => {
    const x = 90 * Math.cos(angle);
    const y = -90 * Math.sin(angle);
    part("arm").setAttribute("x2", x);
    part("arm").setAttribute("y2", y);
    part("tip").setAttribute("cx", x);
    part("tip").setAttribute("cy", y);
    part("shadow").setAttribute("x1", x);
    part("shadow").setAttribute("y1", y);
    part("shadow").setAttribute("x2", x);
    part("foot").setAttribute("cx", x);
  };

  draw();
  return {
    start() {
      ctx.frame((seconds) => {
        angle = REST + (Math.PI / 2) * seconds;
        draw();
      });
    },
    stop() {
      angle = REST;
    },
    still() {
      angle = REST;
      draw();
    }
  };
});
