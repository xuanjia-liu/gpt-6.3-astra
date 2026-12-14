// The detail card scrolls as a whole. A native scrollbar runs straight through its
// rounded corners and leaves a pale strip beside the video, so on mouse and trackpad
// devices the card hides it and draws a thin thumb inside its own edge instead.
(function () {
  const dialog = document.getElementById("viewer");
  if (!dialog || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  const INSET = 16; // the card's corner radius (--r-xl), so the thumb never reaches a corner
  const rail = document.createElement("div");
  rail.className = "viewer-rail";
  rail.setAttribute("aria-hidden", "true");
  const thumb = document.createElement("span");
  rail.appendChild(thumb);
  dialog.prepend(rail);
  dialog.classList.add("has-rail");

  let hideTimer = 0;
  let drag = null;

  function metrics() {
    const view = dialog.clientHeight;
    const max = dialog.scrollHeight - view;
    const track = view - INSET * 2;
    const size = Math.max(36, Math.round(track * view / dialog.scrollHeight));
    return { max: max, room: Math.max(1, track - size), size: size };
  }

  function update() {
    const m = metrics();
    rail.hidden = m.max <= 1;
    if (rail.hidden) return;
    thumb.style.height = m.size + "px";
    thumb.style.transform = "translateY(" + Math.round(INSET + m.room * dialog.scrollTop / m.max) + "px)";
  }

  function wake() {
    dialog.classList.add("is-scrolling");
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(function () { dialog.classList.remove("is-scrolling"); }, 900);
  }

  dialog.addEventListener("scroll", function () { update(); wake(); }, { passive: true });
  window.addEventListener("resize", update);

  // The content changes height when another example opens or its notes load.
  const sizes = new ResizeObserver(update);
  sizes.observe(dialog);
  for (const child of dialog.children) if (child !== rail) sizes.observe(child);
  new MutationObserver(function () {
    update();
    if (dialog.open) wake();
  }).observe(dialog, { attributes: true, attributeFilter: ["open"] });

  thumb.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    thumb.setPointerCapture(event.pointerId);
    drag = { y: event.clientY, top: dialog.scrollTop };
    dialog.classList.add("is-dragging");
  });
  thumb.addEventListener("pointermove", function (event) {
    if (!drag) return;
    const m = metrics();
    dialog.scrollTop = drag.top + (event.clientY - drag.y) * m.max / m.room;
  });
  function release() {
    drag = null;
    dialog.classList.remove("is-dragging");
  }
  thumb.addEventListener("pointerup", release);
  thumb.addEventListener("pointercancel", release);

  update();
})();
