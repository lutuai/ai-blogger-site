// All navigation and articles also work as static links.
const menu = document.querySelector("#menu");
if (menu) {
  const toggle = document.querySelector(".toggle");
  const links = [...menu.querySelectorAll("a")];
  const sections = links.map(link => document.querySelector(link.hash));
  const mobile = matchMedia("(max-width: 760px)");

  function showMenu(open) {
    menu.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "关闭导航" : "打开导航");
  }

  menu.classList.add("collapsible");
  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    const open = !menu.classList.contains("open");
    showMenu(open);
    if (open) links[0].focus({ preventScroll: true });
  });
  document.addEventListener("click", event => {
    if (!toggle.contains(event.target)) showMenu(false);
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && menu.classList.contains("open")) {
      showMenu(false);
      toggle.focus();
    }
  });
  document.querySelector(".nav").addEventListener("focusout", event => {
    if (!event.currentTarget.contains(event.relatedTarget)) showMenu(false);
  });
  const resetMenu = () => showMenu(false);
  if (mobile.addEventListener) mobile.addEventListener("change", resetMenu);
  else if (mobile.addListener) mobile.addListener(resetMenu);

  let current;
  function updateMenu() {
    const offset = Math.max(innerHeight * 0.27, 105);
    let active = 0;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= offset) active = i;
    });
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 3) active = links.length - 1;
    if (active === current) return;
    links.forEach((link, i) => {
      if (active === i) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
    current = active;
  }
  window.addEventListener("scroll", updateMenu, { passive: true });
  window.addEventListener("resize", updateMenu);
  updateMenu();
}

const views = document.querySelector(".views");
if (views) {
  const entries = document.querySelector(".entries");
  const buttons = views.querySelectorAll("button");
  function setView(mode) {
    entries.classList.toggle("list", mode === "list");
    buttons.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === mode)));
  }

  views.hidden = false;
  try { setView(localStorage.getItem("note-layout") === "list" ? "list" : "grid"); } catch {}
  buttons.forEach(button => button.addEventListener("click", () => {
    setView(button.dataset.view);
    try { localStorage.setItem("note-layout", button.dataset.view); } catch {}
  }));
}

document.querySelectorAll("[data-copy]").forEach(button => {
  const source = document.getElementById(button.dataset.copy);
  const label = button.textContent;
  let timer;
  button.hidden = false;
  button.setAttribute("aria-live", "polite");
  button.addEventListener("click", async () => {
    clearTimeout(timer);
    try {
      await navigator.clipboard.writeText(source.innerText.trim());
      button.textContent = "已复制";
      document.dispatchEvent(new CustomEvent("lu8ai:copied", {detail: button.dataset.copy}));
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(source);
      button.textContent = "请手动复制选中文字";
    }
    timer = setTimeout(() => { button.textContent = label; }, 3000);
  });
});
