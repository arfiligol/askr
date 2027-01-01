---
name: askr-slide-motion
description: Design, animate or review explanatory slide diagrams and step-by-step presentation figures in Askr, Quarto or Reveal.js. Use for slide animation, visual storytelling, deciding when a still is clearer, 簡報動畫、投影片示意圖與分步講解。
---

# Explain one change

Before drawing, finish two sentences in the audience's language. “After this slide, the reader can explain ___.” “Without motion, they would miss ___.” If the second is empty, show a labelled still. For a comparison that fits side by side, keep both results visible. For a mechanism where order matters, let the reader advance one cause at a time.

## Choose the drawing

Open the example closest to the question. Advance with the right arrow.

| Question | Design | Working slide |
|---|---|---|
| What differs? | Match scales and inputs, vary one condition, retain a baseline and mark the gap. | [Same pump, different phase matching](https://arfiligol.github.io/askr/slides/four-wave-mixing/index.html#/two-endings) |
| What makes it move? | Move the cause first, then show the effect while everything else stays put. | [A rotating arrow casts a shadow](https://arfiligol.github.io/askr/slides/motion-examples/index.html#/scripted-figure) |
| What does each term mean? | Start from a familiar picture. Match a term to its object by colour and label, then reveal one term at a time. | [Energy in two components](https://arfiligol.github.io/askr/slides/motion-examples/index.html#/step-stage) |
| How does it add up? | Follow a moving endpoint. Show each contribution and the running sum together, including cancellation. | [Head-to-tail arrows](https://arfiligol.github.io/askr/slides/four-wave-mixing/index.html#/phasor-chain) |
| Where is the optimum? | Drive the object and its point on the cost curve with one variable. Cross the optimum, then stop there. | [A rectangular garden](https://arfiligol.github.io/askr/slides/motion-examples/choices.html#/minimum) |
| What makes up the total? | Transfer one part at a time. Keep the total equal to the parts plus the remainder throughout. | [A roll of fencing](https://arfiligol.github.io/askr/slides/motion-examples/choices.html#/parts) |
| Where is it most sensitive? | Stack the quantity above its rate of change on one horizontal axis. Mark the same position on both. | [A sliding gate](https://arfiligol.github.io/askr/slides/motion-examples/choices.html#/slope) |
| How small is it? | Keep a landmark fixed, zoom continuously, show the scale and return to actual proportions. | [The latch gap](https://arfiligol.github.io/askr/slides/motion-examples/choices.html#/scale) |

## Build the explanation

- Start with what the audience can observe or wants to calculate. Let the picture motivate the equation. Give each step one sentence describing the visible action. End with a large sentence stating the result directly.
- Calculate what you can from the source data or model. Record assumptions and identify schematics in the appendix. When exaggerating, give the true size in the deck and show it to scale when possible. Keep each colour and axis direction consistent across slides. Pair colour with text or shape.
- Use [Motion step stages](https://arfiligol.github.io/askr/slides/authoring-motion.html#step-stage) for reveals. Use [scripted figures](https://arfiligol.github.io/askr/slides/authoring-motion.html#scripted-figure) for changing geometry. In [FigureKit](https://arfiligol.github.io/askr/slides/authoring-motion.html#figure-kit), pass numeric states to `scene`, derive related values from the same interpolated input, and use page time for cycles so changing step preserves phase. Use `fieldPlot` for sampled fields or `obliqueView` for projections. Give every step a self-contained [resting frame](https://arfiligol.github.io/askr/slides/authoring-motion.html#still-frames).

## Check before handoff

1. In a real browser, play forward and backward, including a reversal mid-transition. Capture and inspect every resting state and intermediate frames. For a two-second tween, try `?askr-time=1` before the slide hash. Check print, reduced motion and presenter previews separately.
2. Recalculate endpoints and an intermediate value. Check signs, directions, units, causal order and any conserved total. Measure frames per second during each live step using browser frame timestamps. Record the device and viewport with the observations.
3. Show the slide alone to a first-time reader. Ask “What changed, and what did you learn?” Compare the unprompted answer with the first sentence. Revise at the first mismatch and test again. If a reader is unavailable, report the retelling as unverified.
