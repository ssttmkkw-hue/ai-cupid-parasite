(() => {
  "use strict";
  const people = window.HEART_EXHIBIT;
  const $ = selector => document.querySelector(selector);
  const roster = $("#roster");
  const lineup = $("#lineup-people");
  const filters = $("#filters");
  const variants = $("#variants");
  const viewer = $("#viewer");
  const categoryNames = { all: "全部", confession: "告白", expression: "表情", outfit: "衣装", pose: "动作", motion: "动态", source: "原画" };
  let current = people.find(person => person.id === "wen-ning");
  let activeFilter = "all";
  let returnFocus;
  const make = (tag, className, label) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (label) element.textContent = label;
    return element;
  };
  const picture = (src, alt) => {
    const image = make("img");
    image.src = src;
    image.alt = alt;
    image.loading = "lazy";
    return image;
  };
  const open = asset => {
    returnFocus = document.activeElement;
    const title = current.name + " · " + asset.title;
    $("#viewer-title").textContent = title;
    $("#viewer-image").src = asset.path;
    $("#viewer-image").alt = title;
    $("#viewer-original").href = asset.path;
    viewer.showModal();
    $("#close-viewer").focus();
  };
  const renderVariants = () => {
    variants.replaceChildren();
    for (const asset of current.assets) {
      if (activeFilter !== "all" && asset.kind !== activeFilter) continue;
      const button = make("button", "variant");
      button.type = "button";
      button.setAttribute("aria-label", current.name + " · " + asset.title);
      button.append(picture(asset.path, ""), make("span", "", asset.title));
      button.addEventListener("click", () => open(asset));
      variants.append(button);
    }
  };
  const renderFilters = () => {
    filters.replaceChildren();
    const kinds = ["all", ...new Set(current.assets.map(asset => asset.kind))].filter(kind => kind !== "base");
    if (kinds.length < 2) return;
    for (const kind of kinds) {
      const button = make("button", "filter", categoryNames[kind]);
      button.type = "button";
      button.setAttribute("aria-pressed", String(kind === activeFilter));
      button.addEventListener("click", () => {
        activeFilter = kind;
        for (const child of filters.children) child.setAttribute("aria-pressed", String(child === button));
        renderVariants();
      });
      filters.append(button);
    }
  };
  const select = person => {
    current = person;
    activeFilter = "all";
    $("#feature").style.setProperty("--accent", person.accent);
    $("#feature").style.setProperty("--tint", person.tint);
    filters.style.setProperty("--accent", person.accent);
    filters.style.setProperty("--tint", person.tint);
    const image = $("#hero-image");
    image.src = person.assets[0].path;
    image.alt = person.name + "的常态立绘";
    $("#hero-art").setAttribute("aria-label", "放大" + person.name + "立绘");
    $("#member-name").textContent = person.name;
    $("#member-type").textContent = person.type;
    $("#member-meta").textContent = person.age + "岁 · " + person.job;
    $("#member-quote").textContent = "「" + person.quote + "」";
    $("#member-bio").textContent = person.bio;
    $("#traits").replaceChildren(...person.traits.map(trait => make("span", "", trait)));
    $("#original").href = person.assets[0].path;
    $("#gallery-heading").textContent = person.name + " · 立绘图集";
    for (const child of roster.children) child.setAttribute("aria-current", String(child.dataset.id === person.id));
    renderFilters();
    renderVariants();
  };
  const selectFromGallery = person => {
    select(person);
    try { history.replaceState(null, "", "#" + person.id); } catch { /* Local files can restrict history changes. */ }
  };
  for (const person of people) {
    const button = make("button", "member");
    button.type = "button";
    button.dataset.id = person.id;
    button.style.setProperty("--accent", person.accent);
    button.style.setProperty("--tint", person.tint);
    const thumb = make("span", "member-thumb");
    thumb.append(picture(person.assets[0].path, ""));
    button.append(thumb, make("span", "member-name", person.name));
    button.addEventListener("click", () => selectFromGallery(person));
    roster.append(button);
    const comparison = make("button", "lineup-person");
    comparison.type = "button";
    comparison.setAttribute("aria-label", "查看" + person.name + "的档案");
    comparison.append(picture(person.assets[0].path, ""), make("span", "", person.name));
    comparison.addEventListener("click", () => {
      selectFromGallery(person);
      $("#hero-art").focus();
    });
    lineup.append(comparison);
  }
  $("#hero-art").addEventListener("click", () => open(current.assets[0]));
  $("#hero-zoom").addEventListener("click", () => open(current.assets[0]));
  $("#close-viewer").addEventListener("click", () => viewer.close());
  viewer.addEventListener("click", event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener("close", () => { if (returnFocus) returnFocus.focus(); });
  const findByHash = () => people.find(person => "#" + person.id === location.hash ||
    (person.previousId && "#" + person.previousId === location.hash));
  window.addEventListener("hashchange", () => {
    const person = findByHash();
    if (person) select(person);
  });
  select(findByHash() || current);
})();
