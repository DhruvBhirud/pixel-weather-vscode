// Pixel Weather — mascot pack: Memes.
// Original pixel takes on famous animal memes, drawn from scratch here, not traced
// from any photo or video. `meme.act` is the signature move companions.js plays now and
// then (and on a tap); `meme.quips` are what it says, with `rain` lines used
// instead while it rains.
// Loaded before mascots.js: in the webview it adds itself to PW_MASCOT_PACKS;
// in Node (extension host, tests) mascots.js requires it.
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else (root.PW_MASCOT_PACKS = root.PW_MASCOT_PACKS || []).push(factory());
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    return {
        group: "meme",
        category: "meme",
        label: "Memes",
        item: "Meme",
        icon: "smiley",
        detail: "Banana Cat, Huh Cat, Spinning Cat, Chipi Cat, Floppa and more. Work offline; each has its own move.",
        mascots: {
            // A crying cat in a banana costume.
            bananacat: {
                label: "Banana Cat",
                meme: { act: "cry", quips: ["😭", "bananaaa…", "😿"], rain: ["😭😭", "😿"] },
                palette: { s: "#5A3D22", y: "#F6D53B", Y: "#D9AE22", w: "#F2EEE6", k: "#1B1B1B", t: "#7FCBFF", m: "#B2475B" },
                frames: [
                    [
                        ".......ss.......",
                        ".......yy.......",
                        "......yyyy......",
                        ".....yyyyyy.....",
                        "....yyyyyyyy....",
                        "...yyywwwwyyy...",
                        "...yywwwwwwyy...",
                        "..yywwwwwwwwyy..",
                        "..yywkkwwkkwyy..",
                        "..yywkkwwkkwyy..",
                        "..yytwwmmwwtyy..",
                        "..yytwmmmmwtyy..",
                        "...yywwwwwwyy...",
                        "...YyyyyyyyyY...",
                        "....YyyyyyyY....",
                        "....ww....ww....",
                    ],
                    [
                        ".......ss.......",
                        ".......yy.......",
                        "......yyyy......",
                        ".....yyyyyy.....",
                        "....yyyyyyyy....",
                        "...yyywwwwyyy...",
                        "...yywwwwwwyy...",
                        "..yywwwwwwwwyy..",
                        "..yywkkwwkkwyy..",
                        "..yywkkwwkkwyy..",
                        "..yywwwmmwwwyy..",
                        "..yytwmmmmwtyy..",
                        "...ytwwwwwwty...",
                        "...YyyyyyyyyY...",
                        "....YyyyyyyY....",
                        "...ww......ww...",
                    ],
                ],
            },
            // A wide-eyed tabby that cannot believe what it just heard.
            huhcat: {
                label: "Huh Cat",
                meme: { act: "pop", quips: ["HUH?", "huh?!", "HUH"] },
                palette: { g: "#A9A9A9", G: "#6E6E6E", w: "#EEEEEE", k: "#151515", i: "#B8D45A", p: "#E8A0AE" },
                frames: [
                    [
                        ".g..........g.",
                        ".gg........gg.",
                        ".gpgg.GG.ggpg.",
                        ".ggggGggGgggg.",
                        "gggggggggggggg",
                        "ggiiiggggiiigg",
                        "ggikiggggikigg",
                        "ggiiiggggiiigg",
                        "gggggwppwggggg",
                        "ggggwwkkwwgggg",
                        ".gggwwwwwwggg.",
                        "..gggggggggg..",
                        "..gGgggggggGg.",
                        "..gggwwwwggg..",
                        "..ww.gggg.ww..",
                    ],
                ],
            },
            // A black and white loaf of a cat that spins to music.
            spincat: {
                label: "Spinning Cat",
                halo: true,
                meme: { act: "spin", quips: ["♪", "♪♫", "♫"] },
                palette: { k: "#1E1E22", w: "#F2F2F2", p: "#E8A0AE", e: "#D9E07A" },
                frames: [
                    [
                        ".k..........k.",
                        ".kk........kk.",
                        ".kpk......kpk.",
                        ".kkkkkkkkkkkk.",
                        "kkkkkkkkkkkkkk",
                        "kkkekkkkkkekkk",
                        "kkkkkwwwwkkkkk",
                        "kkkkwwppwwkkkk",
                        "kkkkwwwwwwkkkk",
                        "kkkkkwwwwkkkkk",
                        "kkkkkkwwkkkkkk",
                        ".kwwkkkkkkwwk.",
                    ],
                ],
            },
            // A white cat with grey patches that dances on the spot.
            chipicat: {
                label: "Chipi Cat",
                meme: { act: "hop", quips: ["chipi chipi ♪", "chapa chapa ♪", "♪♫"] },
                palette: { w: "#F5F5F5", s: "#C9C9C9", G: "#8F8F8F", k: "#1B1B1B", p: "#F0A0B0" },
                frames: [
                    [
                        ".G..........w.",
                        ".GG........ww.",
                        ".GpG......wpw.",
                        ".GGGGwwwwwwww.",
                        "GGGGGwwwwwwwww",
                        "GGkGGwwwwwkwww",
                        "wwwwwwppwwwwww",
                        "wwwwwwkkwwwwww",
                        ".wwwwwwwwwwww.",
                        "..ssssssssss..",
                        "..wwwwwwwwww..",
                        "..wwwwwwwwww..",
                        "..ww......ww..",
                    ],
                    [
                        ".G..........w.",
                        ".GG........ww.",
                        ".GpG......wpw.",
                        ".GGGGwwwwwwww.",
                        "GGGGGwwwwwwwww",
                        "GGkGGwwwwwkwww",
                        "wwwwwwppwwwwww",
                        "wwwwwwkkwwwwww",
                        "wwwwwwwwwwwwww",
                        "w.ssssssssss.w",
                        "..wwwwwwwwww..",
                        "..wwwwwwwwww..",
                        "...ww....ww...",
                    ],
                ],
            },
            // A caracal with tall black ear tufts and a serious face.
            floppa: {
                label: "Floppa",
                meme: { act: "pop", quips: ["…", "*hiss*", "🍽️?"] },
                palette: { t: "#C99A62", T: "#A97C48", k: "#1B1B1B", w: "#F1E6D6", p: "#C97A6A" },
                frames: [
                    [
                        ".k..........k.",
                        ".k..........k.",
                        ".tk........kt.",
                        ".tt........tt.",
                        ".ttt......ttt.",
                        ".tttttttttttt.",
                        "tttttttttttttt",
                        "tttkkttttkkttt",
                        "ttTktwwwwtkTtt",
                        "tttTwwppwwTttt",
                        "ttttwwwwwwtttt",
                        ".ttttwwwwtttt.",
                        "..tttttttttt..",
                        "..tTttttttTt..",
                        "..tttwwwwttt..",
                        "..ww......ww..",
                    ],
                ],
            },
            // A masked raccoon that spins to its favourite song.
            raccoon: {
                label: "Dancing Raccoon",
                meme: { act: "spin", quips: ["♪ Pedro ♪", "♪♫", "♫"] },
                palette: { g: "#9C9CA4", G: "#6E6E78", w: "#EDEDED", k: "#1B1B1B", K: "#3A3A42" },
                frames: [
                    [
                        ".G........G...",
                        ".GG......GG...",
                        ".gggggggggg...",
                        "gwwwggggwwwg..",
                        "gKKKKggKKKKg.K",
                        "gKwkKggKkwKgKK",
                        "gKKKKwwKKKKggg",
                        "ggwwwwwwwwggKK",
                        ".gwwwkkwwwg.gg",
                        "..gwwwwwwg.KK.",
                        "..gggggggggg..",
                        ".gGggggggggG..",
                        ".gggwwwwggg...",
                        ".ww......ww...",
                    ],
                ],
            },
            // A golden hamster with big teary eyes, very sad, possibly playing the violin.
            hamster: {
                label: "Sad Hamster",
                meme: { act: "cry", quips: ["🎻", "🥺", "🥺🎻"], rain: ["🥺", "🎻"] },
                palette: { o: "#E0A35A", w: "#FBF1E2", k: "#1B1B1B", e: "#FFFFFF", p: "#F2A7B2", t: "#7FCBFF" },
                frames: [
                    [
                        "..o........o..",
                        ".opo......opo.",
                        ".oooooooooooo.",
                        "oooooooooooooo",
                        "oooekooooekooo",
                        "oookkoooookkoo",
                        "ootwwwppwwwtoo",
                        "owwwwwkkwwwwwo",
                        ".wwwwwwwwwwww.",
                        ".owwwwwwwwwwo.",
                        "..oowwwwwwoo..",
                        "...pp....pp...",
                    ],
                    [
                        "..o........o..",
                        ".opo......opo.",
                        ".oooooooooooo.",
                        "oooooooooooooo",
                        "oooekooooekooo",
                        "oookkoooookkoo",
                        "oowwwwppwwwwoo",
                        "owtwwwkkwwwtwo",
                        ".wwwwwwwwwwww.",
                        ".owwwwwwwwwwo.",
                        "..oowwwwwwoo..",
                        "...pp....pp...",
                    ],
                ],
            },
            // A small, shiny baby pygmy hippo that bites first and asks later.
            hippo: {
                label: "Baby Hippo",
                meme: { act: "chomp", quips: ["chomp!", "💢", "CHOMP"], rain: ["💦", "chomp!"] },
                palette: { h: "#8E8790", H: "#6E6770", p: "#E8A6A6", k: "#1B1B1B", w: "#FFFFFF", m: "#C2596A" },
                frames: [
                    [
                        "..hh......hh..",
                        ".hhhhhhhhhhhh.",
                        ".hkhwhhhhhhkh.",
                        "hhhhhhhhhhhhhh",
                        "hpphhhhhhhhpph",
                        "hhhhkhhhhkhhhh",
                        "hhwmmmmmmmmwhh",
                        "hhmmmmmmmmmmhh",
                        "hhhmmmmmmmmhhh",
                        ".hhhhhhhhhhhh.",
                        ".HhhhhhhhhhhH.",
                        ".hh..hhhh..hh.",
                    ],
                    [
                        "..hh......hh..",
                        ".hhhhhhhhhhhh.",
                        ".hkhwhhhhhhkh.",
                        "hhhhhhhhhhhhhh",
                        "hpphhhhhhhhpph",
                        "hhhhkhhhhkhhhh",
                        "hhhhhhhhhhhhhh",
                        "hhhHHHHHHHHhhh",
                        "hhhhhhhhhhhhhh",
                        ".hhhhhhhhhhhh.",
                        ".HhhhhhhhhhhH.",
                        ".hh..hhhh..hh.",
                    ],
                ],
            },
            // A shiba giving the side-eye. Such pixel.
            shiba: {
                label: "Shiba",
                meme: { act: "sideeye", quips: ["wow", "such weather", "very pixel", "much wow"], rain: ["much rain", "such wet", "wow"] },
                palette: { o: "#D9933F", w: "#F6EBDD", k: "#1B1B1B", e: "#FFFFFF" },
                frames: [
                    [
                        ".o..........o.",
                        ".oo........oo.",
                        ".owo......owo.",
                        ".oooooooooooo.",
                        "oowoooooooowoo",
                        "ookeooooookeoo",
                        "oowwwwwwwwwwoo",
                        "owwwwwkkwwwwwo",
                        "owwwwwwwwwwwwo",
                        ".wwwwwkkkwwww.",
                        "..wwwwwwwwww..",
                        "..oowwwwwwoo..",
                        "..oowwwwwwoo..",
                        "..oooooooooo..",
                        "..ww......ww..",
                    ],
                ],
            },
            // A capybara, unbothered, with an orange balanced on its head.
            capybara: {
                label: "Capybara",
                meme: { act: "chill", quips: ["😌", "chill 🍊", "…ok"], rain: ["♨️", "😌"] },
                palette: { c: "#9A6B43", C: "#7A5233", k: "#1B1B1B", n: "#4A3020", o: "#F39A2B", O: "#D07A16", l: "#4FA04A" },
                frames: [
                    [
                        "....l...........",
                        "...ooo..........",
                        "..ooooo.........",
                        "..oOOoo.........",
                        ".cCcccccc.......",
                        "ccccccccccccc...",
                        "ckcccccccccccc..",
                        "cccccccccccccccc",
                        "ncccccccccccccc.",
                        "ccccccccccccccc.",
                        ".cCcc.....cCcc..",
                        ".cc.c.....cc.c..",
                    ],
                ],
            },
        },
        // Signature moves, by the name in `meme.act`. companions.js runs one for `life` seconds
        // (it stops the companion and says a line); `start(p, api)` runs once, `tick(p, a, dt,
        // api)` every frame, `pose(a)` returns { sx, extra } (horizontal scale, extra CSS
        // transform) or null, and `rate(env)` is how often per second it plays on its own.
        // `a` is the move in progress ({ t, life, flipT }); api.jump(p, power) hops.
        acts: {
            spin: {
                life: 1.5,
                // Turn about the vertical axis, never quite edge-on so it doesn't vanish.
                pose: (a) => {
                    const c = Math.cos(a.t * Math.PI * 4);
                    return { sx: (c < 0 ? -1 : 1) * Math.max(0.12, Math.abs(c)), extra: "" };
                },
            },
            pop: {
                life: 1.0,
                start: (p, api) => api.jump(p, 90),
                pose: (a) => ({ sx: 1, extra: ` scale(${(1 + 0.3 * Math.sin((Math.PI * a.t) / a.life)).toFixed(2)})` }),
            },
            // Chipi Cat bounces on the spot.
            hop: {
                life: 1.8,
                tick: (p, a, dt, api) => {
                    if (p.lift === 0) api.jump(p, 95);
                },
            },
            // Banana Cat shivers while it sobs, and cries more often in the rain.
            cry: {
                life: 2.2,
                start: (p) => {
                    p.shiver = 2.2;
                },
                rate: (env) => (env.rain > 0.2 ? 0.2 : 0.07),
            },
            chomp: { life: 1.2 },
            // Shiba glances one way, then the other.
            sideeye: {
                life: 1.6,
                tick: (p, a, dt) => {
                    a.flipT -= dt;
                    if (a.flipT <= 0) {
                        a.flipT = 0.4;
                        p.dir = -p.dir;
                    }
                },
            },
            chill: {
                life: 2.5,
                pose: (a) => ({ sx: 1, extra: ` rotate(${(Math.sin(a.t * 2) * 3).toFixed(1)}deg)` }),
            },
        },

        // How each one fights (battle.js): weapon (accessories.js draws it), defending
        // type, stats and moves.
        fighters: {
            // Memes fight with their own gimmicks; no weapon to hold.
            bananacat: {
                weapon: null, label: "banana peel", type: "grass",
                stats: { hp: 70, atk: 70, def: 60, spd: 75 },
                moves: [{ name: "Banana Peel", fx: "arc", power: 65, type: "grass", color: "#F6D53B" }],
            },
            huhcat: {
                weapon: null, label: "HUH?! shout", type: "psychic",
                stats: { hp: 65, atk: 80, def: 60, spd: 80 },
                moves: [{ name: "HUH?!", fx: "wave", power: 70, type: "psychic", color: "#FFFFFF" }],
            },
            spincat: {
                weapon: null, label: "spin attack", type: "normal",
                stats: { hp: 75, atk: 75, def: 70, spd: 85 },
                moves: [{ name: "Spin Attack", fx: "lunge", power: 65, melee: true, type: "normal" }],
            },
            chipicat: {
                weapon: null, label: "dance of sparkles", type: "fairy",
                stats: { hp: 65, atk: 75, def: 60, spd: 95 },
                moves: [{ name: "Chipi Chipi", fx: "sparkles", power: 60, type: "fairy", color: "#FFE07A" }],
            },
            floppa: {
                weapon: null, label: "pounce", type: "dark",
                stats: { hp: 80, atk: 90, def: 65, spd: 75 },
                moves: [{ name: "Floppa Pounce", fx: "slash", power: 75, melee: true, type: "dark", color: "#C99A62" }],
            },
            raccoon: {
                weapon: null, label: "trash toss", type: "normal",
                stats: { hp: 70, atk: 75, def: 65, spd: 85 },
                moves: [{ name: "Trash Toss", fx: "arc", power: 65, type: "poison", color: "#8A8A90" }],
            },
            hamster: {
                weapon: null, label: "sad violin", type: "normal",
                stats: { hp: 60, atk: 70, def: 75, spd: 70 },
                moves: [{ name: "Sad Violin", fx: "wave", power: 65, type: "psychic", color: "#C8A0FF" }],
            },
            hippo: {
                weapon: null, label: "bite", type: "water",
                stats: { hp: 95, atk: 85, def: 75, spd: 45 },
                moves: [{ name: "Hippo Chomp", fx: "lunge", power: 80, melee: true, type: "water" }],
            },
            shiba: {
                weapon: null, label: "much bark", type: "normal",
                stats: { hp: 70, atk: 80, def: 65, spd: 80 },
                moves: [{ name: "Such Bark", fx: "wave", power: 70, type: "normal", color: "#F6EBDD" }],
            },
            capybara: {
                weapon: null, label: "wave of calm", type: "ground",
                stats: { hp: 100, atk: 60, def: 90, spd: 40 },
                moves: [{ name: "Chill Wave", fx: "stream", power: 65, type: "water", color: "#8FD0FF" }],
            },
        },
        // Other spellings people type, after normalising (lower case, spaces -> "-").
        aliases: {
            "banana-cat": "bananacat",
            banana: "bananacat",
            "huh-cat": "huhcat",
            huh: "huhcat",
            "spinning-cat": "spincat",
            "spin-cat": "spincat",
            maxwell: "spincat",
            "chipi-cat": "chipicat",
            "chipi-chipi": "chipicat",
            "big-floppa": "floppa",
            caracal: "floppa",
            "dancing-raccoon": "raccoon",
            pedro: "raccoon",
            "sad-hamster": "hamster",
            "baby-hippo": "hippo",
            "pygmy-hippo": "hippo",
            "moo-deng": "hippo",
            doge: "shiba",
            capy: "capybara",
        },
    };
});
