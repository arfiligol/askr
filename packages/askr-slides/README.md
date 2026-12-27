# askr-slides

The slide runtime and theme of [Askr](https://github.com/arfiligol/askr), published so a
Reveal.js deck can load them from a CDN instead of embedding them. A deck that does this is
one small HTML file holding only its own slides, which is what a Claude artifact needs: its
publisher reads every file it publishes.

Use it through jsDelivr, at a pinned version (this package is released with Askr, so the
version is Askr's):

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/askr-slides@0.24.0/dist/theme/askr-slides.css">
<script src="https://cdn.jsdelivr.net/npm/askr-slides@0.24.0/dist/askr-theme-init.js"></script>
<script src="https://cdn.jsdelivr.net/npm/askr-slides@0.24.0/dist/askr-slides.js"></script>
```

Write the Claude artifact directly from this template. If the same talk also needs a Quarto source or an offline file, author each from the same slide plan using its own starter.

Download the template from
`https://cdn.jsdelivr.net/npm/askr-slides@0.24.0/dist/artifact-template.html`. It loads
Reveal.js and MathJax from jsDelivr at pinned versions too, and holds four example slides to replace.

What is in `dist/`:

| Path | What it is |
| --- | --- |
| `artifact-template.html` | The page for HTML authoring |
| `theme/askr-slides.css` | Askr's slide theme: four palettes, light and dark |
| `askr-theme-init.js`, `askr-slides.js` | Askr's slide runtime: toolbar, contents, help, laser, motion, timeline |
| `figure-kit.js`, `deck.css` | Figure helpers for scripted slides: drawing, tweening, vector fields, oblique vectors |
| `field-example.html` | A field animation that loads only files from this package |
| `NOTICES.md`, `licenses/` | Third-party notices |

The guide, with the steps to publish as a Claude artifact and the limits of this build:
<https://arfiligol.github.io/askr/slides/delivery-artifact.html>

MIT license. Source: <https://github.com/arfiligol/askr/tree/main/packages/askr-slides>.
