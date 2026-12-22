// Pixel Weather — procedural Web Audio ambient soundscape.
// Off by default, zero bundled audio files, zero network requests.
// Scales soft rain, wind, distant thunder, and night crickets to live weather.
(function () {
    "use strict";

    let ctx = null;
    let master = null;
    let rainGain = null;
    let windGain = null;
    let windFilter = null;
    let enabled = false;
    let volume = 0.35;
    let unlocked = false;
    let cricketTimer = null;
    let lastEnv = { rain: 0, drizzle: 0, wind: 0, thunder: 0, night: false, snow: 0, tempC: 15 };

    function ensureContext() {
        if (ctx) return ctx;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
            ctx = new AC();
        } catch {
            return null;
        }
        master = ctx.createGain();
        master.gain.value = enabled ? volume : 0;
        master.connect(ctx.destination);

        // Shared 3-second noise buffer (pinkish-brown filtered noise).
        const len = ctx.sampleRate * 3;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.997 * b0 + white * 0.029;
            b1 = 0.985 * b1 + white * 0.032;
            b2 = 0.95 * b2 + white * 0.048;
            d[i] = (b0 + b1 + b2 + white * 0.18) * 1.4;
        }

        // Rain loop: warm bandpass noise.
        const rainSrc = ctx.createBufferSource();
        rainSrc.buffer = buf;
        rainSrc.loop = true;
        const rainFilter = ctx.createBiquadFilter();
        rainFilter.type = "bandpass";
        rainFilter.frequency.value = 1100;
        rainFilter.Q.value = 0.55;
        rainGain = ctx.createGain();
        rainGain.gain.value = 0;
        rainSrc.connect(rainFilter);
        rainFilter.connect(rainGain);
        rainGain.connect(master);
        rainSrc.start();

        // Wind loop: slow low bandpass swoosh.
        const windSrc = ctx.createBufferSource();
        windSrc.buffer = buf;
        windSrc.loop = true;
        windFilter = ctx.createBiquadFilter();
        windFilter.type = "bandpass";
        windFilter.frequency.value = 280;
        windFilter.Q.value = 2.2;
        windGain = ctx.createGain();
        windGain.gain.value = 0;
        windSrc.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(master);
        windSrc.start();

        startCrickets();
        return ctx;
    }

    function startCrickets() {
        if (cricketTimer) return;
        cricketTimer = setInterval(() => {
            if (!enabled || !ctx || ctx.state !== "running") return;
            const calm = lastEnv.rain < 0.08 && lastEnv.snow < 0.05 && Math.abs(lastEnv.wind) < 25;
            if (!lastEnv.night || !calm || lastEnv.tempC < 10) return;
            if (Math.random() > 0.45) return;
            chirp();
        }, 1800);
    }

    function chirp() {
        if (!ctx || !master) return;
        const now = ctx.currentTime;
        const freq = 3800 + Math.random() * 500;
        const pulses = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < pulses; i++) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(freq, now + i * 0.065);
            g.gain.setValueAtTime(0, now + i * 0.065);
            g.gain.linearRampToValueAtTime(0.025, now + i * 0.065 + 0.012);
            g.gain.linearRampToValueAtTime(0, now + i * 0.065 + 0.05);
            osc.connect(g);
            g.connect(master);
            osc.start(now + i * 0.065);
            osc.stop(now + i * 0.065 + 0.055);
        }
    }

    function unlock() {
        unlocked = true;
        if (!enabled) return;
        const c = ensureContext();
        if (c && c.state === "suspended") c.resume().catch(() => {});
        applyMix();
    }

    function configure(opts) {
        enabled = !!(opts && opts.enabled);
        if (opts && Number.isFinite(opts.volume)) volume = Math.max(0, Math.min(1, opts.volume));
        if (enabled && unlocked) {
            const c = ensureContext();
            if (c && c.state === "suspended") c.resume().catch(() => {});
        }
        if (master && ctx) {
            master.gain.setTargetAtTime(enabled ? volume : 0, ctx.currentTime, 0.25);
        }
        applyMix();
    }

    function update(env) {
        lastEnv = { ...lastEnv, ...env };
        applyMix();
    }

    function applyMix() {
        if (!ctx || !rainGain || !windGain || !windFilter) return;
        const now = ctx.currentTime;
        const rainLvl = enabled ? Math.min(1, (lastEnv.rain || 0) * 0.65 + (lastEnv.drizzle || 0) * 0.15) : 0;
        const windNorm = Math.min(1, Math.abs(lastEnv.wind || 0) / 55);
        const windLvl = enabled ? windNorm * windNorm * 0.55 : 0;
        rainGain.gain.setTargetAtTime(rainLvl, now, 0.35);
        windGain.gain.setTargetAtTime(windLvl, now, 0.45);
        windFilter.frequency.setTargetAtTime(180 + windNorm * 520, now, 0.6);
    }

    /** Soft distant thunder rumble triggered by lightning strikes. */
    function thunder(strength = 1) {
        if (!enabled || !ctx || ctx.state !== "running" || !master) return;
        const now = ctx.currentTime;
        const dur = 1.6 + Math.random() * 1.4;
        const len = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let lp = 0;
        for (let i = 0; i < len; i++) {
            const env = Math.pow(1 - i / len, 1.8) * Math.min(1, i / (ctx.sampleRate * 0.08));
            lp = lp * 0.96 + (Math.random() * 2 - 1) * 0.04;
            d[i] = lp * env * 14;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 140 + Math.random() * 90;
        const g = ctx.createGain();
        g.gain.setValueAtTime(Math.max(0.1, Math.min(0.9, strength * 0.65)), now);
        src.connect(filter);
        filter.connect(g);
        g.connect(master);
        src.start(now + 0.15 + Math.random() * 0.35);
    }

    // Unlock audio on the first pointer/key interaction anywhere in the webview.
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });

    window.PW_AUDIO = { configure, update, thunder, unlock };
})();
