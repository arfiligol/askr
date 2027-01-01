/*
 * Slide previews on the Gallery's example pages (slides/examples/*.qmd).
 *
 * A preview starts as a link to the deck that shows its cover. Clicking it
 * swaps in the deck itself in a 16:9 frame, so a page never loads a deck the
 * reader did not ask for; without JavaScript the link simply opens the deck.
 * The deck opens in the site's light or dark mode (`?mode=`) and follows the
 * site's toggle afterwards, through the deck's own light/dark button. Keys
 * reach the deck only while its frame has focus, which is the browser's own
 * rule for frames.
 */
(() => {
  const siteMode = () => document.documentElement.dataset.askrTheme === "dark" ? "dark" : "light";

  // A packaged single file runs its deck inside its own audience frame; a
  // Quarto deck is the framed page itself.
  const audienceFrame = (frame) => {
    try {
      return frame.contentDocument?.querySelector("#askr-slides-audience iframe") || null;
    } catch {
      return null;
    }
  };
  const deckDocument = (frame) => {
    try {
      return (audienceFrame(frame) || frame).contentDocument;
    } catch {
      return null;
    }
  };
  const deckReady = (frame) => !!deckDocument(frame)?.defaultView?.Reveal?.isReady?.();

  // The deck's own light/dark button (slides-controls.html). Its click runs
  // the toolbar's setter, which an open Help or Contents dialog does not
  // block; a synthetic T key would be dropped there. A single file ignores
  // `?mode=`, and a Quarto deck keeps its slide this way.
  const followSite = (frame) => {
    if (!deckReady(frame)) return false;
    const deck = deckDocument(frame);
    if (deck.documentElement.dataset.askrTheme !== siteMode()) {
      deck.getElementById("askr-slides-mode")?.click();
    }
    return deck.documentElement.dataset.askrTheme === siteMode();
  };

  // A frame whose deck has not reached the site's mode yet. It is tried again
  // when its deck becomes ready and whenever one of the deck's dialogs closes;
  // a deck the reader toggles by hand afterwards is left alone.
  const pending = new WeakSet();
  const watched = new WeakSet();
  const sync = (frame) => {
    const deck = deckDocument(frame);
    if (deck && !watched.has(deck)) {
      watched.add(deck);
      // `close` does not bubble; a capturing listener hears every dialog.
      deck.addEventListener("close", () => {
        if (pending.has(frame)) sync(frame);
      }, true);
    }
    if (followSite(frame)) pending.delete(frame);
    else pending.add(frame);
  };

  // Once the deck is ready, match the site's mode. If the reader is still on
  // the preview, give the keys to the deck's own window: a single file's outer
  // page does not pass them on to its audience frame. A reader who has moved
  // on keeps their focus.
  const whenReady = (frame, deadline = performance.now() + 20000) => {
    if (!frame.isConnected || performance.now() > deadline) return;
    if (!deckReady(frame)) {
      setTimeout(() => whenReady(frame, deadline), 100);
      return;
    }
    sync(frame);
    if (document.activeElement === frame) (audienceFrame(frame) || frame).contentWindow?.focus();
  };

  const loadPreview = (play) => {
    const url = new URL(play.href, location.href);
    url.searchParams.set("mode", siteMode());
    const frame = document.createElement("iframe");
    frame.className = "askr-example-frame";
    frame.title = document.querySelector("h1.title")?.textContent.trim() || document.title;
    frame.allow = "fullscreen";
    frame.src = url.href;
    // Every load, including the deck's own language switch, starts a new deck.
    frame.addEventListener("load", () => whenReady(frame));
    play.replaceWith(frame);
    frame.focus();
  };

  document.addEventListener("click", (event) => {
    const play = event.target.closest?.("a.askr-example-play");
    if (!play || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    loadPreview(play);
  });

  document.addEventListener("askr:theme-change", () => {
    document.querySelectorAll("iframe.askr-example-frame").forEach(sync);
  });
})();
