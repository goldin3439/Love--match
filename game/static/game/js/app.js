const R3_LEVELS = ["Level 5 · Hardest", "Level 4 · Tough", "Level 3 · Medium", "Level 2 · Easy", "Level 1 · Simplest"];

const app = {
  code: null,
  state: null,
  pollTimer: null,
  ringTimer: null,
  ringSeconds: 30,
  lastRenderKey: "",
  r1SelIds: [],
  r1Custom: [],
  r1Step: "pick",
  r1OwnItems: [],
  r1Guess: [],
  r2SelIds: [],
  r2Custom: [],
  r2Ans: [],
  r3HideScene: "bedroom",
  r3HideSpot: "Red Shirt",
  r3CluesShown: 0,
  r3PickedSpot: "",
  r4SelIds: [],
  r4Custom: [],
  r4Step: "pick",
  r4OwnItems: [],
  r4Guess: [],
  r5SelIds: [],
  r5Custom: [],
  r5OwnAns: [],
  r5Guess: [],
  usedDecoys: []
};

const DECOY_BANK = {
  r1: ["Coffee & Chill", "Long Drive", "Movie Night", "Warm Hug", "Biryani", "Ice Cream", "Music", "Beach Walk", "Reading", "Surprise Gift", "Chocolate", "Morning Tea", "Late-Night Talk", "Road Trip", "Comedy Show", "Red Rose", "Homemade Food", "Stargazing"],
  r2: ["Beach Resort", "Mountain Cabin", "Candlelight Dinner", "Long Drive", "Cozy Home", "Movie Marathon", "Ice Cream Date", "Street Food", "Surprise Trip", "Coffee Date", "Board Games", "Sunset Walk", "Cooking Together", "Matching Outfits", "Love Letter", "Midnight Snacks"],
  r4: ["Laugh Out Loud", "Run Away Fast", "Call You Immediately", "Pretend Nothing Happened", "Blame Someone Else", "Take a Funny Selfie", "Order Pizza Quietly", "Make a Meme", "Dance It Off", "Hide Under Blanket", "Dramatic Gasp", "Give Puppy Eyes", "Ask for a Hug", "Start Singing Loudly", "Demand a Rematch", "Smile & Walk Away"],
  r5: ["Warm Tight Hug", "Listening Quietly", "Honest Talk", "Holding Hands", "Quality Time", "Sweet Voice Note", "Remembering Little Things", "Patience & Care", "Surprise Check-In", "Sharing Laughter", "Being Present", "Never Giving Up", "Handwritten Note", "Quiet Cuddles", "Going for a Walk", "Supporting Dreams"]
};

function buildAutoOptions(realAns, roundKey) {
  const bank = DECOY_BANK[roundKey] || DECOY_BANK.r1;
  const cleanReal = realAns.trim().toLowerCase();
  let avail = bank.filter(d => d.toLowerCase() !== cleanReal && !app.usedDecoys.includes(d.toLowerCase()));
  if (avail.length < 3) {
    app.usedDecoys = [];
    avail = bank.filter(d => d.toLowerCase() !== cleanReal);
  }
  const picked = [...avail].sort(() => Math.random() - 0.5).slice(0, 3);
  picked.forEach(d => app.usedDecoys.push(d.toLowerCase()));
  return [realAns.trim(), ...picked].sort(() => Math.random() - 0.5);
}

function addCustomCreator(container, placeholderQ, placeholderA, roundKey, onAdd) {
  const customBox = el("div", "box");
  customBox.appendChild(el("label", "", "+ Add Custom Question (Type 1 Answer ? 3 Other Options Auto-Generated)"));
  const cq = el("input"); cq.type = "text"; cq.placeholder = placeholderQ;
  const cAns = el("input"); cAns.type = "text"; cAns.placeholder = placeholderA;
  const cAdd = el("button", "mini-btn", "Add Question (Auto 4 Options) ?"); cAdd.type = "button";
  cAdd.addEventListener("click", () => {
    const qText = cq.value.trim();
    const aText = cAns.value.trim();
    if (!qText || !aText) return setErr("Enter both a question and your 1 real answer.");
    const opts = buildAutoOptions(aText, roundKey);
    cq.value = ""; cAns.value = "";
    onAdd(qText, aText, opts);
  });
  customBox.append(cq, cAns, cAdd);
  container.appendChild(customBox);
}

function getCookie(name) {
  const match = document.cookie.match(new RegExp("(^| )" + name + "=([^;]+)"));
  return match ? decodeURIComponent(match[2]) : "";
}

