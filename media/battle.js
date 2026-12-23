// Pixel Weather — pet fight mode.
// With two or more pets and fight mode on, the pets battle: each has HP, attacks the
// nearest rival on a cooldown set by its speed, and is knocked out at 0 HP. The last
// one standing wins, celebrates, and after a short break everyone gets back up for the
// next round. Character pets fight with moves from their types and their base stats;
// the AI mascots fight with weapons. The weather joins in: rain powers up water moves
// and dampens fire, sun does the opposite, snow sharpens ice, fog makes attacks miss.
// The rules (moves, matchups, damage) are pure and shared with the node tests; the
// engine at the bottom runs in the webview only.
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.PW_BATTLE = factory();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    /**
     * Moves per type. fx is how it looks: ball, bullet, arrow, arc (lobbed), stream,
     * leaves, shards, sparkles, boomerang, wave, beam and bolt (instant), quake (along
     * the ground), and slash, punch, smash, lunge (melee hits).
     */
    const TYPE_MOVES = {
        normal: [
            { name: "Tackle", fx: "lunge", power: 55, melee: true },
            { name: "Hyper Voice", fx: "wave", power: 70, color: "#F4F4F4" },
        ],
        fire: [
            { name: "Flamethrower", fx: "ball", power: 80, color: "#FF7A1A" },
            { name: "Ember", fx: "ball", power: 55, color: "#FFB020" },
        ],
        water: [
            { name: "Water Gun", fx: "stream", power: 60, color: "#3FA8FF" },
            { name: "Hydro Pump", fx: "stream", power: 85, color: "#2B7BFF" },
        ],
        electric: [
            { name: "Thunderbolt", fx: "bolt", power: 80, color: "#FFE14A" },
            { name: "Thunder Shock", fx: "bolt", power: 55, color: "#FFF07A" },
        ],
        grass: [
            { name: "Razor Leaf", fx: "leaves", power: 60, color: "#4CC45A" },
            { name: "Vine Whip", fx: "slash", power: 55, melee: true, color: "#3A9A44" },
        ],
        ice: [
            { name: "Ice Beam", fx: "beam", power: 80, color: "#9EE8FF" },
            { name: "Ice Shard", fx: "shards", power: 50, color: "#C8F4FF" },
        ],
        fighting: [
            { name: "Karate Chop", fx: "punch", power: 65, melee: true },
            { name: "Aura Sphere", fx: "ball", power: 80, color: "#5AA0FF" },
        ],
        poison: [
            { name: "Sludge Bomb", fx: "arc", power: 75, color: "#A050D0" },
            { name: "Poison Sting", fx: "shards", power: 45, color: "#C070E0" },
        ],
        ground: [
            { name: "Earthquake", fx: "quake", power: 85, color: "#B08850" },
            { name: "Mud Shot", fx: "arc", power: 55, color: "#8A6A3A" },
        ],
        flying: [
            { name: "Gust", fx: "wave", power: 55, color: "#E8F4FF" },
            { name: "Wing Attack", fx: "lunge", power: 60, melee: true },
        ],
        psychic: [
            { name: "Psybeam", fx: "beam", power: 70, color: "#FF7AD0" },
            { name: "Psychic", fx: "wave", power: 85, color: "#FF5AB8" },
        ],
        bug: [
            { name: "Bug Bite", fx: "lunge", power: 60, melee: true },
            { name: "Signal Beam", fx: "beam", power: 70, color: "#B8E04A" },
        ],
        rock: [
            { name: "Rock Throw", fx: "arc", power: 60, color: "#9A8A70" },
            { name: "Rock Slide", fx: "arc", power: 75, color: "#7A6A50" },
        ],
        ghost: [
            { name: "Shadow Ball", fx: "ball", power: 80, color: "#7A50C0" },
            { name: "Lick", fx: "lunge", power: 40, melee: true },
        ],
        dragon: [
            { name: "Dragon Breath", fx: "stream", power: 65, color: "#7A6AFF" },
            { name: "Dragon Claw", fx: "slash", power: 80, melee: true, color: "#9A8AFF" },
        ],
        dark: [
            { name: "Bite", fx: "slash", power: 60, melee: true, color: "#6A4A7A" },
            { name: "Dark Pulse", fx: "wave", power: 80, color: "#6A4A80" },
        ],
        steel: [
            { name: "Iron Tail", fx: "slash", power: 75, melee: true, color: "#C0C8D0" },
            { name: "Flash Cannon", fx: "beam", power: 80, color: "#D8E0E8" },
        ],
        fairy: [
            { name: "Fairy Wind", fx: "sparkles", power: 50, color: "#FFB0E0" },
            { name: "Moonblast", fx: "ball", power: 85, color: "#FFC8F0" },
        ],
    };
    for (const [type, moves] of Object.entries(TYPE_MOVES)) for (const m of moves) m.type = type;

    /** The AI mascots: a weapon (accessories.js draws it), a defending type, stats, moves. */
    const AGENTS = {
        claude: {
            weapon: "sword", label: "sword", type: "normal",
            stats: { hp: 75, atk: 85, def: 70, spd: 75 },
            moves: [{ name: "Sword Slash", fx: "slash", power: 70, melee: true, type: "steel", color: "#E8EEF4" }],
        },
        gemini: {
            weapon: "raygun", label: "twin laser gun", type: "fairy",
            stats: { hp: 65, atk: 85, def: 60, spd: 90 },
            moves: [{ name: "Twin Lasers", fx: "beam", power: 65, type: "electric", color: "#7AB8FF", twin: true }],
        },
        muse: {
            weapon: "wand", label: "magic wand", type: "psychic",
            stats: { hp: 70, atk: 80, def: 65, spd: 80 },
            moves: [{ name: "Spark Spell", fx: "ball", power: 70, type: "fairy", color: "#FF7AD0" }],
        },
        chatgpt: {
            weapon: "blaster", label: "blaster", type: "normal",
            stats: { hp: 80, atk: 80, def: 75, spd: 70 },
            moves: [{ name: "Blaster", fx: "bullet", power: 60, type: "normal", color: "#FF4A4A" }],
        },
        copilot: {
            weapon: "hammer", label: "hammer", type: "steel",
            stats: { hp: 85, atk: 90, def: 85, spd: 50 },
            moves: [{ name: "Hammer Smash", fx: "smash", power: 80, melee: true, type: "steel", color: "#C0C8D0" }],
        },
        ollama: {
            weapon: null, label: "llama spit", type: "normal",
            stats: { hp: 80, atk: 70, def: 70, spd: 65 },
            moves: [{ name: "Llama Spit", fx: "arc", power: 55, type: "normal", color: "#F4F4F4" }],
        },
        deepseek: {
            weapon: null, label: "water spout", type: "water",
            stats: { hp: 95, atk: 75, def: 70, spd: 55 },
            moves: [{ name: "Water Spout", fx: "stream", power: 70, type: "water", color: "#4D9BFF" }],
        },
        huggingface: {
            weapon: "gloves", label: "boxing gloves", type: "fighting",
            stats: { hp: 85, atk: 85, def: 65, spd: 70 },
            moves: [{ name: "Bear Hug Punch", fx: "punch", power: 70, melee: true, type: "fighting" }],
        },
        mistral: {
            weapon: null, label: "claws", type: "normal",
            stats: { hp: 60, atk: 80, def: 55, spd: 100 },
            moves: [{ name: "Cat Scratch", fx: "slash", power: 60, melee: true, type: "normal", color: "#FF8205" }],
        },
        grok: {
            weapon: "raygun", label: "railgun", type: "dark",
            stats: { hp: 70, atk: 95, def: 60, spd: 60 },
            moves: [{ name: "Railgun", fx: "beam", power: 85, type: "electric", color: "#7FD4FF" }],
        },
        clippy: {
            weapon: null, label: "paperclip boomerang", type: "steel",
            stats: { hp: 65, atk: 70, def: 80, spd: 75 },
            moves: [{ name: "Paperclip Boomerang", fx: "boomerang", power: 60, type: "steel", color: "#B4BCC4" }],
        },
        perplexity: {
            weapon: "bow", label: "bow", type: "psychic",
            stats: { hp: 65, atk: 80, def: 60, spd: 85 },
            moves: [{ name: "Arrow Shot", fx: "arrow", power: 65, type: "flying", color: "#2BB3C2" }],
        },
    };

    // Type matchups: attacking type -> defending types it hits hard / weakly.
    const STRONG = {
        fire: ["grass", "ice", "bug", "steel"],
        water: ["fire", "ground", "rock"],
        grass: ["water", "ground", "rock"],
        electric: ["water", "flying"],
        ice: ["grass", "ground", "flying", "dragon"],
        fighting: ["normal", "ice", "rock", "dark", "steel"],
        poison: ["grass", "fairy"],
        ground: ["fire", "electric", "poison", "rock", "steel"],
        flying: ["grass", "fighting", "bug"],
        psychic: ["fighting", "poison"],
        bug: ["grass", "psychic", "dark"],
        rock: ["fire", "ice", "flying", "bug"],
        ghost: ["psychic", "ghost"],
        dragon: ["dragon"],
        dark: ["psychic", "ghost"],
        steel: ["ice", "rock", "fairy"],
        fairy: ["fighting", "dragon", "dark"],
    };
    const WEAK = {
        normal: ["rock", "steel"],
        fire: ["fire", "water", "rock", "dragon"],
        water: ["water", "grass", "dragon"],
        grass: ["fire", "grass", "poison", "flying", "bug", "dragon", "steel"],
        // No immunities here: a fight that can never end is no fun to watch.
        electric: ["electric", "grass", "dragon", "ground"],
        ice: ["fire", "water", "ice", "steel"],
        fighting: ["poison", "flying", "psychic", "bug", "fairy", "ghost"],
        poison: ["poison", "ground", "rock", "ghost", "steel"],
        ground: ["grass", "bug", "flying"],
        flying: ["electric", "rock", "steel"],
        psychic: ["psychic", "steel", "dark"],
        bug: ["fire", "fighting", "poison", "flying", "ghost", "steel", "fairy"],
        rock: ["fighting", "ground", "steel"],
        ghost: ["dark", "normal"],
        dragon: ["steel", "fairy"],
        dark: ["fighting", "dark", "fairy"],
        steel: ["fire", "water", "electric", "steel"],
        fairy: ["fire", "poison", "steel"],
    };

    const DEFAULT_STATS = { hp: 60, atk: 60, def: 60, spd: 60 };

    /** How a pet fights: its types, stats and moves. `m` is the pet entry from the host. */
    function fighterFor(m) {
        const agent = m && m.mascot && AGENTS[m.mascot];
        if (agent) return { types: [agent.type], stats: agent.stats, moves: agent.moves, weapon: agent.weapon };
        const types = (m && m.types && m.types.length ? m.types : ["normal"]).filter((t) => TYPE_MOVES[t]);
        if (!types.length) types.push("normal");
        const moves = TYPE_MOVES[types[0]].slice();
        if (types[1]) moves.push(TYPE_MOVES[types[1]][0]);
        return { types, stats: { ...DEFAULT_STATS, ...((m && m.stats) || {}) }, moves, weapon: null };
    }

    function maxHp(stats) {
        return Math.round(stats.hp * 2 + 60);
    }

    /** Seconds between attacks: faster pets attack more often. */
    function cooldown(stats) {
        return clamp(3.2 - stats.spd / 70, 1.1, 3.0);
    }

    function effectiveness(moveType, defTypes) {
        let e = 1;
        for (const t of defTypes) {
            if ((STRONG[moveType] || []).includes(t)) e *= 2;
            else if ((WEAK[moveType] || []).includes(t)) e *= 0.5;
        }
        return clamp(e, 0.25, 4);
    }

    function isSunny(env) {
        return !env.night && (env.rain || 0) < 0.05 && (env.snow || 0) < 0.05 && (env.hot || (env.uv != null && env.uv >= 6));
    }

    /** How the weather changes a move's power. */
    function weatherBoost(moveType, env) {
        let m = 1;
        if ((env.rain || 0) > 0.2) {
            if (moveType === "water") m *= 1.5;
            if (moveType === "fire") m *= 0.5;
        }
        if ((env.thunder || 0) > 0.3 && moveType === "electric") m *= 1.3;
        if (isSunny(env)) {
            if (moveType === "fire") m *= 1.5;
            if (moveType === "water") m *= 0.5;
        }
        if ((env.snow || 0) > 0.2 && moveType === "ice") m *= 1.5;
        if (env.night && (moveType === "ghost" || moveType === "dark")) m *= 1.2;
        if (Math.abs(env.wind || 0) > 30 && moveType === "flying") m *= 1.3;
        return m;
    }

    /** Fog and heavy snow make it hard to aim. */
    function missChance(env) {
        return 0.05 + ((env.fog || 0) > 0.5 ? 0.2 : 0) + ((env.snow || 0) > 0.6 ? 0.05 : 0);
    }

    /**
     * One hit. `att`/`def` are fighters (fighterFor); `rnd` returns [0, 1).
     * Returns { miss, dmg, eff, boost }.
     */
    function damage(att, def, move, env, rnd = Math.random) {
        if (rnd() < missChance(env)) return { miss: true, dmg: 0, eff: 1, boost: 1 };
        const eff = effectiveness(move.type, def.types);
        const boost = weatherBoost(move.type, env);
        const stab = att.types.includes(move.type) ? 1.25 : 1;
        const base = (22 * move.power * att.stats.atk) / def.stats.def / 50 + 2;
        const dmg = Math.max(1, Math.round(base * eff * boost * stab * (0.85 + rnd() * 0.15)));
        return { miss: false, dmg, eff, boost };
    }

    // ---------- engine (webview only) ----------

    /**
     * api: { layer, size() -> {W, H, PS}, center(p) -> {x, y} in art px, top(p) -> art y
     * of the head, groundAt(x) -> art y, jump(p, power), say(p, text, secs) }.
     */
    function createEngine(api) {
        let projectiles = [];
        let effects = [];
        let floats = [];
        let pending = [];
        let phase = "fight";
        let phaseT = 0;
        let shake = 0;
        const rand = (a, b) => a + Math.random() * (b - a);

        function setup(p) {
            const f = fighterFor(p.m);
            const max = maxHp(f.stats);
            p.bt = { ...f, hp: max, max, cd: rand(0.6, 1.6), ko: false, swing: 0, flash: 0, next: null };
        }

        function reset(list) {
            projectiles = [];
            effects = [];
            pending = [];
            for (const f of floats) f.el.remove();
            floats = [];
            phase = "fight";
            for (const p of list || []) p.bt = null;
        }

        function pickMove(p) {
            const ms = p.bt.moves;
            return ms[Math.floor(Math.random() * ms.length)];
        }

        /** A number or word that rises from a pet's head; it follows the pet as it moves. */
        function float(p, text, color) {
            const el = document.createElement("div");
            el.className = "pet-float";
            el.textContent = text;
            el.style.color = color;
            api.layer.appendChild(el);
            const row = floats.filter((f) => f.p === p).length % 3; // stack, don't overlap
            floats.push({ el, p, row, t: 0 });
        }

        function hit(att, tgt, move, env) {
            if (!tgt.bt || tgt.bt.ko) return;
            const r = damage(att.bt, tgt.bt, move, env);
            const c = api.center(tgt);
            if (r.miss) {
                float(tgt, "Miss", "#DDDDDD");
                return;
            }
            tgt.bt.hp = Math.max(0, tgt.bt.hp - r.dmg);
            tgt.bt.flash = 0.25;
            tgt.x += Math.sign(tgt.x - att.x || 1) * 3;
            float(tgt, `-${r.dmg}`, "#FF5A5A");
            if (r.eff > 1) float(tgt, "Super effective!", "#FFD84A");
            else if (r.eff < 1) float(tgt, "Not very effective", "#B0B0B0");
            effects.push({ kind: "burst", x: c.x, y: c.y, color: move.color || "#FFFFFF", t: 0, life: 0.3 });
            if (tgt.bt.hp <= 0) {
                tgt.bt.ko = true;
                api.say(tgt, "x_x", 3);
            }
        }

        function attack(p, tgt, move, env) {
            const from = api.center(p);
            const to = api.center(tgt);
            api.say(p, `${move.name}!`, 1.2);
            p.bt.swing = 0.35;
            if (move.melee) {
                api.jump(p, 60);
                p.x += p.dir * 3;
                pending.push({ t: 0.15, run: () => {
                    effects.push({ kind: move.fx, x: to.x, y: to.y, color: move.color || "#FFFFFF", t: 0, life: 0.25, dir: p.dir });
                    if (move.fx === "smash") shake = 0.25;
                    hit(p, tgt, move, env);
                } });
                return;
            }
            if (move.fx === "beam" || move.fx === "bolt") {
                const pts = move.fx === "bolt" ? zigzag(from, to) : null;
                effects.push({ kind: move.fx, x: from.x, y: from.y, tx: to.x, ty: to.y, pts, color: move.color, t: 0, life: 0.28, twin: move.twin });
                hit(p, tgt, move, env);
                return;
            }
            if (move.fx === "quake") {
                shake = 0.4;
                projectiles.push({ kind: "quake", x: from.x, y: api.groundAt(from.x), owner: p, target: tgt, move, env, speed: 70, t: 0 });
                return;
            }
            const shots = move.fx === "bullet" ? 3 : 1;
            for (let i = 0; i < shots; i++) {
                pending.push({ t: i * 0.12, run: () => {
                    const f = api.center(p);
                    const proj = { kind: move.fx, x: f.x + p.dir * 3, y: f.y, owner: p, target: tgt, move, env, t: 0, color: move.color || "#FFFFFF",
                        speed: move.fx === "bullet" ? 150 : move.fx === "arrow" ? 120 : 85, first: i === 0, trail: [] };
                    if (move.fx === "arc") {
                        const dx = api.center(tgt).x - proj.x;
                        proj.vx = dx / 0.8;
                        proj.vy = -40;
                    }
                    projectiles.push(proj);
                } });
            }
        }

        function zigzag(a, b) {
            const pts = [a];
            const n = 5;
            for (let i = 1; i < n; i++) {
                const t = i / n;
                pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + rand(-3, 3) });
            }
            pts.push(b);
            return pts;
        }

        function updateProjectiles(dt) {
            const keep = [];
            for (const pr of projectiles) {
                pr.t += dt;
                const tgt = pr.target;
                if (!tgt.bt || pr.t > 3) continue;
                const to = api.center(tgt);
                pr.trail.push({ x: pr.x, y: pr.y });
                if (pr.trail.length > 5) pr.trail.shift();
                let done = false;
                if (pr.kind === "quake") {
                    pr.x += Math.sign(to.x - pr.x) * pr.speed * dt;
                    pr.y = api.groundAt(pr.x);
                    done = Math.abs(to.x - pr.x) < 3;
                } else if (pr.kind === "arc") {
                    pr.vy += 100 * dt;
                    pr.x += pr.vx * dt;
                    pr.y += pr.vy * dt;
                    done = Math.abs(to.x - pr.x) < 4 && Math.abs(to.y - pr.y) < 8;
                    if (!done && pr.y >= api.groundAt(pr.x)) { effects.push({ kind: "burst", x: pr.x, y: pr.y, color: pr.color, t: 0, life: 0.2 }); continue; }
                } else {
                    const dx = to.x - pr.x, dy = to.y - pr.y;
                    const d = Math.hypot(dx, dy) || 1;
                    const step = pr.speed * dt;
                    pr.x += (dx / d) * Math.min(step, d);
                    pr.y += (dy / d) * Math.min(step, d);
                    done = d < 3;
                }
                if (done) {
                    // A burst of bullets deals one hit (the first); a returning boomerang none.
                    if (pr.first && pr.kind !== "boomerangBack") hit(pr.owner, tgt, pr.move, pr.env);
                    if (pr.kind === "boomerang") {
                        // It comes back to the thrower.
                        keep.push({ ...pr, kind: "boomerangBack", target: pr.owner, t: 0, trail: [] });
                    }
                    continue;
                }
                keep.push(pr);
            }
            projectiles = keep;
        }

        /** One step of the fight. Returns false when there is no fight (fewer than 2 pets). */
        function tick(dt, list, env) {
            if (list.length < 2) {
                if (list.some((p) => p.bt)) reset(list);
                return false;
            }
            for (const p of list) if (!p.bt) setup(p);
            for (const pd of pending) pd.t -= dt;
            const due = pending.filter((pd) => pd.t <= 0);
            pending = pending.filter((pd) => pd.t > 0);
            for (const pd of due) pd.run();
            updateProjectiles(dt);
            for (const e of effects) e.t += dt;
            effects = effects.filter((e) => e.t < e.life);
            shake = Math.max(0, shake - dt);
            for (const f of floats) { f.t += dt; }
            for (const f of floats.filter((f) => f.t >= 1)) f.el.remove();
            floats = floats.filter((f) => f.t < 1);

            const standing = list.filter((p) => !p.bt.ko);
            for (const p of list) {
                p.bt.swing = Math.max(0, p.bt.swing - dt);
                p.bt.flash = Math.max(0, p.bt.flash - dt);
            }
            if (phase === "victory") {
                phaseT -= dt;
                if (phaseT <= 0) {
                    for (const p of list) { p.bt.hp = p.bt.max; p.bt.ko = false; p.bt.cd = rand(1, 2); }
                    phase = "fight";
                }
                return true;
            }
            if (standing.length <= 1) {
                phase = "victory";
                phaseT = 6;
                const w = standing[0];
                if (w) { api.jump(w, 150); api.say(w, "🏆", 3); }
                return true;
            }
            for (const p of standing) {
                if (p.held) continue;
                let tgt = null;
                for (const o of standing) if (o !== p && (!tgt || Math.abs(o.x - p.x) < Math.abs(tgt.x - p.x))) tgt = o;
                if (!tgt) continue;
                if (!p.bt.next) p.bt.next = pickMove(p);
                const move = p.bt.next;
                const want = move.melee ? 6 : 28;
                const dx = tgt.x - p.x;
                const dist = Math.abs(dx);
                p.dir = dx >= 0 ? 1 : -1;
                const speed = 10 + p.bt.stats.spd / 10;
                if (dist > want + 3) { p.x += p.dir * speed * dt; p.state = "walk"; }
                else if (!move.melee && dist < want - 8) { p.x -= p.dir * speed * 0.6 * dt; p.state = "walk"; }
                else p.state = "idle";
                p.bt.cd -= dt;
                if (p.bt.cd <= 0 && dist <= want + 6) {
                    attack(p, tgt, move, env);
                    p.bt.cd = cooldown(p.bt.stats) * rand(0.85, 1.15);
                    p.bt.next = null;
                }
            }
            return true;
        }

        function px(ctx, x, y, color, a) {
            ctx.globalAlpha = a == null ? 1 : a;
            ctx.fillStyle = color;
            ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
        }

        function line(ctx, x0, y0, x1, y1, color, a) {
            const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
            for (let i = 0; i <= n; i++) px(ctx, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, color, a);
        }

        function disc(ctx, x, y, r, color, a) {
            for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + 0.5) px(ctx, x + dx, y + dy, color, a);
        }

        /** Draw projectiles and hit effects on the effects canvas (art pixels). */
        function draw(ctx) {
            const { W, H } = api.size();
            ctx.clearRect(0, 0, W, H);
            const now = performance.now() / 1000;
            for (const pr of projectiles) {
                const c = pr.color || "#FFFFFF";
                switch (pr.kind) {
                    case "ball":
                        disc(ctx, pr.x, pr.y, 3, c, 0.35);
                        disc(ctx, pr.x, pr.y, 2, c, 1);
                        px(ctx, pr.x - 1, pr.y - 1, "#FFFFFF", 0.9);
                        break;
                    case "bullet":
                        line(ctx, pr.x - 1, pr.y, pr.x + 1, pr.y, c, 1);
                        break;
                    case "arrow": {
                        const d = Math.sign(pr.target.x - pr.x) || 1;
                        line(ctx, pr.x - d * 4, pr.y, pr.x, pr.y, "#7A5A3A", 1);
                        px(ctx, pr.x + d, pr.y, c, 1);
                        px(ctx, pr.x, pr.y - 1, c, 1);
                        px(ctx, pr.x, pr.y + 1, c, 1);
                        break;
                    }
                    case "arc":
                        disc(ctx, pr.x, pr.y, 1, c, 1);
                        break;
                    case "stream":
                        pr.trail.forEach((t, i) => disc(ctx, t.x, t.y, 1, c, 0.3 + i * 0.12));
                        disc(ctx, pr.x, pr.y, 2, c, 1);
                        break;
                    case "leaves":
                        for (let i = 0; i < 3; i++) {
                            const a = now * 8 + i * 2.1;
                            px(ctx, pr.x + Math.cos(a) * 3, pr.y + Math.sin(a) * 2, c, 1);
                            px(ctx, pr.x + Math.cos(a) * 3 + 1, pr.y + Math.sin(a) * 2, c, 0.7);
                        }
                        break;
                    case "shards":
                        for (let i = 0; i < 3; i++) px(ctx, pr.x - i * 2, pr.y + (i - 1) * 2, c, 1);
                        break;
                    case "sparkles":
                        for (let i = 0; i < 3; i++) {
                            const ox = pr.x + Math.sin(now * 9 + i * 2) * 3, oy = pr.y + Math.cos(now * 7 + i) * 2;
                            px(ctx, ox, oy, c, 1);
                            px(ctx, ox + 1, oy, c, 0.5);
                            px(ctx, ox - 1, oy, c, 0.5);
                            px(ctx, ox, oy + 1, c, 0.5);
                            px(ctx, ox, oy - 1, c, 0.5);
                        }
                        break;
                    case "boomerang":
                    case "boomerangBack": {
                        const a = now * 14;
                        for (let r = -2; r <= 2; r++) px(ctx, pr.x + Math.cos(a) * r, pr.y + Math.sin(a) * r, c, 1);
                        break;
                    }
                    case "wave": {
                        const r = 3;
                        for (let i = 0; i < 16; i++) {
                            const a = (i / 16) * Math.PI * 2;
                            px(ctx, pr.x + Math.cos(a) * r, pr.y + Math.sin(a) * r, c, 0.85);
                        }
                        break;
                    }
                    case "quake":
                        for (let i = -2; i <= 2; i++) {
                            const h = 3 - Math.abs(i);
                            line(ctx, pr.x + i, pr.y, pr.x + i, pr.y - h, c, 1);
                        }
                        break;
                    default:
                        disc(ctx, pr.x, pr.y, 1, c, 1);
                }
            }
            for (const e of effects) {
                const k = e.t / e.life; // 0 -> 1 over the effect's life
                const a = 1 - k;
                const c = e.color || "#FFFFFF";
                switch (e.kind) {
                    case "beam":
                        line(ctx, e.x, e.y, e.tx, e.ty, c, a);
                        line(ctx, e.x, e.y - 1, e.tx, e.ty - 1, "#FFFFFF", a * 0.6);
                        if (e.twin) line(ctx, e.x, e.y + 2, e.tx, e.ty + 2, c, a);
                        break;
                    case "bolt":
                        for (let i = 1; i < e.pts.length; i++) line(ctx, e.pts[i - 1].x, e.pts[i - 1].y, e.pts[i].x, e.pts[i].y, c, a);
                        break;
                    case "slash":
                        for (let i = -3; i <= 3; i++) px(ctx, e.x + i, e.y + i * 0.6 * (e.dir || 1) - 2 + k * 3, c, a);
                        for (let i = -2; i <= 2; i++) px(ctx, e.x + i + 1, e.y + i * 0.6 * (e.dir || 1) + k * 3, "#FFFFFF", a * 0.7);
                        break;
                    case "punch":
                    case "smash":
                    case "lunge": {
                        const r = 1 + k * (e.kind === "smash" ? 6 : 4);
                        const col = e.kind === "punch" ? "#FFE14A" : c;
                        for (let i = 0; i < 8; i++) {
                            const ang = (i / 8) * Math.PI * 2;
                            px(ctx, e.x + Math.cos(ang) * r, e.y + Math.sin(ang) * r, col, a);
                        }
                        break;
                    }
                    case "burst":
                    default: {
                        const r = 1 + k * 4;
                        for (let i = 0; i < 6; i++) {
                            const ang = (i / 6) * Math.PI * 2 + 0.3;
                            px(ctx, e.x + Math.cos(ang) * r, e.y + Math.sin(ang) * r, c, a);
                        }
                    }
                }
            }
            ctx.globalAlpha = 1;
            // Floating numbers live in the DOM, positioned in CSS px.
            const { PS } = api.size();
            for (const f of floats) {
                const y = api.top(f.p) * PS - 10 - f.row * 9 - f.t * 14;
                f.el.style.opacity = String(1 - f.t);
                f.el.style.transform = `translate(${Math.round(f.p.x * PS)}px, ${Math.round(y)}px)`;
            }
        }

        return { tick, draw, reset, shake: () => shake, phase: () => phase };
    }

    return {
        TYPE_MOVES, AGENTS, STRONG, WEAK,
        fighterFor, maxHp, cooldown, effectiveness, weatherBoost, missChance, damage, createEngine,
    };
});
