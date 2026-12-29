// Pixel Weather — pets.
// Each pet is an <img> laid over the canvas, so animated GIF sprites from the
// community sprite repository play natively. The scene loop drives them through
// PW_PETS.tick / render, and they read the landscape and weather through
// window.PW_SCENE. Catalogue sprites load at runtime from raw.githubusercontent.com;
// the built-in AI mascots (mascots.js) are drawn locally and need no network.
//
// Pets act on the weather and the biome: they shelter from storms under the cabin,
// tent or a tree, seek cactus shade in desert heat, jump in puddles after rain, slide
// on icy ones, wade at the shore on hot coastal days, lean into strong wind, and
// dress for it all with accessories from accessories.js.
//
// Fight mode (battle.js): with two or more pets they battle with HP bars, character
// pets with moves from their types, AI mascots with weapons.
(function () {
    "use strict";

    const layer = document.getElementById("pets");
    const SH = window.PW_SHARED;
    const MASCOTS = window.PW_MASCOTS;
    const GEAR = window.PW_GEAR;
    const BATTLE = window.PW_BATTLE;
    const rand = (a, b) => a + Math.random() * (b - a);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const cap = (s) => s.replace(/(^|-)([a-z])/g, (_, d, c) => (d ? " " : "") + c.toUpperCase());

    let pets = [];
    let cfg = { enabled: false, list: [], altColors: false, size: 1, fight: false, respawn: 15, lang: "english" };
    let cfgKey = "";
    let lastH = 0;
    let engine = null; // the fight engine, made on first use
    let fx = null; // canvas for projectiles and hit effects
    let fxCtx = null;
    let fighting = false;
    let hud = null; // fight overlay: letterbox, banner, flash, countdown with a skip button
    const floatEls = new Map(); // engine float id -> element

    function scene() {
        return window.PW_SCENE;
    }

    function configure(c) {
        cfg = {
            enabled: !!c.enabled, list: c.list || [], altColors: !!c.altColors, size: c.size || 1, fight: !!c.fight,
            respawn: Number.isFinite(c.respawnSeconds) ? c.respawnSeconds : 15,
            lang: c.fightLanguage || "english",
        };
        if (engine) engine.configure({ respawn: cfg.respawn, lang: cfg.lang });
        if (!cfg.fight) stopFight();
        const key = JSON.stringify([cfg.enabled, cfg.list.map((p) => p.localSrc || p.mascot || p.id), cfg.altColors, cfg.size]);
        if (key === cfgKey) return;
        cfgKey = key;
        rebuild();
    }

    function rebuild() {
        stopFight();
        for (const p of pets) removePet(p);
        pets = [];
        if (!cfg.enabled || !scene()) return;
        const { W } = scene().size();
        const n = Math.min(6, cfg.list.length);
        cfg.list.slice(0, 6).forEach((m, i) => pets.push(makePet(m, W * (0.12 + (0.76 * (i + 0.5)) / n), i)));
    }

    function removePet(p) {
        p.el.remove();
        p.bubble.remove();
        p.hp.remove();
        for (const g of Object.values(p.gear)) g.remove();
    }

    function makePet(m, x, idx) {
        const el = document.createElement("img");
        el.className = "pet";
        el.alt = cap(m.name);
        el.title = `${cap(m.name)}: click to play, drag to move`;
        el.draggable = false;
        const bubble = document.createElement("div");
        bubble.className = "pet-bubble";
        const hp = document.createElement("div");
        hp.className = "pet-hp";
        const lag = document.createElement("div");
        lag.className = "pet-hp-lag";
        hp.appendChild(lag);
        const fillEl = document.createElement("div");
        fillEl.className = "pet-hp-fill";
        hp.appendChild(fillEl);
        const p = {
            m, el, bubble, hp, idx, x, dir: Math.random() < 0.5 ? -1 : 1, speed: rand(5, 9),
            state: "idle", timer: rand(0.5, 2.5), lift: 0, vl: 0, nw: 0, nh: 0, w: 0, h: 0,
            held: false, awake: 0, say: "", sayT: 0, dead: false, shiver: 0, greetCd: rand(2, 6),
            gear: {}, wear: null, wearT: 0, color: idx, goal: null, think: rand(0.5, 2),
            boxes: null, float: false, hops: 0, slideT: 0, splashOnLand: false,
        };
        // Built-in mascots: two frames drawn at the scene's pixel size, swapped while moving.
        if (m.mascot && MASCOTS) {
            const { PS } = scene().size();
            p.frames = MASCOTS.toDataUrls(m.mascot, Math.max(2, PS));
            p.float = !!(MASCOTS.MASCOTS[m.mascot] || {}).float;
            p.frame = 0;
            p.frameT = 0;
        }
        const urls = p.frames && p.frames.length ? [p.frames[0]] : m.localSrc ? [m.localSrc] : SH.petSpriteUrls(m.id, cfg.altColors);
        let ui = 0;
        let measured = false;
        el.onerror = () => {
            ui++;
            if (ui < urls.length) el.src = urls[ui];
            else { p.dead = true; removePet(p); }
        };
        el.onload = () => {
            p.nw = el.naturalWidth;
            p.nh = el.naturalHeight;
            sizePet(p);
            if (!measured) {
                measured = true;
                measurePet(p, p.frames && p.frames.length ? p.frames : [el.currentSrc || el.src]);
            }
        };
        el.src = urls[0];
        layer.append(el, bubble, hp);
        attachDrag(p);
        return p;
    }

    /**
     * Find where the sprite really is inside its image: its opaque box and the top of
     * its head. Sprites have transparent margins, so without this a pet would float
     * above the ground and its hat would hang in the air.
     */
    function measurePet(p, srcs) {
        Promise.all(srcs.map(measureImage)).then((boxes) => {
            if (boxes.every(Boolean)) p.boxes = boxes;
        });
    }

    function measureImage(src) {
        return new Promise((resolve) => {
            const img = new Image();
            if (!/^data:/.test(src)) img.crossOrigin = "anonymous";
            img.onload = () => {
                try {
                    const c = document.createElement("canvas");
                    c.width = img.naturalWidth;
                    c.height = img.naturalHeight;
                    const g = c.getContext("2d");
                    g.drawImage(img, 0, 0);
                    resolve(opaqueBox(g.getImageData(0, 0, c.width, c.height)));
                } catch (e) {
                    resolve(null); // a tainted canvas: fall back to the default box
                }
            };
            img.onerror = () => resolve(null);
            img.src = src;
        });
    }

    function opaqueBox(img) {
        const { width: w, height: h, data } = img;
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                if (data[(y * w + x) * 4 + 3] > 60) {
                    if (x < x0) x0 = x;
                    if (x > x1) x1 = x;
                    if (y < y0) y0 = y;
                    if (y > y1) y1 = y;
                }
            }
        }
        if (x1 < 0) return null;
        // The head: the opaque columns in the top fifth of the sprite.
        const band = y0 + Math.max(2, Math.round((y1 - y0) * 0.2));
        let hx0 = w, hx1 = -1;
        for (let y = y0; y <= band; y++) {
            for (let x = x0; x <= x1; x++) {
                if (data[(y * w + x) * 4 + 3] > 60) {
                    if (x < hx0) hx0 = x;
                    if (x > hx1) hx1 = x;
                }
            }
        }
        return { x0, y0, x1, y1, hx0, hx1, w, h };
    }

    /** The current frame's box, or a typical one while the measurement is pending. */
    function boxOf(p) {
        if (p.boxes) return p.boxes[p.frames ? p.frame || 0 : 0] || p.boxes[0];
        const w = p.nw, h = p.nh;
        return { x0: w * 0.25, y0: h * 0.35, x1: w * 0.75, y1: h - 1, hx0: w * 0.35, hx1: w * 0.65, w, h };
    }

    /**
     * Gear sizes that hold still across frames. Effects drawn into a frame (sparks,
     * lightning, a raised arm) make its box bigger, so sizes come from the smallest box
     * over all frames, and the head's centre and top from the frame with the narrowest
     * head. Without this, hats and scarves grow and shrink as the frames swap.
     */
    function steadyBox(p) {
        if (!p.boxes) return null;
        if (p.steady && p.steady.of === p.boxes) return p.steady;
        const bs = p.boxes;
        const head = bs.reduce((m, b) => (b.hx1 - b.hx0 < m.hx1 - m.hx0 ? b : m), bs[0]);
        const body = bs.reduce((m, b) => (b.x1 - b.x0 < m.x1 - m.x0 ? b : m), bs[0]);
        p.steady = {
            of: bs,
            x0: body.x0,
            x1: body.x1,
            bodyH: Math.min(...bs.map((b) => b.y1 + 1 - b.y0)),
            headW: head.hx1 + 1 - head.hx0,
            hx0: head.hx0,
            hx1: head.hx1,
            y0: Math.max(...bs.map((b) => b.y0)),
        };
        return p.steady;
    }

    /** The lowest opaque row over all frames: this row stands on the ground. */
    function footRow(p) {
        if (!p.boxes) return p.nh - 1;
        return Math.max(...p.boxes.map((b) => b.y1));
    }

    /** Whole-number scaling keeps the pixel art crisp; shrink only if it would not fit. */
    function sizePet(p) {
        if (!p.nh) return;
        const { H, PS } = scene().size();
        const maxH = H * PS * 0.45;
        let sc = Math.max(1, Math.round(cfg.size));
        if (cfg.size < 1) sc = cfg.size;
        if (p.nh * sc > maxH) sc = maxH / p.nh;
        p.w = Math.round(p.nw * sc);
        p.h = Math.round(p.nh * sc);
        p.el.style.width = p.w + "px";
        p.el.style.height = p.h + "px";
    }

    function say(p, text, secs) {
        p.say = text;
        p.sayT = secs;
    }

    function jump(p, power) {
        if (p.lift > 0.5) return;
        p.vl = power;
    }

    // ---------- meme pets: a signature move and catchphrases ----------
    // How long each move lasts, in seconds.
    const ACT_LIFE = { spin: 1.5, pop: 1.0, hop: 1.8, cry: 2.2, chomp: 1.2, sideeye: 1.6, chill: 2.5 };

    function memeOf(p) {
        return (p.m.mascot && MASCOTS && (MASCOTS.MASCOTS[p.m.mascot] || {}).meme) || null;
    }

    /** Play the pet's meme move and say one of its lines (rain lines while it rains). */
    function startAct(p, env) {
        const meme = memeOf(p);
        if (!meme) return;
        const life = ACT_LIFE[meme.act] || 1.5;
        p.act = { kind: meme.act, t: 0, life, flipT: 0 };
        const lines = (env && (env.rain || 0) > 0.2 && meme.rain) || meme.quips;
        say(p, lines[Math.floor(Math.random() * lines.length)], Math.max(1.6, life));
        if (p.state === "walk") p.state = "idle";
        p.timer = Math.max(p.timer, life + 0.3); // stay put for the whole move
        if (meme.act === "cry") p.shiver = life;
        if (meme.act === "pop") jump(p, 90);
    }

    function tickAct(p, dt) {
        const a = p.act;
        if (!a) return;
        a.t += dt;
        // Chipi Cat bounces on the spot; Shiba glances one way, then the other.
        if (a.kind === "hop" && p.lift === 0) jump(p, 95);
        if (a.kind === "sideeye") {
            a.flipT -= dt;
            if (a.flipT <= 0) { a.flipT = 0.4; p.dir = -p.dir; }
        }
        if (a.t >= a.life) p.act = null;
    }

    /** Extra horizontal scale and CSS for the move in progress. */
    function actPose(p) {
        const a = p.act;
        if (!a || p.bt) return null;
        if (a.kind === "spin") {
            // Turn about the vertical axis, never quite edge-on so it doesn't vanish.
            const c = Math.cos(a.t * Math.PI * 4);
            return { sx: (c < 0 ? -1 : 1) * Math.max(0.12, Math.abs(c)), extra: "" };
        }
        if (a.kind === "pop") return { sx: 1, extra: ` scale(${(1 + 0.3 * Math.sin((Math.PI * a.t) / a.life)).toFixed(2)})` };
        if (a.kind === "chill") return { sx: 1, extra: ` rotate(${(Math.sin(a.t * 2) * 3).toFixed(1)}deg)` };
        return null;
    }

    function attachDrag(p) {
        let start = null;
        p.el.addEventListener("pointerdown", (e) => {
            if (e.button !== 0) return;
            e.stopPropagation();
            p.el.setPointerCapture(e.pointerId);
            start = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
        });
        p.el.addEventListener("pointermove", (e) => {
            if (!start) return;
            start.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
            if (start.moved < 4) return;
            p.held = true;
            p.goal = null;
            p.el.classList.add("held");
            const { PS } = scene().size();
            p.x = e.clientX / PS;
            const ground = scene().groundAt(p.x) * PS;
            p.lift = Math.max(0, ground - e.clientY - p.h * 0.3);
            p.vl = 0;
        });
        const end = (e) => {
            if (!start) return;
            if (!p.held && start.moved < 4) {
                // A tap: a happy hop. It also wakes a sleeping pet for a while.
                jump(p, 150);
                say(p, "♥", 1.5);
                if (memeOf(p)) startAct(p, scene() && scene().env());
                p.awake = 30;
                if (p.state === "sleep") { p.state = "idle"; p.wearT = 0; }
            }
            p.held = false;
            p.el.classList.remove("held");
            start = null;
            if (e.pointerId != null && p.el.hasPointerCapture(e.pointerId)) p.el.releasePointerCapture(e.pointerId);
        };
        p.el.addEventListener("pointerup", end);
        p.el.addEventListener("pointercancel", end);
    }

    /** Lightning nearby: everyone within range jumps. */
    function startle(xArt) {
        for (const p of pets) {
            if (Math.abs(p.x - xArt) < 40 && !p.held) {
                jump(p, 170);
                say(p, "!", 1.2);
                if (p.state === "sleep") { p.state = "idle"; p.wearT = 0; }
                p.awake = Math.max(p.awake, 10);
            }
        }
    }

    // ---------- weather & biome behaviour ----------

    /** Colder places feel cold sooner: mountains, the far north, and desert nights. */
    function coldThreshold(env) {
        if (env.biome === "alpine" || env.biome === "taiga" || env.biome === "tundra") return 8;
        if (env.biome === "desert" && env.night) return 12;
        return 3;
    }

    function isStormy(env) {
        return env.thunder > 0.3 || (env.hail || 0) > 0.2 || env.rain > 0.8;
    }

    function isHot(env) {
        return env.hot || env.tempC > 27;
    }

    function nearest(list, x) {
        let best = null;
        for (const s of list) if (!best || Math.abs(s.x - x) < Math.abs(best.x - x)) best = s;
        return best;
    }

    /** Pets sharing a spot stand side by side instead of on top of each other. */
    function spread(p, alive) {
        const i = alive.indexOf(p);
        return (i - (alive.length - 1) / 2) * 5;
    }

    /** Pick what to do next from the weather and the biome. Returns a goal or null. */
    function decide(p, env, S, alive) {
        const { W } = S.size();
        const shelters = S.shelters ? S.shelters() : [];
        if (isStormy(env)) {
            // In lightning a tree is the wrong place to stand: use the cabin or tent if there is one.
            const roofs = shelters.filter((s) => s.kind !== "cactus");
            const buildings = roofs.filter((s) => s.kind === "cabin" || s.kind === "tent");
            const roof = nearest(env.thunder > 0.3 && buildings.length ? buildings : roofs, p.x);
            if (roof && Math.abs(roof.x - p.x) < W * 0.6) return { x: roof.x + spread(p, alive), why: "shelter" };
            return null; // nowhere to go: the huddle rule takes over
        }
        if ((env.biome === "desert" || env.biome === "savanna") && !env.night && isHot(env)) {
            // Cactus or tent shade in the desert; the acacias on the savanna.
            const shade = nearest(shelters.filter((s) => s.kind === "cactus" || s.kind === "tent" || (env.biome === "savanna" && s.kind === "tree")), p.x);
            if (shade) return { x: shade.x + 2 + spread(p, alive) * 0.6, why: "shade" };
        }
        if (!env.night) {
            const puddles = S.puddles ? S.puddles() : [];
            if (puddles.length && env.rain < 0.8 && Math.random() < 0.35) {
                const pd = puddles[Math.floor(Math.random() * puddles.length)];
                return { x: pd.x, why: pd.icy ? "ice" : "puddle" };
            }
            if (env.shoreX != null && !p.float && Math.random() < (isHot(env) ? 0.55 : 0.15)) {
                return { x: env.shoreX - rand(1, 4), why: isHot(env) ? "wade" : "sea", stay: rand(3, 6) };
            }
        }
        return null;
    }

    /** What happens once a pet reaches its goal. Returns false when the goal is done. */
    function atGoal(p, env, dt) {
        const g = p.goal;
        g.t = (g.t || 0) + dt;
        if (g.why === "shelter") {
            if (!isStormy(env)) return false;
            if (p.sayT <= 0 && Math.random() < dt * 0.15) say(p, "…", 1.5);
            return true;
        }
        if (g.why === "shade") {
            if (env.night || !isHot(env)) return false;
            if (p.sayT <= 0 && Math.random() < dt * 0.2) say(p, "💦", 1.6);
            return true;
        }
        if (g.why === "puddle" || g.why === "wade") {
            if (p.lift === 0 && p.vl === 0) {
                if (p.hops >= (g.why === "wade" ? 5 : 3)) { p.hops = 0; return false; }
                p.hops++;
                jump(p, rand(90, 125));
                p.splashOnLand = true;
                if (p.hops === 1) say(p, g.why === "wade" ? "♪" : "!", 1.2);
            }
            return true;
        }
        if (g.why === "ice") {
            p.slideT = 0.5;
            p.x += p.dir * 18 * dt;
            if (p.sayT <= 0) say(p, "!", 0.9);
            return g.t < 0.8;
        }
        if (g.why === "sea") {
            p.dir = 1; // look out to sea
            return g.t < g.stay;
        }
        return false;
    }

    let auroraHopCd = 8;
    let rainbowCd = 4;

    function tick(dt) {
        if (!pets.length || !scene()) return;
        const S = scene();
        const { W } = S.size();
        const env = S.env();
        const targets = S.targets ? S.targets() : [];
        const alive = pets.filter((p) => !p.dead && p.nw);
        const wind = env.wind || 0;
        const windy = Math.abs(wind) > 25;

        // Party mode beats fight mode: nobody fights on the dance floor.
        const party = S.party ? S.party() : null;
        if (party && party.on) {
            fighting = false;
            if (engine && alive.some((p) => p.bt)) stopFight();
            partyTick(dt, alive, party, S, env);
            return;
        }

        fighting = !!(cfg.fight && BATTLE && alive.length >= 2);
        if (fighting) {
            fightTick(dt, alive, env, S);
            return;
        }
        if (engine && alive.some((p) => p.bt)) stopFight();

        // Hop together in awe during an aurora.
        if ((env.aurora || 0) > 0.3 && !env.rain) {
            auroraHopCd -= dt;
            if (auroraHopCd <= 0) {
                auroraHopCd = rand(9, 16);
                for (const p of alive) {
                    if (!p.held && p.state !== "sleep") {
                        jump(p, rand(95, 130));
                        say(p, "✨", 1.8);
                    }
                }
            }
        }

        // A rainbow: stop and look.
        if ((env.rainbow || 0) > 0.3) {
            rainbowCd -= dt;
            if (rainbowCd <= 0) {
                rainbowCd = rand(10, 18);
                for (const p of alive) {
                    if (!p.held && p.state !== "sleep" && Math.random() < 0.7) {
                        p.state = "idle";
                        p.timer = rand(2, 4);
                        jump(p, rand(80, 110));
                        say(p, "🌈", 2);
                    }
                }
            }
        }

        // Pet-to-pet greetings & huddling in storms/cold.
        const huddle = env.thunder > 0.3 || (env.snow > 0.35 && (env.tempC == null || env.tempC < 1));
        for (let i = 0; i < alive.length; i++) {
            const a = alive[i];
            a.greetCd = Math.max(0, a.greetCd - dt);
            if (a.held || a.state === "sleep") continue;
            for (let j = i + 1; j < alive.length; j++) {
                const b = alive[j];
                if (b.held || b.state === "sleep") continue;
                const d = b.x - a.x;
                if (Math.abs(d) < 12 && a.greetCd <= 0 && b.greetCd <= 0) {
                    a.greetCd = rand(12, 24);
                    b.greetCd = rand(12, 24);
                    const glyph = Math.random() < 0.5 ? "♥" : "♪";
                    say(a, glyph, 1.4);
                    say(b, glyph, 1.4);
                    jump(a, 85);
                    jump(b, 85);
                }
            }
        }

        const anchorX = alive.length > 1 ? alive.reduce((s, p) => s + p.x, 0) / alive.length : null;
        const icy = (S.puddles ? S.puddles() : []).filter((pd) => pd.icy);

        for (const p of alive) {
            p.sayT = Math.max(0, p.sayT - dt);
            p.awake = Math.max(0, p.awake - dt);
            p.wearT -= dt;
            if (p.wearT <= 0 || !p.wear) {
                p.wearT = 0.5;
                p.wear = GEAR ? GEAR.choose(env, { sleeping: p.state === "sleep", float: p.float, coldAt: coldThreshold(env) }) : null;
            }
            if (p.held) continue;
            tickAct(p, dt);

            // Falling / hopping (lift is in CSS px above the ground).
            if (p.lift > 0 || p.vl > 0) {
                p.vl -= 420 * dt;
                p.lift = Math.max(0, p.lift + p.vl * dt);
                if (p.lift === 0) {
                    if (p.vl < -200 || p.splashOnLand) S.splash(p.x); // puddles, snow, leaves
                    p.splashOnLand = false;
                    p.vl = 0;
                }
            }

            // Night: nap, unless recently woken up or chasing a firefly. City lights
            // keep pets up later.
            const hasFirefly = targets.some((t) => t.kind === "firefly" && Math.abs(t.x - p.x) < 22);
            const sleepy = env.biome === "city" ? 0.1 : 0.25;
            if (env.night && !hasFirefly && p.awake <= 0 && p.state !== "sleep" && !p.goal && Math.random() < dt * sleepy) {
                p.state = "sleep";
                p.wearT = 0;
            }
            if (!env.night && p.state === "sleep") { p.state = "idle"; p.wearT = 0; }
            if (p.state === "sleep") {
                if (p.sayT <= 0) say(p, "z z", 2.5);
                continue;
            }

            // Strong wind pushes everyone downwind; floaters most of all.
            if (windy) {
                const sheltered = p.goal && p.goal.why === "shelter" && p.goal.arrived;
                const push = (Math.abs(wind) - 25) * 0.05 * (p.float ? 2.2 : 1) * (sheltered ? 0.2 : 1);
                p.x += Math.sign(wind) * push * dt;
                if (Math.abs(wind) > 45 && p.sayT <= 0 && Math.random() < dt * 0.2) say(p, "!", 1);
            }

            // Re-think now and then.
            p.think -= dt;
            if (p.think <= 0) {
                p.think = rand(2, 4);
                if (!p.goal) p.goal = decide(p, env, S, alive);
            }

            const fog = (env.fog || 0) > 0.5;
            const hurry = env.rain > 0.3 || env.thunder > 0.3 || (env.hail || 0) > 0.2 ? 1.8 : 1;
            const slow = (env.snow > 0.3 || env.hot ? 0.65 : 1) * (fog ? 0.75 : 1);
            const brisk = env.biome === "city" ? 1.15 : 1;
            const headwind = windy && p.dir === -Math.sign(wind) ? 0.65 : 1;
            const pace = p.speed * hurry * slow * brisk * headwind;
            p.timer -= dt;

            // Check nearby chase target (firefly, leaf, petal).
            let chaseX = null;
            if (targets.length && !p.goal) {
                let bestD = 22;
                for (const t of targets) {
                    const dx = Math.abs(t.x - p.x);
                    if (dx < bestD) { bestD = dx; chaseX = t.x; }
                }
            }

            if (p.goal) {
                const dx = p.goal.x - p.x;
                if (Math.abs(dx) > 1.5 && !p.goal.arrived) {
                    p.dir = dx > 0 ? 1 : -1;
                    p.state = "walk";
                    p.x += p.dir * pace * 1.2 * dt;
                } else {
                    p.goal.arrived = true;
                    p.state = "idle";
                    if (!atGoal(p, env, dt)) { p.goal = null; p.timer = rand(1, 3); }
                }
            } else if (chaseX != null && Math.abs(chaseX - p.x) > 2) {
                p.dir = chaseX > p.x ? 1 : -1;
                p.x += p.dir * p.speed * 1.45 * dt;
                if (Math.abs(chaseX - p.x) < 6 && Math.random() < dt * 1.2) {
                    jump(p, 95);
                    if (p.sayT <= 0) say(p, "!", 0.9);
                }
            } else if (huddle && anchorX != null && Math.abs(anchorX - p.x) > 10) {
                p.dir = anchorX > p.x ? 1 : -1;
                p.x += p.dir * p.speed * 1.15 * dt;
            } else if (p.state === "idle") {
                if (p.timer <= 0) {
                    p.state = "walk";
                    p.timer = rand(2, 6);
                    if (env.propX != null && Math.random() < 0.3) {
                        p.dir = env.propX > p.x ? 1 : -1;
                    } else if (Math.random() < 0.5) {
                        p.dir = -p.dir;
                    }
                }
                // Shiver in the cold, catch snowflakes, wonder about the fog.
                if (env.snow > 0.3 && Math.random() < dt * 0.4) p.shiver = 0.6;
                if (env.snow > 0.3 && Math.random() < dt * 0.15) { jump(p, 70); say(p, "*", 0.8); }
                if (fog && p.sayT <= 0 && Math.random() < dt * 0.08) say(p, "?", 1.2);
                // Memes do their thing now and then; Banana Cat cries more in the rain.
                const meme = memeOf(p);
                if (meme && !p.act && p.sayT <= 0) {
                    const rate = meme.act === "cry" && env.rain > 0.2 ? 0.2 : 0.07;
                    if (Math.random() < dt * rate) startAct(p, env);
                }
            } else if (p.state === "walk") {
                // Icy puddles send walkers sliding.
                const onIce = icy.some((pd) => Math.abs(pd.x - p.x) < pd.w / 2 + 1);
                if (onIce && p.lift === 0 && !p.float) {
                    if (p.slideT <= 0 && p.sayT <= 0) say(p, "!", 0.8);
                    p.slideT = 0.6;
                }
                const slide = p.slideT > 0 ? 2.4 : 1;
                p.x += p.dir * pace * slide * dt;
                if (Math.random() < dt * 0.25) jump(p, rand(70, 110)); // an occasional bounce
                if (env.snowCover > 0.1) S.clearSnow(p.x, 1.5); // leaves a path in the snow
                if (p.timer <= 0) { p.state = "idle"; p.timer = rand(1, 4); }
            }
            p.slideT = Math.max(0, p.slideT - dt);

            // Walkers stay on the sand at the coast; floaters may hover over the sea.
            const right = env.shoreX != null && !p.float ? env.shoreX : W - 3;
            if (p.x < 3) { p.x = 3; p.dir = 1; }
            if (p.x > right) { p.x = right; if (!p.goal) p.dir = -1; }
            p.shiver = Math.max(0, p.shiver - dt);
            animate(p, dt);
        }
    }

    // ---------- party mode ----------
    let partyLastBeat = -1;

    /** Everyone gathers under the disco ball and dances on the beat. */
    function partyTick(dt, alive, party, S, env) {
        const { W } = S.size();
        const newBeat = party.beat !== partyLastBeat;
        partyLastBeat = party.beat;
        const gap = Math.min(16, W / (alive.length + 1));
        alive.forEach((p, i) => {
            p.sayT = Math.max(0, p.sayT - dt);
            p.awake = Math.max(p.awake, 5); // nobody sleeps through a party
            if (p.state === "sleep") { p.state = "idle"; p.wearT = 0; }
            p.wearT -= dt;
            if (p.wearT <= 0 || !p.wear) {
                p.wearT = 0.5;
                p.wear = GEAR ? GEAR.choose(env, { sleeping: false, float: p.float, coldAt: coldThreshold(env) }) : null;
            }
            if (p.held) return;
            tickAct(p, dt);
            if (p.lift > 0 || p.vl > 0) {
                p.vl -= 420 * dt;
                p.lift = Math.max(0, p.lift + p.vl * dt);
                if (p.lift === 0) p.vl = 0;
            }
            // Side by side on the dance floor under the ball.
            const spot = W / 2 + (i - (alive.length - 1) / 2) * gap;
            const d = spot - p.x;
            if (Math.abs(d) > 1.5) {
                p.state = "walk";
                p.dir = d > 0 ? 1 : -1;
                p.x += p.dir * Math.min(Math.abs(d), p.speed * 2.2 * dt);
            } else {
                p.state = "idle";
                if (newBeat && !party.still) {
                    // A hop on every beat (every other beat when motion is reduced), a turn
                    // every two, and now and then a meme's own move or a note.
                    if (!party.calm || party.beat % 2 === 0) jump(p, party.calm ? 70 : 92 + (i % 2) * 8);
                    if (party.beat % 2 === 0) p.dir = (party.beat / 2 + i) % 2 ? 1 : -1;
                    if (party.beat % 8 === (i * 3) % 8) {
                        if (memeOf(p)) startAct(p, env);
                        else say(p, i % 2 ? "♪" : "♫", 1.2);
                    }
                }
            }
            p.shiver = Math.max(0, p.shiver - dt);
            animate(p, dt);
        });
    }

    // ---------- fight mode ----------

    function stopFight() {
        if (engine) engine.reset(pets);
        for (const p of pets) p.bt = null;
        fighting = false;
        if (fxCtx) fxCtx.clearRect(0, 0, fx.width, fx.height);
        setShake("");
        for (const el of floatEls.values()) el.remove();
        floatEls.clear();
        if (hud) hud.root.style.display = "none";
    }

    /** Camera shake moves the whole scene, not just the pets. */
    function setShake(t) {
        layer.style.transform = t;
        const canvas = document.getElementById("scene");
        if (canvas) canvas.style.transform = t;
    }

    /** The fight overlay, made on first use. Bars and flash sit under the pets. */
    function ensureHud() {
        if (hud) return hud;
        const mk = (cls, parent) => {
            const el = document.createElement("div");
            el.className = cls;
            (parent || layer).appendChild(el);
            return el;
        };
        const root = document.createElement("div");
        root.className = "fight-hud";
        layer.prepend(root);
        hud = {
            root,
            barTop: mk("fight-bar top", root),
            barBottom: mk("fight-bar bottom", root),
            flash: mk("fight-flash", root),
            banner: mk("fight-banner", root),
            wait: mk("fight-wait", root),
        };
        hud.bannerText = mk("fight-banner-text", hud.banner);
        hud.bannerSub = mk("fight-banner-sub", hud.banner);
        hud.waitText = document.createElement("span");
        hud.wait.appendChild(hud.waitText);
        hud.skip = document.createElement("button");
        hud.skip.className = "fight-skip";
        hud.skip.type = "button";
        hud.skipLang = "";
        hud.skip.addEventListener("click", (e) => {
            e.stopPropagation();
            if (engine) engine.skip();
        });
        hud.skip.addEventListener("pointerdown", (e) => e.stopPropagation());
        hud.wait.appendChild(hud.skip);
        // Language switch: opens the same picker as the view menu's "Fight Language…".
        hud.lang = document.createElement("button");
        hud.lang.className = "fight-lang";
        hud.lang.type = "button";
        hud.lang.textContent = "अ/A";
        hud.lang.title = "Fight language";
        hud.lang.addEventListener("click", (e) => {
            e.stopPropagation();
            const S = scene();
            if (S && S.post) S.post({ type: "fightLanguage" });
        });
        hud.lang.addEventListener("pointerdown", (e) => e.stopPropagation());
        root.appendChild(hud.lang);
        return hud;
    }

    function renderHud(H, PS) {
        const h = ensureHud();
        h.root.style.display = "block";
        const st = engine.hud();
        // The overlay takes the HUD language's font (Tiro Devanagari for Hindi, Marathi, Sanskrit).
        if (h.skipLang !== st.lang) {
            h.skipLang = st.lang;
            h.root.className = `fight-hud lang-${st.lang}`;
            h.skip.textContent = `${engine.text("skip")} ⏭`;
            h.skip.title = engine.text("skipTitle");
        }
        const bar = Math.round(Math.min(H * PS * 0.1, 22) * engine.letterbox());
        h.barTop.style.height = bar + "px";
        h.barBottom.style.height = bar + "px";
        h.flash.style.opacity = String(Math.min(0.85, engine.flash()));
        if (st.bannerT > 0 && st.banner) {
            const age = st.bannerLife - st.bannerT;
            // Punch in, hold, fade out.
            const scale = age < 0.18 ? 1.6 - age * 3.3 : 1;
            const op = Math.min(1, age * 8, st.bannerT * 3);
            h.banner.className = `fight-banner ${st.kind}`;
            h.bannerText.textContent = st.banner;
            h.bannerSub.textContent = st.sub;
            h.bannerSub.style.display = st.sub ? "block" : "none";
            h.banner.style.opacity = String(op);
            h.banner.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(2)})`;
        } else {
            h.banner.style.opacity = "0";
        }
        if (engine.phase() === "respawn" && st.countdown != null) {
            h.wait.style.display = "flex";
            h.waitText.textContent = engine.text("next", { n: st.countdown });
        } else {
            h.wait.style.display = "none";
        }
    }

    /** Damage numbers and words over the pets, following them as they move. */
    function renderFloats(PS) {
        const live = new Set();
        for (const f of engine.floats()) {
            live.add(f.id);
            let el = floatEls.get(f.id);
            if (!el) {
                el = document.createElement("div");
                el.className = `pet-float lang-${engine.hud().lang}${f.big ? " big" : ""}`;
                el.textContent = f.text;
                el.style.color = f.color;
                layer.appendChild(el);
                floatEls.set(f.id, el);
            }
            if (!f.p.w) continue;
            const y = geom(f.p).headTop * PS - 10 - f.row * 9 - f.t * 14;
            const pop = f.t < 0.12 ? 1.5 - f.t * 4 : 1;
            el.style.opacity = String(Math.max(0, 1 - Math.max(0, f.t - 0.5) * 1.8));
            el.style.transform = `translate(${Math.round(f.p.x * PS)}px, ${Math.round(y)}px) scale(${pop.toFixed(2)})`;
        }
        for (const [id, el] of floatEls) if (!live.has(id)) { el.remove(); floatEls.delete(id); }
    }

    function getEngine(S) {
        if (!engine) {
            engine = BATTLE.createEngine({
                size: () => S.size(),
                name: (p) => cap(p.m.name),
                center: (p) => geom(p).center,
                top: (p) => geom(p).headTop,
                groundAt: (x) => S.groundAt(x),
                jump,
                say,
            });
            engine.configure({ respawn: cfg.respawn, lang: cfg.lang });
        }
        return engine;
    }

    /** Fight-mode step: physics and dressing as usual, then the battle decides the moves. */
    function fightTick(dt, alive, env, S) {
        const { W } = S.size();
        const eng = getEngine(S);
        const fdt = dt * eng.speed(); // fight time: frozen on a hit, slow in the finish
        for (const p of alive) {
            p.sayT = Math.max(0, p.sayT - dt);
            p.goal = null;
            if (p.state === "sleep") p.state = "idle"; // nobody naps through a fight
            p.wearT -= dt;
            if (p.wearT <= 0 || !p.wear) {
                p.wearT = 0.5;
                p.wear = GEAR ? GEAR.choose(env, { sleeping: false, float: p.float, coldAt: coldThreshold(env) }) : null;
            }
            if (p.held) continue;
            if (p.lift > 0 || p.vl > 0) {
                p.vl -= 420 * fdt;
                p.lift = Math.max(0, p.lift + p.vl * fdt);
                if (p.lift === 0) p.vl = 0;
            }
        }
        eng.tick(dt, alive, env);
        // Knockback must not push anyone off screen: keep the whole sprite in view.
        const { PS } = S.size();
        const right = env.shoreX != null ? env.shoreX : W - 3;
        for (const p of alive) {
            const half = Math.min(W / 4, p.w / PS / 2 + 1);
            p.x = clamp(p.x, half, Math.max(half, (p.float ? W : right + half) - half));
            if (!(p.bt && p.bt.ko)) animate(p, fdt);
        }
    }

    /** Where a pet is drawn: CSS position plus its body centre and head top in art px. */
    function geom(p) {
        const S = scene();
        const { PS } = S.size();
        const k = p.w / p.nw;
        const b = boxOf(p);
        const ground = S.groundAt(p.x) * PS;
        const top = ground - (footRow(p) + 1) * k - p.lift + 1;
        return {
            k, b, top,
            center: { x: p.x, y: (top + ((b.y0 + b.y1 + 1) / 2) * k) / PS },
            headTop: (top + b.y0 * k) / PS,
        };
    }

    function ensureFx(W, H, PS) {
        if (!fx) {
            fx = document.createElement("canvas");
            fx.className = "pets-fx";
            fxCtx = fx.getContext("2d");
            layer.appendChild(fx);
        }
        if (fx.width !== W || fx.height !== H) {
            fx.width = W;
            fx.height = H;
        }
        fx.style.width = W * PS + "px";
        fx.style.height = H * PS + "px";
    }

    /** Mascot frames: step while walking, hover gently when floating, rest otherwise. */
    function animate(p, dt) {
        if (!p.frames || p.frames.length < 2) return;
        const acting = !!(p.act && !p.bt);
        const moving = p.state === "walk" || p.lift > 0 || acting;
        const period = acting && (p.act.kind === "chomp" || p.act.kind === "cry") ? 0.15 : moving ? 0.18 : p.float ? 0.45 : 0;
        let next = 0;
        if (period && p.state !== "sleep") {
            p.frameT += dt;
            if (p.frameT >= period) {
                p.frameT = 0;
                next = 1 - p.frame;
            } else {
                next = p.frame;
            }
        }
        if (next !== p.frame) {
            p.frame = next;
            p.el.src = p.frames[next];
        }
    }

    // ---------- accessories ----------

    function gearEl(p, slot) {
        let el = p.gear[slot];
        if (!el) {
            el = document.createElement("img");
            el.className = `pet-gear gear-${slot}`;
            el.draggable = false;
            el.alt = "";
            layer.insertBefore(el, p.bubble);
            p.gear[slot] = el;
        }
        return el;
    }

    function hideGear(p, slot) {
        if (p.gear[slot]) p.gear[slot].style.display = "none";
    }

    function showGear(p, slot, it, x, y, extra) {
        const el = gearEl(p, slot);
        if (el.dataset.src !== it.src) {
            el.dataset.src = it.src;
            el.src = it.src;
        }
        el.style.display = "block";
        el.style.width = it.cw + "px";
        el.style.height = it.ch + "px";
        el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)${extra || ""}`;
    }

    /** Render one item at `px` screen pixels per art pixel, with its size in CSS px. */
    function item(name, p, px, opts) {
        const r = GEAR.render(name, p.color, px, opts);
        if (!r) return null;
        return { src: r.src, cw: r.w * px, ch: r.h * px };
    }

    /**
     * Place the pet's accessories around its measured body. `left`/`top` are the
     * sprite's CSS position; `flip` is true when it faces right.
     */
    function renderGear(p, left, top, flip, env) {
        const wear = p.wear;
        if (!GEAR || !wear || p.held) {
            for (const s of Object.keys(p.gear)) hideGear(p, s);
            return;
        }
        const { PS } = scene().size();
        const k = p.w / p.nw; // CSS px per sprite px
        const b = boxOf(p);
        const sb = steadyBox(p);
        const mapX = (xn) => (flip ? left + p.w - xn * k : left + xn * k);
        const bx0 = sb ? sb.x0 : b.x0, bx1 = sb ? sb.x1 : b.x1;
        const bodyL = Math.min(mapX(bx0), mapX(bx1 + 1));
        const bodyR = Math.max(mapX(bx0), mapX(bx1 + 1));
        const bodyW = bodyR - bodyL;
        const bodyH = (sb ? sb.bodyH : b.y1 + 1 - b.y0) * k;
        const hx0 = sb ? sb.hx0 : b.hx0, hx1 = sb ? sb.hx1 : b.hx1;
        const headX = (mapX(hx0) + mapX(hx1 + 1)) / 2;
        const headW = (hx1 + 1 - hx0) * k;
        // Follow a one-pixel walking bob, but not sparks that reach above the head.
        const headTop = sb ? clamp(b.y0, sb.y0 - 1, sb.y0) : b.y0;
        const headY = top + headTop * k;
        const front = flip ? 1 : -1; // sprites face left unless flipped
        const a = Math.max(2, Math.round(PS * Math.max(1, cfg.size))); // accessory pixel size
        const mirror = flip ? " scaleX(-1)" : "";

        // A poncho over the middle of the body; the face and feet stay visible.
        if (wear.body) {
            const w = Math.round((bodyW * 0.85) / a) + 1;
            const h = Math.max(3, Math.round((bodyH * 0.4) / a));
            const it = item("raincoat", p, a, { w, h });
            showGear(p, "body", it, (bodyL + bodyR) / 2 - it.cw / 2, headY + bodyH * 0.42, "");
        } else hideGear(p, "body");

        // Scarf at the neck, its tail on the back.
        if (wear.neck) {
            const it = item("scarf", p, a, { w: Math.round((bodyW * 0.7) / a) });
            const neckY = headY + bodyH * (p.m.mascot ? 0.45 : 0.32);
            showGear(p, "neck", it, (bodyL + bodyR) / 2 - it.cw / 2, neckY, mirror);
        } else hideGear(p, "neck");

        // Hat on the head, scaled up for big heads.
        if (wear.head) {
            const base = GEAR.ITEMS[wear.head].grid[0].length;
            const s = clamp(Math.round((headW * 0.85) / (base * a)), 1, 3);
            const it = item(wear.head, p, a * s);
            const sink = wear.head === "nightcap" ? 2 : 1; // how far it sits down on the head
            showGear(p, "head", it, headX - it.cw / 2, headY - it.ch + sink * a * s, mirror);
        } else hideGear(p, "head");

        // Fight mode: the weapon replaces the umbrella and the lantern.
        const weapon = p.bt && !p.bt.ko ? p.bt.weapon : null;
        if (weapon && GEAR.ITEMS[weapon]) {
            const spec = GEAR.ITEMS[weapon];
            const it = item(weapon, p, a);
            const [ox, oy] = (spec.origin || "50% 50%").split(" ").map((v) => parseFloat(v) / 100);
            const handX = front > 0 ? bodyR - a : bodyL + a;
            const handY = headY + bodyH * 0.55;
            const melee = weapon === "sword" || weapon === "hammer" || weapon === "gloves";
            const sw = p.bt.swing / 0.35; // 1 -> 0 over an attack
            let angle;
            if (melee) angle = sw > 0 ? 70 - (1 - sw) * 130 : 25; // raised, then a downward swing
            else angle = sw > 0 ? 12 * sw : 0; // a little recoil
            if (weapon === "wand" || weapon === "hammer") angle -= 25;
            const el = gearEl(p, "weapon");
            el.style.transformOrigin = spec.origin || "50% 50%";
            showGear(p, "weapon", it, handX - it.cw * ox, handY - it.ch * oy, `${mirror} rotate(${angle.toFixed(1)}deg)`);
        } else hideGear(p, "weapon");
        if (p.bt) {
            hideGear(p, "hand");
            hideGear(p, "side");
            return;
        }

        // Umbrella held up at the front, tilting with the wind.
        if (wear.hand) {
            const it = item(wear.hand, p, a);
            const tilt = clamp((env.wind || 0) * 0.5, -28, 28);
            const x = headX + front * bodyW * 0.3 - it.cw / 2;
            const y = headY + bodyH * 0.35 - it.ch;
            showGear(p, "hand", it, x, y, ` rotate(${tilt.toFixed(1)}deg)`);
        } else hideGear(p, "hand");

        // Lantern at the front, glowing.
        if (wear.side) {
            const it = item(wear.side, p, a);
            const edge = front > 0 ? bodyR : bodyL;
            showGear(p, "side", it, edge + front * a - it.cw / 2, headY + bodyH * 0.45, "");
        } else hideGear(p, "side");
    }

    function render() {
        if (!pets.length || !scene()) return;
        const S = scene();
        const { H, PS } = S.size();
        const env = S.env();
        if (H !== lastH) { lastH = H; for (const p of pets) sizePet(p); }
        const { W } = S.size();
        if (fighting || fx) ensureFx(W, H, PS);
        if (fighting && engine) {
            engine.draw(fxCtx);
            const sh = Math.min(1, engine.shake());
            setShake(sh > 0 ? `translate(${Math.round((Math.random() - 0.5) * 10 * sh)}px, ${Math.round((Math.random() - 0.5) * 7 * sh)}px)` : "");
            renderHud(H, PS);
            renderFloats(PS);
        } else if (hud && hud.root.style.display !== "none") {
            hud.root.style.display = "none";
        }
        for (const p of pets) {
            if (p.dead || !p.w) continue;
            const k = p.w / p.nw;
            const ground = S.groundAt(p.x) * PS;
            const jitter = p.shiver > 0 ? Math.round(Math.sin(performance.now() / 30) * 1.5) : 0;
            const sway = p.float && Math.abs(env.wind || 0) > 25 ? Math.round(Math.sin(performance.now() / 180 + p.idx) * 2) : 0;
            const left = Math.round(p.x * PS - p.w / 2 + jitter);
            // Stand the lowest opaque row on the ground, not the image's bottom edge.
            const top = Math.round(ground - (footRow(p) + 1) * k - p.lift + 1 + sway);
            const flip = p.dir > 0;
            // Front sprites face left, so flip them when walking right. Knocked out: on its side.
            const ko = !!(p.bt && p.bt.ko);
            const spin = ko ? Math.min(90, p.bt.koT * 360) : 0; // topples over as it flies back
            const pose = ko ? null : actPose(p);
            const sx = (flip ? -1 : 1) * (pose ? pose.sx : 1);
            p.el.style.transform = `translate(${left}px, ${top}px) scaleX(${sx.toFixed(2)})${spin ? ` rotate(${spin.toFixed(0)}deg)` : ""}${pose ? pose.extra : ""}`;
            p.el.classList.toggle("revive", !!(p.bt && p.bt.revive > 0));
            p.el.classList.toggle("winner", !!(p.bt && p.bt.win));
            p.el.classList.toggle("sleeping", p.state === "sleep");
            p.el.classList.toggle("ko", ko);
            // Club lights: each pet glows in the colour of the beam on it.
            const party = S.party ? S.party() : null;
            if (party && party.on) {
                const [r, g, b] = party.colour(p.idx);
                p.el.style.filter = `drop-shadow(0 0 ${Math.max(2, PS)}px rgb(${r},${g},${b}))`;
                p.partyGlow = true;
            } else if (p.partyGlow) {
                p.el.style.filter = "";
                p.partyGlow = false;
            }
            p.el.classList.toggle("hit", !!(p.bt && p.bt.flash > 0));
            if (ko) for (const s of Object.keys(p.gear)) hideGear(p, s);
            else renderGear(p, left, top, flip, env);
            renderHp(p, top, k);
            if (p.sayT > 0) {
                p.bubble.textContent = p.say;
                p.bubble.style.opacity = String(Math.min(1, p.sayT));
                p.bubble.style.transform = `translate(${Math.round(p.x * PS + p.w * 0.2)}px, ${Math.round(top + boxOf(p).y0 * k - 14 - (1 - Math.min(1, p.sayT)) * 6)}px)`;
            } else {
                p.bubble.style.opacity = "0";
            }
        }
    }

    /** The HP bar over a fighting pet: green, then yellow, then red. */
    function renderHp(p, top, k) {
        if (!fighting || !p.bt) {
            p.hp.style.display = "none";
            return;
        }
        const { PS } = scene().size();
        const b = boxOf(p);
        const w = Math.max(22, Math.round((b.x1 + 1 - b.x0) * k * 0.8));
        const f = p.bt.hp / p.bt.max;
        p.hp.style.display = "block";
        p.hp.style.width = w + "px";
        p.hp.style.transform = `translate(${Math.round(p.x * PS - w / 2)}px, ${Math.round(top + b.y0 * k - 26)}px)`;
        const fill = p.hp.lastChild;
        fill.style.width = `${Math.round(f * 100)}%`;
        p.hp.firstChild.style.width = `${Math.round((p.bt.lag / p.bt.max) * 100)}%`;
        fill.style.background = f > 0.5 ? "#4ADE80" : f > 0.2 ? "#FACC15" : "#EF4444";
        p.hp.title = `${cap(p.m.name)}: ${p.bt.hp}/${p.bt.max} HP`;
    }

    window.PW_PETS = { configure, tick, render, startle };
})();
