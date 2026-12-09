/* kidstorybooks.com "Listen to this page" read-aloud (Web Speech API, built into the browser). Same script as
   dominionteeco.com, everypromiseofgod.com and dominionbookco.com, with the reading list fitted to this site (Dec 9 2026).
   Loaded only when a visitor first taps the Listen button, so it never slows the page down.
   Reads the page title, the line under it, the page's own writing and the questions. Skips the menu, the book cards
   (titles and Buy buttons), the cover pictures, the topic cards, the sources list, the sign-up form and the footer.
   Works in Spanish too after the ES button is used, because it reads the words that are on the screen. */
(function () {
  "use strict";
  var box = document.querySelector("[data-listen]");
  if (!box || box.__listenReady) return;
  box.__listenReady = true;
  var play = box.querySelector("[data-listen-play]");
  var stop = box.querySelector("[data-listen-stop]");
  var label = box.querySelector("[data-listen-label]");
  var status = box.querySelector("#listen-status");
  var synth = window.speechSynthesis;

  if (!synth || typeof window.SpeechSynthesisUtterance !== "function") {
    play.disabled = true;
    label.textContent = "Listening is not available";
    status.textContent = "This browser cannot read pages out loud. Try Chrome, Edge or Safari.";
    return;
  }

  var chunks = [], index = 0, state = "idle", spoke = false;

  function textOf(el) {
    var c = el.cloneNode(true);
    c.querySelectorAll("script, style, .sr, .fig, figure, nav, .btn, button, [aria-hidden='true']").forEach(function (n) { n.remove(); });
    return (c.textContent || "").replace(/\s+/g, " ").trim();
  }

  function collect() {
    var parts = [];
    var h1 = document.querySelector("main h1");
    if (h1) parts.push(textOf(h1));
    var lead = document.querySelector("main .hero__lead");
    if (lead) parts.push(textOf(lead));
    document.querySelectorAll("main h2, main h3, main p, main li, main summary").forEach(function (el) {
      if (el.closest(".hero, .title-band, .crumbs, .book, .books, .cards, figure, .listen, .tools, .sources, .book-news, form")) return;
      if (el.closest("li") && el.tagName !== "LI") return;
      var t = textOf(el);
      if (t) parts.push(t);
    });
    // Long passages are split into sentences: some browsers stop reading after about 15 seconds of one long piece.
    var out = [];
    parts.forEach(function (p) {
      (p.match(/[^.!?]+[.!?]*["”’)]*\s*/g) || [p]).forEach(function (s) {
        s = s.trim();
        if (s) out.push(s);
      });
    });
    return out;
  }

  function pickVoice(lang) {
    var voices = synth.getVoices() || [];
    var base = lang.slice(0, 2);
    var match = voices.filter(function (v) { return (v.lang || "").toLowerCase().indexOf(base) === 0; });
    return match.filter(function (v) { return v.localService; })[0] || match[0] || null;
  }

  function speakNext() {
    if (state !== "playing") return;
    if (index >= chunks.length) {
      finish(spoke ? "Finished reading the page." : "This device could not read the page out loud. Check that a text-to-speech voice is turned on in your settings.");
      return;
    }
    var lang = document.documentElement.lang === "es" ? "es-US" : "en-US";
    var u = new SpeechSynthesisUtterance(chunks[index]);
    u.lang = lang;
    var v = pickVoice(lang); // prefers a voice on the device; the browser may use its own online voice if none is installed
    if (v) u.voice = v;
    u.rate = 0.95;
    u.onstart = function () { spoke = true; };
    u.onend = function () { index++; speakNext(); };
    u.onerror = function (e) { if (e && e.error === "interrupted") return; index++; speakNext(); };
    synth.speak(u);
  }

  function setUI() {
    var playing = state === "playing";
    label.textContent = playing ? "Pause" : (state === "paused" ? "Keep listening" : "Listen to this page");
    play.setAttribute("aria-pressed", playing ? "true" : "false");
    stop.hidden = state === "idle";
    box.classList.toggle("is-on", state !== "idle");
  }

  function finish(msg) {
    synth.cancel();
    state = "idle"; index = 0;
    status.textContent = msg;
    setUI();
  }

  function toggle() {
    if (state === "idle") {
      chunks = collect(); index = 0;
      if (!chunks.length) { status.textContent = "There is nothing to read on this page."; return; }
      synth.cancel();
      state = "playing"; spoke = false;
      status.textContent = "Reading the page out loud.";
      setUI();
      speakNext();
    } else if (state === "playing") {
      // pause() is unreliable on some phones, so pausing cancels and remembers the place
      state = "paused";
      synth.cancel();
      status.textContent = "Paused. Tap Keep listening to go on.";
      setUI();
    } else {
      state = "playing";
      status.textContent = "Reading the page out loud.";
      setUI();
      speakNext();
    }
  }

  play.addEventListener("click", toggle);
  stop.addEventListener("click", function () { finish("Stopped."); play.focus(); });
  window.addEventListener("pagehide", function () { synth.cancel(); });
  if (synth.onvoiceschanged !== undefined) synth.onvoiceschanged = function () {};
  synth.getVoices();
  toggle(); // the tap that loaded this file starts reading
})();
