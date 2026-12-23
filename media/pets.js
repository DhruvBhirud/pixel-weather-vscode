// Pixel Weather — anime pets.
// Each pet is an <img> laid over the canvas, so animated GIF sprites from the
// community sprite repository play natively. The scene loop drives them through
// PW_PETS.tick / render, and they read the landscape and weather through
// window.PW_SCENE. Catalogue sprites load at runtime from raw.githubusercontent.com;
// the built-in AI mascots (mascots.js) are drawn locally and need no network.
(function () {
    "use strict";

    const layer = document.getElementById("pets");
    const SH = window.PW_SHARED;
    const MASCOTS = window.PW_MASCOTS;
    const rand = (a, b) => a + Math.random() * (b - a);
    const cap = (s) => s.replace(/(^|-)([a-z])/g, (_, d, c) => (d ? " " : "") + c.toUpperCase());

    let pets = [];
    let cfg = { enabled: false, list: [], altColors: false, size: 1 };
    let cfgKey = "";
    let lastH = 0;

    function scene() {
        return window.PW_SCENE;
    }

    function configure(c) {
        cfg = { enabled: !!c.enabled, list: c.list || [], altColors: !!c.altColors, size: c.size || 1 };
        const key = JSON.stringify([cfg.enabled, cfg.list.map((p) => p.localSrc || p.mascot || p.id), cfg.altColors, cfg.size]);
        if (key === cfgKey) return;
        cfgKey = key;
        rebuild();
    }

    function rebuild() {
        for (const p of pets) { p.el.remove(); p.bubble.remove(); if (p.badge) p.badge.remove(); }
        pets = [];
        if (!cfg.enabled || !scene()) return;
        const { W } = scene().size();
        const n = Math.min(6, cfg.list.length);
        cfg.list.slice(0, 6).forEach((m, i) => pets.push(makePet(m, W * (0.12 + (0.76 * (i + 0.5)) / n))));
    }

    function makePet(m, x) {
        const el = document.createElement("img");
        el.className = "pet";
        el.alt = cap(m.name);
        el.title = `${cap(m.name)}: click to play, drag to move`;
        el.draggable = false;
        const bubble = document.createElement("div");
        bubble.className = "pet-bubble";
        const badge = document.createElement("div");
        badge.className = "pet-badge";
        const p = {
            m, el, bubble, badge, x, dir: Math.random() < 0.5 ? -1 : 1, speed: rand(5, 9),
            state: "idle", timer: rand(0.5, 2.5), lift: 0, vl: 0, nw: 0, nh: 0, w: 0, h: 0,
            held: false, awake: 0, say: "", sayT: 0, dead: false, shiver: 0, greetCd: rand(2, 6),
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
        el.onerror = () => {
            ui++;
            if (ui < urls.length) el.src = urls[ui];
            else { p.dead = true; el.remove(); bubble.remove(); badge.remove(); }
        };
        el.onload = () => { p.nw = el.naturalWidth; p.nh = el.naturalHeight; sizePet(p); };
        el.src = urls[0];
        layer.append(el, bubble, badge);
        attachDrag(p);
        return p;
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
                p.awake = 30;
                if (p.state === "sleep") p.state = "idle";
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
                if (p.state === "sleep") p.state = "idle";
                p.awake = Math.max(p.awake, 10);
            }
        }
    }

    let auroraHopCd = 8;

    function tick(dt) {
        if (!pets.length || !scene()) return;
        const S = scene();
        const { W } = S.size();
        const env = S.env();
        const targets = S.targets ? S.targets() : [];
        const alive = pets.filter((p) => !p.dead && p.nw);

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

        for (const p of alive) {
            p.sayT = Math.max(0, p.sayT - dt);
            p.awake = Math.max(0, p.awake - dt);
            if (p.held) continue;

            // Falling / hopping (lift is in CSS px above the ground).
            if (p.lift > 0 || p.vl > 0) {
                p.vl -= 420 * dt;
                p.lift = Math.max(0, p.lift + p.vl * dt);
                if (p.lift === 0) {
                    if (p.vl < -200) S.splash(p.x); // a hard landing kicks up snow/water/leaves
                    p.vl = 0;
                }
            }

            // Night: nap, unless recently woken up or chasing a firefly.
            const hasFirefly = targets.some((t) => t.kind === "firefly" && Math.abs(t.x - p.x) < 22);
            if (env.night && !hasFirefly && p.awake <= 0 && p.state !== "sleep" && Math.random() < dt * 0.25) {
                p.state = "sleep";
            }
            if (!env.night && p.state === "sleep") p.state = "idle";
            if (p.state === "sleep") {
                if (p.sayT <= 0) say(p, "z z", 2.5);
                continue;
            }

            const hurry = env.rain > 0.3 || env.thunder > 0.3 ? 1.8 : 1;
            const slow = env.snow > 0.3 || env.hot ? 0.65 : 1;
            p.timer -= dt;

            // Check nearby chase target (firefly, leaf, petal).
            let chaseX = null;
            if (targets.length) {
                let bestD = 22;
                for (const t of targets) {
                    const dx = Math.abs(t.x - p.x);
                    if (dx < bestD) { bestD = dx; chaseX = t.x; }
                }
            }

            if (chaseX != null && Math.abs(chaseX - p.x) > 2 && p.state !== "sleep") {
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
                // Shiver in the snow now and then.
                if (env.snow > 0.3 && Math.random() < dt * 0.4) p.shiver = 0.6;
            } else if (p.state === "walk") {
                p.x += p.dir * p.speed * hurry * slow * dt;
                if (p.x < 3) { p.x = 3; p.dir = 1; }
                if (p.x > W - 3) { p.x = W - 3; p.dir = -1; }
                if (Math.random() < dt * 0.25) jump(p, rand(70, 110)); // an occasional bounce
                if (env.snowCover > 0.1) S.clearSnow(p.x, 1.5); // leaves a path in the snow
                if (p.timer <= 0) { p.state = "idle"; p.timer = rand(1, 4); }
            }
            p.x = Math.max(3, Math.min(W - 3, p.x));
            p.shiver = Math.max(0, p.shiver - dt);
            animate(p, dt);
        }
    }

    /** Mascot frames: step while walking, hover gently when floating, rest otherwise. */
    function animate(p, dt) {
        if (!p.frames || p.frames.length < 2) return;
        const moving = p.state === "walk" || p.lift > 0;
        const period = moving ? 0.18 : p.float ? 0.45 : 0;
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

    function weatherBadgeFor(env) {
        if (env.rain > 0.25) return "☂";
        if (env.hot || (env.uv != null && env.uv >= 8)) return "🕶";
        if (env.tempC != null && env.tempC <= 0 && !env.night) return "❄";
        return "";
    }

    function render() {
        if (!pets.length || !scene()) return;
        const S = scene();
        const { H, PS } = S.size();
        const env = S.env();
        const badgeIcon = weatherBadgeFor(env);
        if (H !== lastH) { lastH = H; for (const p of pets) sizePet(p); }
        for (const p of pets) {
            if (p.dead || !p.w) continue;
            const ground = S.groundAt(p.x) * PS;
            const jitter = p.shiver > 0 ? Math.round(Math.sin(performance.now() / 30) * 1.5) : 0;
            const left = Math.round(p.x * PS - p.w / 2 + jitter);
            const top = Math.round(ground - p.h - p.lift + 2);
            // Front sprites face left, so flip them when walking right.
            p.el.style.transform = `translate(${left}px, ${top}px) scaleX(${p.dir > 0 ? -1 : 1})`;
            p.el.classList.toggle("sleeping", p.state === "sleep");
            if (p.badge) {
                if (badgeIcon && p.state !== "sleep" && !p.held) {
                    p.badge.textContent = badgeIcon;
                    p.badge.style.display = "block";
                    p.badge.style.transform = `translate(${Math.round(left + p.w / 2 - 5)}px, ${Math.round(top - 10)}px)`;
                } else {
                    p.badge.style.display = "none";
                }
            }
            if (p.sayT > 0) {
                p.bubble.textContent = p.say;
                p.bubble.style.opacity = String(Math.min(1, p.sayT));
                p.bubble.style.transform = `translate(${Math.round(p.x * PS + p.w * 0.2)}px, ${Math.round(top - 4 - (1 - Math.min(1, p.sayT)) * 6)}px)`;
            } else {
                p.bubble.style.opacity = "0";
            }
        }
    }

    window.PW_PETS = { configure, tick, render, startle };
})();