async function api(url, method = "GET", body = null) {
  const opts = { method, headers: { "Content-Type": "application/json", "X-CSRFToken": getCookie("csrftoken") } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showCard(id) {
  document.querySelectorAll(".card").forEach(c => c.classList.remove("active"));
  document.getElementById(id).classList.add("active");
}

function setErr(msg) { document.getElementById("game-err").textContent = msg || ""; }

function updateHeader(roundNum, title, sub) {
  document.getElementById("round-pill").textContent = `Round ${roundNum} of 5`;
  document.getElementById("round-title").textContent = title;
  document.getElementById("round-sub").textContent = sub;
  document.querySelectorAll(".stage-dot").forEach(d => {
    const r = Number(d.dataset.r);
    d.classList.remove("active", "done");
    if (r < roundNum) d.classList.add("done");
    else if (r === roundNum) d.classList.add("active");
  });
  setErr("");
}

function startPolling() {
  stopPolling();
  app.pollTimer = setInterval(async () => {
    if (!app.code) return;
    try {
      const st = await api(`/api/room/${app.code}/state/`);
      handleState(st);
    } catch (e) {}
  }, 1500);
}

function stopPolling() {
  if (app.pollTimer) { clearInterval(app.pollTimer); app.pollTimer = null; }
}

function handleState(st) {
  app.state = st;
  const key = `${st.phase}:${st.waiting}:${st.p2_name}`;
  if (key === app.lastRenderKey && st.waiting) return;
  if (key === app.lastRenderKey && !st.waiting && st.phase !== "ring_reveal" && st.phase !== "results") return;
  app.lastRenderKey = key;

  if (st.phase === "lobby") {
    showCard("screen-wait");
    document.getElementById("wait-title").textContent = "Private Room Ready";
    const box = document.getElementById("wait-code-box");
    box.textContent = st.code;
    box.classList.remove("hidden");
    document.getElementById("wait-sub").textContent = `Share code ${st.code} with your partner so they can join on their phone.`;
    startPolling();
    return;
  }

  if (st.waiting) {
    showCard("screen-wait");
    document.getElementById("wait-code-box").classList.add("hidden");
    const partner = st.role === "p1" ? st.p2_name : st.p1_name;
    document.getElementById("wait-title").textContent = `Waiting for ${partner}...`;
    document.getElementById("wait-sub").textContent = `Your choices are locked in! Waiting for ${partner} to finish on their phone.`;
    startPolling();
    return;
  }

  stopPolling();

  if (st.phase === "r1_setup") renderR1Setup(st);
  else if (st.phase === "r1_guess") renderR1Guess(st);
  else if (st.phase === "r2_pick") renderR2Pick(st);
  else if (st.phase === "r2_answer") renderR2Answer(st);
  else if (st.phase === "r3_hide") renderR3Hide(st);
  else if (st.phase === "r3_hunt") renderR3Hunt(st);
  else if (st.phase === "r4_setup") renderR4Setup(st);
  else if (st.phase === "r4_guess") renderR4Guess(st);
  else if (st.phase === "r5_pick") renderR5Pick(st);
  else if (st.phase === "r5_own") renderR5Own(st);
  else if (st.phase === "r5_guess") renderR5Guess(st);
  else if (st.phase === "ring_reveal") renderRingReveal(st);
  else if (st.phase === "results") renderResults(st);
}

document.getElementById("btn-create").addEventListener("click", async () => {
  const name = document.getElementById("player-name").value.trim();
  const err = document.getElementById("home-err");
  if (!name) { err.textContent = "Enter your name."; return; }
  err.textContent = "";
  try {
    const st = await api("/api/room/create/", "POST", { name });
    app.code = st.code;
    app.lastRenderKey = "";
    handleState(st);
  } catch (e) { err.textContent = e.message; }
});

document.getElementById("btn-join").addEventListener("click", async () => {
  const name = document.getElementById("player-name").value.trim();
  const code = document.getElementById("join-code").value.trim().toUpperCase();
  const err = document.getElementById("home-err");
  if (!name || !code) { err.textContent = "Enter both your name and the room code."; return; }
  err.textContent = "";
  try {
    const st = await api("/api/room/join/", "POST", { name, code });
    app.code = st.code;
    app.lastRenderKey = "";
    handleState(st);
  } catch (e) { err.textContent = e.message; }
});

function addBtn(container, label, fn) {
  const b = el("button", "btn btn-primary", label);
  b.type = "button";
  b.addEventListener("click", fn);
  container.appendChild(b);
}

function renderR1Setup(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";

  if (app.r1Step === "pick") {
    const pool = [...(st.r1_pool || []), ...app.r1Custom];
    updateHeader(1, "Round 1 — Know Me", "Pick 10 questions (or add your own in any language), then select your real answer.");
    const bar = el("div", "picker-bar");
    bar.appendChild(el("span", "", `Selected: ${app.r1SelIds.length} / 10`));
    const autoBtn = el("button", "mini-btn", "Auto-Pick 10");
    autoBtn.type = "button";
    autoBtn.addEventListener("click", () => {
      app.r1SelIds = [...pool].sort(() => Math.random() - 0.5).slice(0, 10).map(x => x.id);
      renderR1Setup(st);
    });
    bar.appendChild(autoBtn);
    body.appendChild(bar);

    const list = el("div", "pick-list");
    pool.forEach(item => {
      const isSel = app.r1SelIds.includes(item.id);
      const b = el("button", "pick-item" + (isSel ? " selected" : ""));
      b.type = "button";
      b.append(el("span", "pick-q", item.q), el("span", "pick-check", isSel ? "✓" : ""));
      b.addEventListener("click", () => {
        if (isSel) app.r1SelIds = app.r1SelIds.filter(x => x !== item.id);
        else if (app.r1SelIds.length < 10) app.r1SelIds.push(item.id);
        else return setErr("Already picked 10 questions.");
        renderR1Setup(st);
      });
      list.appendChild(b);
    });
    body.appendChild(list);

    const customBox = el("div", "box");
    customBox.appendChild(el("label", "", "+ Optional: Add Custom Question (Any Language)"));
    const cq = el("input"); cq.type = "text"; cq.placeholder = "Type your question...";
    const cOpts = el("input"); cOpts.type = "text"; cOpts.placeholder = "4 options separated by commas";
    const cAdd = el("button", "mini-btn", "Add to Pool"); cAdd.type = "button";
    cAdd.addEventListener("click", () => {
      const qText = cq.value.trim();
      const opts = cOpts.value.split(",").map(s => s.trim()).filter(Boolean);
      if (!qText || opts.length < 2) return setErr("Enter a question and at least 2 options.");
      const nid = "r1_c_" + Date.now();
      app.r1Custom.unshift({ id: nid, q: qText, opts: opts.slice(0, 4) });
      if (app.r1SelIds.length < 10) app.r1SelIds.push(nid);
      renderR1Setup(st);
    });
    customBox.append(cq, cOpts, cAdd);
    body.appendChild(customBox);

    addBtn(body, "Next: Select My Answers ♥", () => {
      if (app.r1SelIds.length !== 10) return setErr("Pick 10 questions.");
      app.r1OwnItems = app.r1SelIds.map(id => {
        const f = pool.find(x => x.id === id);
        return { id: f.id, q: f.q, opts: [...f.opts], real: null };
      });
      app.r1Step = "own";
      renderR1Setup(st);
    });
  } else {
    updateHeader(1, "Round 1 — Know Me", "Select your real answer from the options for each of your 10 questions.");
    app.r1OwnItems.forEach((item, idx) => {
      const box = el("div", "box");
      box.appendChild(el("label", "", `${idx + 1}. ${item.q}`));
      const og = el("div", "options-grid");
      item.opts.forEach(opt => {
        const b = el("button", "opt-btn" + (item.real === opt ? " selected" : ""), opt);
        b.type = "button";
        b.addEventListener("click", () => {
          item.real = opt;
          og.querySelectorAll(".opt-btn").forEach(x => x.classList.remove("selected"));
          b.classList.add("selected");
        });
        og.appendChild(b);
      });
      box.appendChild(og);
      body.appendChild(box);
    });
    addBtn(body, "Submit My 10 Questions ♥", async () => {
      if (app.r1OwnItems.some(x => !x.real)) return setErr("Select your answer for all 10 questions.");
      try {
        const nextSt = await api(`/api/room/${app.code}/r1/setup/`, "POST", { items: app.r1OwnItems });
        app.r1Step = "pick"; app.r1SelIds = []; app.r1Custom = [];
        handleState(nextSt);
      } catch (e) { setErr(e.message); }
    });
  }
}

function renderR1Guess(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const qs = st.r1_partner_qs || [];
  app.r1Guess = Array(qs.length).fill(null);
  updateHeader(1, "Round 1 — Know Me", "Guess your partner's real answers (secret answers are hidden!).");
  qs.forEach((item, idx) => {
    const box = el("div", "box");
    box.appendChild(el("label", "", `${idx + 1}. ${item.q}`));
    const og = el("div", "options-grid");
    item.opts.forEach(opt => {
      const b = el("button", "opt-btn", opt); b.type = "button";
      b.addEventListener("click", () => {
        app.r1Guess[idx] = opt;
        og.querySelectorAll(".opt-btn").forEach(x => x.classList.remove("selected"));
        b.classList.add("selected");
      });
      og.appendChild(b);
    });
    box.appendChild(og);
    body.appendChild(box);
  });
  addBtn(body, "Submit My 10 Guesses ♥", async () => {
    if (app.r1Guess.some(v => !v)) return setErr("Answer all 10 questions.");
    try { handleState(await api(`/api/room/${app.code}/r1/guess/`, "POST", { guesses: app.r1Guess })); }
    catch (e) { setErr(e.message); }
  });
}

function renderR2Pick(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  updateHeader(2, "Round 2 — Perfect Match", `You won Round 1 (${st.scores.r1}/30)! Pick 10 option cards (questions stay hidden!).`);
  const bar = el("div", "picker-bar");
  bar.appendChild(el("span", "", `Selected: ${app.r2SelIds.length} / 10`));
  const autoBtn = el("button", "mini-btn", "Auto-Pick 10"); autoBtn.type = "button";
  autoBtn.addEventListener("click", () => {
    app.r2SelIds = [...st.r2_cards].sort(() => Math.random() - 0.5).slice(0, 10).map(x => x.id);
    renderR2Pick(st);
  });
  bar.appendChild(autoBtn);
  body.appendChild(bar);

  const grid = el("div", "option-cards-grid");
  st.r2_cards.forEach(c => {
    const isSel = app.r2SelIds.includes(c.id);
    const btn = el("button", "option-chip-card" + (isSel ? " selected" : "")); btn.type = "button";
    btn.append(el("span", "chip-icon", c.icon), el("span", "chip-label", c.label));
    btn.addEventListener("click", () => {
      if (isSel) app.r2SelIds = app.r2SelIds.filter(x => x !== c.id);
      else if (app.r2SelIds.length < 10) app.r2SelIds.push(c.id);
      else return setErr("Already selected 10 options.");
      renderR2Pick(st);
    });
    grid.appendChild(btn);
  });
  body.appendChild(grid);

  addBtn(body, "Start Round 2 with 10 Options ♥", async () => {
    if (app.r2SelIds.length !== 10) return setErr("Pick 10 option cards.");
    try {
      const nextSt = await api(`/api/room/${app.code}/r2/pick/`, "POST", { card_ids: app.r2SelIds });
      app.r2SelIds = [];
      handleState(nextSt);
    } catch (e) { setErr(e.message); }
  });
}

function renderR2Answer(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const qs = st.r2_questions || [];
  app.r2Ans = Array(qs.length).fill(null);
  updateHeader(2, "Round 2 — Perfect Match", "Pick 1 of the 4 choices for all 10 questions (+2 pts per match).");
  qs.forEach((item, idx) => {
    const box = el("div", "box");
    box.appendChild(el("label", "", `${idx + 1}. ${item.q}`));
    const og = el("div", "options-grid");
    item.opts.forEach(opt => {
      const b = el("button", "opt-btn", opt); b.type = "button";
      b.addEventListener("click", () => {
        app.r2Ans[idx] = opt;
        og.querySelectorAll(".opt-btn").forEach(x => x.classList.remove("selected"));
        b.classList.add("selected");
      });
      og.appendChild(b);
    });
    box.appendChild(og);
    body.appendChild(box);
  });
  addBtn(body, "Lock In My 10 Choices ♥", async () => {
    if (app.r2Ans.some(v => !v)) return setErr("Select an option for all 10 questions.");
    try { handleState(await api(`/api/room/${app.code}/r2/answer/`, "POST", { answers: app.r2Ans })); }
    catch (e) { setErr(e.message); }
  });
}

function buildR3Svg(scenes, sceneKey, selected) {
  const cls = n => `hotspot ${selected === n ? "selected-spot" : ""}`;
  if (sceneKey === "bedroom") {
    return `<svg viewBox="0 0 440 200" style="width:100%;height:auto;display:block;">
      <rect width="440" height="200" rx="14" fill="#fff6f8"/><rect y="158" width="440" height="42" fill="#f5d5de"/>
      <rect x="30" y="16" width="230" height="146" rx="8" fill="#8b4a5e" stroke="#591228" stroke-width="2"/>
      <rect x="40" y="24" width="210" height="128" rx="4" fill="#fff0f3"/>
      <g class="${cls("Red Shirt")}" data-spot="Red Shirt"><rect x="52" y="48" width="32" height="58" rx="5" fill="#d92b4b"/><text x="68" y="122" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#7b1e3a">Red Shirt</text></g>
      <g class="${cls("Blue Shirt")}" data-spot="Blue Shirt"><rect x="108" y="48" width="32" height="58" rx="5" fill="#3a86ff"/><text x="124" y="122" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#1d3557">Blue Shirt</text></g>
      <g class="${cls("Pink Churidar")}" data-spot="Pink Churidar"><rect x="166" y="48" width="32" height="64" rx="5" fill="#ff70a6"/><text x="182" y="128" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#7b1e3a">Churidar</text></g>
      <g class="${cls("Jewelry Box")}" data-spot="Jewelry Box"><rect x="310" y="74" width="60" height="42" rx="6" fill="#ffd166" stroke="#7b1e3a" stroke-width="2"/><text x="340" y="132" text-anchor="middle" font-size="10" font-weight="bold" fill="#7b1e3a">Jewelry Box</text></g>
    </svg>`;
  }
  const items = Object.keys(scenes[sceneKey].items);
  const icons = {
    "Small Bag": "👜", "Teddy Bear": "🧸", "Gift Box": "🎁", "Rose Vase": "🌹",
    "Cookie Jar": "🍪", "Tea Kettle": "🫖", "Coffee Mug": "☕", "Cake Box": "🍰",
    "Flower Pot": "🪴", "Watering Can": "🚿", "Garden Bench": "🪑", "Lantern": "🏮",
    "Mirror Cabinet": "🪞", "Towel Rack": "🧣", "Perfume Bottle": "🧴", "Laundry Basket": "🧺",
    "Guitar Case": "🎸", "Puzzle Box": "🧩", "Plush Bunny": "🐰", "Dice Cup": "🎲"
  };
  return `<svg viewBox="0 0 440 170" style="width:100%;height:auto;display:block;">
    <rect width="440" height="170" rx="14" fill="#fff6f8"/>
    ${items.map((it, i) => {
      const x = 62 + i * 104;
      return `<g class="${cls(it)}" data-spot="${it}">
        <rect x="${x - 40}" y="35" width="80" height="90" rx="14" fill="#fff" stroke="#e9b9c4" stroke-width="2"/>
        <text x="${x}" y="82" text-anchor="middle" font-size="28">${icons[it] || "🎁"}</text>
        <text x="${x}" y="110" text-anchor="middle" font-size="9.5" font-weight="bold" fill="#7b1e3a">${it}</text>
      </g>`;
    }).join("")}
  </svg>`;
}

function renderR3Hide(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const scenes = st.r3_scenes;
  updateHeader(3, "Round 3 — Find My Ring", "Pick a room and tap any item to hide your ring (5 clues auto-update!).");

  const tabs = el("div", "scene-tabs");
  Object.keys(scenes).forEach(k => {
    const b = el("button", "scene-tab" + (app.r3HideScene === k ? " active" : ""), scenes[k].name);
    b.type = "button";
    b.addEventListener("click", () => {
      app.r3HideScene = k;
      app.r3HideSpot = scenes[k].defaultSpot;
      renderR3Hide(st);
    });
    tabs.appendChild(b);
  });
  body.appendChild(tabs);

  const svgBox = el("div", "box");
  svgBox.innerHTML = buildR3Svg(scenes, app.r3HideScene, app.r3HideSpot);
  svgBox.querySelectorAll(".hotspot").forEach(hs => {
    hs.addEventListener("click", () => { app.r3HideSpot = hs.dataset.spot; renderR3Hide(st); });
  });
  body.appendChild(svgBox);

  const spotBox = el("div", "box");
  spotBox.appendChild(el("label", "", "Selected Hiding Spot"));
  const spotInp = el("input"); spotInp.type = "text"; spotInp.readOnly = true; spotInp.value = app.r3HideSpot;
  spotBox.appendChild(spotInp);
  body.appendChild(spotBox);

  const clueInputs = [];
  scenes[app.r3HideScene].items[app.r3HideSpot].forEach((c, i) => {
    const cBox = el("div", "box");
    cBox.appendChild(el("label", "", `Clue ${i + 1} (${R3_LEVELS[i]})`));
    const inp = el("input"); inp.type = "text"; inp.value = c;
    clueInputs.push(inp);
    cBox.appendChild(inp);
    body.appendChild(cBox);
  });

  addBtn(body, "Lock My Ring & Clues ♥", async () => {
    const clues = clueInputs.map(x => x.value.trim());
    if (clues.some(c => !c)) return setErr("All 5 clues must be filled.");
    try {
      const nextSt = await api(`/api/room/${app.code}/r3/hide/`, "POST", { scene: app.r3HideScene, answer: app.r3HideSpot, clues });
      app.r3CluesShown = 0; app.r3PickedSpot = "";
      handleState(nextSt);
    } catch (e) { setErr(e.message); }
  });
}

function renderR3Hunt(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const puzzle = st.r3_puzzle;
  updateHeader(3, "Round 3 — Find My Ring", 'Tap an item in the image to guess—or click "Do you want a clue?" if needed.');

  const svgBox = el("div", "box");
  svgBox.innerHTML = buildR3Svg(st.r3_scenes, puzzle.scene, app.r3PickedSpot);
  svgBox.querySelectorAll(".hotspot").forEach(hs => {
    hs.addEventListener("click", () => { app.r3PickedSpot = hs.dataset.spot; renderR3Hunt(st); });
  });
  body.appendChild(svgBox);

  if (app.r3CluesShown === 0) {
    const noClue = el("div", "clue-item");
    noClue.append(el("strong", "", "No clues used yet: "), document.createTextNode("Tap the image to guess, or request a clue below."));
    body.appendChild(noClue);
  } else {
    for (let i = 0; i < app.r3CluesShown; i++) {
      const ci = el("div", "clue-item");
      ci.append(el("strong", "", `Clue ${i + 1} (${R3_LEVELS[i]}): `), document.createTextNode(puzzle.clues[i]));
      body.appendChild(ci);
    }
  }

  const ansBox = el("div", "box");
  ansBox.appendChild(el("label", "", "Your Tapped Answer"));
  const ansInp = el("input"); ansInp.type = "text"; ansInp.readOnly = true; ansInp.value = app.r3PickedSpot;
  ansInp.placeholder = "Tap an item in the image...";
  ansBox.appendChild(ansInp);
  body.appendChild(ansBox);

  const row = el("div", "btn-row");
  const clueBtn = el("button", "btn btn-secondary"); clueBtn.type = "button";
  clueBtn.disabled = app.r3CluesShown >= 5;
  clueBtn.textContent = app.r3CluesShown === 0 ? "Do you want a clue?" : (app.r3CluesShown >= 5 ? "All 5 Clues Shown" : `Next Clue (${app.r3CluesShown}/5)`);
  clueBtn.addEventListener("click", () => { app.r3CluesShown++; renderR3Hunt(st); });

  const subBtn = el("button", "btn btn-primary", "Submit Answer ♥"); subBtn.type = "button";
  subBtn.addEventListener("click", async () => {
    if (!app.r3PickedSpot) return setErr("Tap an item in the image first.");
    try { handleState(await api(`/api/room/${app.code}/r3/hunt/`, "POST", { guess: app.r3PickedSpot, clues_used: app.r3CluesShown })); }
    catch (e) { setErr(e.message); }
  });
  row.append(clueBtn, subBtn);
  body.appendChild(row);
}

function renderR4Setup(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const pool = st.r4_pool || [];

  if (app.r4Step === "pick") {
    updateHeader(4, "Round 4 — Funny Reaction", "Pick 5 funny scenarios to send to your partner.");
    const bar = el("div", "picker-bar");
    bar.appendChild(el("span", "", `Selected: ${app.r4SelIds.length} / 5`));
    const autoBtn = el("button", "mini-btn", "Auto-Pick 5"); autoBtn.type = "button";
    autoBtn.addEventListener("click", () => {
      app.r4SelIds = [...pool].sort(() => Math.random() - 0.5).slice(0, 5).map(x => x.id);
      renderR4Setup(st);
    });
    bar.appendChild(autoBtn);
    body.appendChild(bar);

    const list = el("div", "pick-list");
    pool.forEach(s => {
      const isSel = app.r4SelIds.includes(s.id);
      const b = el("button", "pick-item" + (isSel ? " selected" : "")); b.type = "button";
      b.append(el("span", "pick-q", s.q), el("span", "pick-check", isSel ? "✓" : ""));
      b.addEventListener("click", () => {
        if (isSel) app.r4SelIds = app.r4SelIds.filter(x => x !== s.id);
        else if (app.r4SelIds.length < 5) app.r4SelIds.push(s.id);
        else return setErr("Already picked 5 scenarios.");
        renderR4Setup(st);
      });
      list.appendChild(b);
    });
    body.appendChild(list);

    addBtn(body, "Next: Pick My Reactions ♥", () => {
      if (app.r4SelIds.length !== 5) return setErr("Pick 5 scenarios.");
      app.r4OwnItems = app.r4SelIds.map(id => ({ ...pool.find(x => x.id === id), real: null }));
      app.r4Step = "own";
      renderR4Setup(st);
    });
  } else {
    updateHeader(4, "Round 4 — Funny Reaction", "Pick your real funny reaction for each scenario.");
    app.r4OwnItems.forEach((item, idx) => {
      const box = el("div", "box");
      box.appendChild(el("label", "", `${idx + 1}. ${item.q}`));
      const og = el("div", "options-grid");
      item.opts.forEach(opt => {
        const b = el("button", "opt-btn" + (item.real === opt ? " selected" : ""), opt); b.type = "button";
        b.addEventListener("click", () => {
          item.real = opt;
          og.querySelectorAll(".opt-btn").forEach(x => x.classList.remove("selected"));
          b.classList.add("selected");
        });
        og.appendChild(b);
      });
      box.appendChild(og);
      body.appendChild(box);
    });
    addBtn(body, "Save My 5 Reactions ♥", async () => {
      if (app.r4OwnItems.some(x => !x.real)) return setErr("Pick a reaction for all 5 scenarios.");
      try {
        const nextSt = await api(`/api/room/${app.code}/r4/setup/`, "POST", { items: app.r4OwnItems });
        app.r4Step = "pick"; app.r4SelIds = []; app.r4Custom = [];
        handleState(nextSt);
      } catch (e) { setErr(e.message); }
    });
  }
}

function renderR4Guess(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const qs = st.r4_partner_qs || [];
  app.r4Guess = Array(qs.length).fill(null);
  updateHeader(4, "Round 4 — Funny Reaction", "Guess your partner's funny reaction for all 5!");
  qs.forEach((item, idx) => {
    const box = el("div", "box");
    box.appendChild(el("label", "", `${idx + 1}. ${item.q}`));
    const og = el("div", "options-grid");
    item.opts.forEach(opt => {
      const b = el("button", "opt-btn", opt); b.type = "button";
      b.addEventListener("click", () => {
        app.r4Guess[idx] = opt;
        og.querySelectorAll(".opt-btn").forEach(x => x.classList.remove("selected"));
        b.classList.add("selected");
      });
      og.appendChild(b);
    });
    box.appendChild(og);
    body.appendChild(box);
  });
  addBtn(body, "Submit My 5 Guesses ♥", async () => {
    if (app.r4Guess.some(v => !v)) return setErr("Guess all 5 scenarios.");
    try { handleState(await api(`/api/room/${app.code}/r4/guess/`, "POST", { guesses: app.r4Guess })); }
    catch (e) { setErr(e.message); }
  });
}

function renderR5Pick(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const pool = st.r5_pool || [];
  updateHeader(5, "Round 5 — Understand My Heart", "Pick 5 unseen emotional questions (never repeats!).");
  const bar = el("div", "picker-bar");
  bar.appendChild(el("span", "", `Selected: ${app.r5SelIds.length} / 5`));
  const autoBtn = el("button", "mini-btn", "Auto-Pick 5"); autoBtn.type = "button";
  autoBtn.addEventListener("click", () => {
    app.r5SelIds = [...pool].sort(() => Math.random() - 0.5).slice(0, 5).map(x => x.id);
    renderR5Pick(st);
  });
  bar.appendChild(autoBtn);
  body.appendChild(bar);

  const list = el("div", "pick-list");
  pool.forEach(item => {
    const isSel = app.r5SelIds.includes(item.id);
    const b = el("button", "pick-item" + (isSel ? " selected" : "")); b.type = "button";
    b.append(el("span", "pick-q", item.q), el("span", "pick-check", isSel ? "✓" : ""));
    b.addEventListener("click", () => {
      if (isSel) app.r5SelIds = app.r5SelIds.filter(x => x !== item.id);
      else if (app.r5SelIds.length < 5) app.r5SelIds.push(item.id);
      else return setErr("Already picked 5 questions.");
      renderR5Pick(st);
    });
    list.appendChild(b);
  });
  body.appendChild(list);

  addBtn(body, "Start Final Round ♥", async () => {
    if (app.r5SelIds.length !== 5) return setErr("Pick 5 emotional questions.");
    try {
      const nextSt = await api(`/api/room/${app.code}/r5/pick/`, "POST", { question_ids: app.r5SelIds });
      app.r5SelIds = [];
      handleState(nextSt);
    } catch (e) { setErr(e.message); }
  });
}

function renderR5Own(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const qs = st.r5_questions || [];
  app.r5OwnAns = Array(qs.length).fill(null);
  updateHeader(5, "Round 5 — Understand My Heart", "Pick your own true emotional answers & write a short love note.");
  qs.forEach((item, idx) => {
    const box = el("div", "box");
    box.appendChild(el("label", "", `${idx + 1}. ${item.q}`));
    const og = el("div", "options-grid");
    item.opts.forEach(opt => {
      const b = el("button", "opt-btn", opt); b.type = "button";
      b.addEventListener("click", () => {
        app.r5OwnAns[idx] = opt;
        og.querySelectorAll(".opt-btn").forEach(x => x.classList.remove("selected"));
        b.classList.add("selected");
      });
      og.appendChild(b);
    });
    box.appendChild(og);
    body.appendChild(box);
  });
  const noteBox = el("div", "box");
  noteBox.appendChild(el("label", "", "Personal Love Note (optional)"));
  const noteInp = el("input"); noteInp.type = "text"; noteInp.placeholder = "Write a sweet 1-line note...";
  noteBox.appendChild(noteInp);
  body.appendChild(noteBox);

  addBtn(body, "Save My Heart Answers ♥", async () => {
    if (app.r5OwnAns.some(v => !v)) return setErr("Answer all 5 questions.");
    try { handleState(await api(`/api/room/${app.code}/r5/own/`, "POST", { answers: app.r5OwnAns, note: noteInp.value.trim() })); }
    catch (e) { setErr(e.message); }
  });
}

function renderR5Guess(st) {
  showCard("screen-game");
  const body = document.getElementById("game-body");
  body.innerHTML = "";
  const qs = st.r5_questions || [];
  app.r5Guess = Array(qs.length).fill(null);
  updateHeader(5, "Round 5 — Understand My Heart", "Guess your partner's emotional answers (mutual match = +4 pts!).");
  qs.forEach((item, idx) => {
    const box = el("div", "box");
    box.appendChild(el("label", "", `${idx + 1}. ${item.q}`));
    const og = el("div", "options-grid");
    item.opts.forEach(opt => {
      const b = el("button", "opt-btn", opt); b.type = "button";
      b.addEventListener("click", () => {
        app.r5Guess[idx] = opt;
        og.querySelectorAll(".opt-btn").forEach(x => x.classList.remove("selected"));
        b.classList.add("selected");
      });
      og.appendChild(b);
    });
    box.appendChild(og);
    body.appendChild(box);
  });
  addBtn(body, "Finish Game ♥", async () => {
    if (app.r5Guess.some(v => !v)) return setErr("Guess all 5 questions.");
    try { handleState(await api(`/api/room/${app.code}/r5/guess/`, "POST", { guesses: app.r5Guess })); }
    catch (e) { setErr(e.message); }
  });
}

function renderRingBoxStage(winnerName) {
  const stage = document.getElementById("ring-stage");
  stage.innerHTML = `
    <div class="sparkles" aria-hidden="true">
      <span class="spark" style="left:14%;top:22%;animation-delay:0.8s;">✨</span>
      <span class="spark" style="left:82%;top:20%;animation-delay:1.1s;">✨</span>
      <span class="spark" style="left:20%;top:72%;animation-delay:1.4s;">♥</span>
      <span class="spark" style="left:78%;top:70%;animation-delay:1.7s;">♥</span>
      <span class="spark" style="left:50%;top:10%;animation-delay:1.0s;">💫</span>
    </div>
    <div class="box-scene">
      <div class="box-lid"></div>
      <div class="box-interior"><div class="box-cushion"></div></div>
      <div class="ring-holder">
        <svg class="ring-svg" viewBox="0 0 78 90" aria-hidden="true">
          <circle cx="39" cy="56" r="21" fill="none" stroke="#d4af37" stroke-width="7"/>
          <circle cx="39" cy="56" r="21" fill="none" stroke="#fff3b0" stroke-width="2" stroke-dasharray="5 4"/>
          <polygon points="39,12 53,27 39,38 25,27" fill="#a8e6ff" stroke="#591228" stroke-width="2"/>
          <polygon points="39,12 46,27 39,38 32,27" fill="#e6f9ff"/>
        </svg>
      </div>
      <div class="box-front"><div class="box-clasp"></div></div>
    </div>
    <div class="banner-text">Presenting the Ring to ${winnerName} ♥</div>
  `;
}

function renderRingReveal(st) {
  showCard("screen-ring");
  const winners = st.ring_winners.join(" & ");
  const myName = st.role === "p1" ? st.p1_name : st.p2_name;
  document.getElementById("ring-title").textContent = `${winners} Found the Ring! 💍`;

  clearInterval(app.ringTimer);
  if (st.i_found_ring) {
    document.getElementById("ring-sub").textContent = `The velvet box opens and presents the ring to ${myName}!`;
    document.getElementById("ring-timer").classList.remove("hidden");
    document.getElementById("ring-finder-btns").classList.remove("hidden");
    document.getElementById("ring-other-btns").classList.add("hidden");
    renderRingBoxStage(myName);

    app.ringSeconds = 30;
    document.getElementById("ring-timer").textContent = `Final Result in ${app.ringSeconds}s`;
    app.ringTimer = setInterval(async () => {
      app.ringSeconds--;
      document.getElementById("ring-timer").textContent = `Final Result in ${app.ringSeconds}s`;
      if (app.ringSeconds <= 0) {
        clearInterval(app.ringTimer);
        await goShowResults();
      }
    }, 1000);
  } else {
    document.getElementById("ring-sub").textContent = `${winners} won the ring in Round 3. Tap Show Result whenever you're ready!`;
    document.getElementById("ring-timer").classList.add("hidden");
    document.getElementById("ring-finder-btns").classList.add("hidden");
    document.getElementById("ring-other-btns").classList.remove("hidden");
    document.getElementById("ring-stage").innerHTML = `
      <div style="margin:auto;text-align:center;">
        <div style="font-size:2.6rem;margin-bottom:8px;">💌</div>
        <div style="font-family:'Playfair Display',serif;font-weight:700;color:var(--burgundy);font-size:1.15rem;">Ring Winner: ${winners}</div>
      </div>`;
    startPolling();
  }
}

async function goShowResults() {
  clearInterval(app.ringTimer);
  try { handleState(await api(`/api/room/${app.code}/show-results/`, "POST", {})); }
  catch (e) {}
}

document.getElementById("btn-ring-replay").addEventListener("click", () => {
  if (!app.state) return;
  const myName = app.state.role === "p1" ? app.state.p1_name : app.state.p2_name;
  renderRingBoxStage(myName);
});
document.getElementById("btn-show-results").addEventListener("click", goShowResults);
document.getElementById("btn-show-results-other").addEventListener("click", goShowResults);

function renderResults(st) {
  clearInterval(app.ringTimer);
  showCard("screen-results");
  const s = st.scores;
  let msg = "More opportunities to learn about each other!";
  if (s.total >= 90) msg = "Strong compatibility in this game. You two know each other deeply!";
  else if (s.total >= 60) msg = "A lovely connection filled with warmth and understanding.";
  else if (s.total >= 50) msg = "A fun connection with more to discover together.";

  document.getElementById("res-cat").textContent = s.category;
  document.getElementById("res-total").textContent = s.total;
  document.getElementById("res-players").textContent = `${st.p1_name} ♥ ${st.p2_name}`;
  document.getElementById("res-msg").textContent = msg;
  document.getElementById("res-breakdown").innerHTML = `
    <div class="breakdown-row"><span>Round 1 — Know Me</span><strong>${s.r1} / 30</strong></div>
    <div class="breakdown-row"><span>Round 2 — Perfect Match</span><strong>${s.r2} / 20</strong></div>
    <div class="breakdown-row"><span>Round 3 — Find My Ring</span><strong>${s.r3} / 15</strong></div>
    <div class="breakdown-row"><span>Round 4 — Funny Reaction</span><strong>${s.r4} / 15</strong></div>
    <div class="breakdown-row"><span>Round 5 — Understand My Heart</span><strong>${s.r5} / 20</strong></div>
  `;
  document.getElementById("res-notes").innerHTML = `
    <strong style="color:var(--burgundy);">💌 Personal Love Notes</strong>
    <div class="note-quote"><strong>${st.p1_name}:</strong> "${st.notes.p1}"</div>
    <div class="note-quote"><strong>${st.p2_name}:</strong> "${st.notes.p2}"</div>
  `;
  startPolling();
}

document.getElementById("btn-replay").addEventListener("click", async () => {
  try {
    app.lastRenderKey = "";
    handleState(await api(`/api/room/${app.code}/replay/`, "POST", {}));
  } catch (e) {}
});

function spawnHearts() {
  const bg = document.getElementById("hearts-bg");
  setInterval(() => {
    const h = document.createElement("span");
    h.className = "floating-heart";
    h.textContent = "♥";
    h.style.left = Math.random() * 100 + "vw";
    h.style.fontSize = (14 + Math.random() * 18) + "px";
    h.style.animationDuration = (6 + Math.random() * 6) + "s";
    bg.appendChild(h);
    setTimeout(() => h.remove(), 12000);
  }, 650);
}

spawnHearts();

// ====== ROMANTIC BACKGROUND MUSIC ======
const bgMusic = {
  ctx: null,
  timer: null,
  playing: false,
  userMuted: false,
  step: 0,
  notes: [
    523.25, 659.25, 783.99, 987.77,
    440.00, 523.25, 659.25, 783.99,
    349.23, 440.00, 523.25, 659.25,
    392.00, 493.88, 587.33, 659.25
  ]
};

function playSoftNote(freq) {
  if (!bgMusic.ctx || !bgMusic.playing) return;
  const now = bgMusic.ctx.currentTime;
  const osc = bgMusic.ctx.createOscillator();
  const gain = bgMusic.ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.055, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
  osc.connect(gain);
  gain.connect(bgMusic.ctx.destination);
  osc.start(now);
  osc.stop(now + 1.4);
}

function updateMusicBtn() {
  const btn = document.getElementById("btn-music");
  if (!btn) return;
  btn.classList.toggle("playing", bgMusic.playing);
  btn.setAttribute("aria-pressed", bgMusic.playing ? "true" : "false");
  btn.textContent = bgMusic.playing ? "?? Music: On" : "?? Music: Off";
}

function startBgMusic() {
  if (bgMusic.playing) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  if (!bgMusic.ctx) bgMusic.ctx = new AudioCtx();
  if (bgMusic.ctx.state === "suspended") bgMusic.ctx.resume();
  bgMusic.playing = true;
  updateMusicBtn();
  playSoftNote(bgMusic.notes[bgMusic.step % bgMusic.notes.length]);
  bgMusic.step++;
  if (bgMusic.timer) clearInterval(bgMusic.timer);
  bgMusic.timer = setInterval(() => {
    playSoftNote(bgMusic.notes[bgMusic.step % bgMusic.notes.length]);
    bgMusic.step++;
  }, 680);
}

function stopBgMusic() {
  bgMusic.playing = false;
  if (bgMusic.timer) {
    clearInterval(bgMusic.timer);
    bgMusic.timer = null;
  }
  updateMusicBtn();
}

document.addEventListener("DOMContentLoaded", () => {
  const btn = document.getElementById("btn-music");
  if (btn) {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (bgMusic.playing) {
        bgMusic.userMuted = true;
        stopBgMusic();
      } else {
        bgMusic.userMuted = false;
        startBgMusic();
      }
    });
  }
  document.addEventListener("pointerdown", () => {
    if (!bgMusic.playing && !bgMusic.userMuted) startBgMusic();
  }, { once: true });
});
