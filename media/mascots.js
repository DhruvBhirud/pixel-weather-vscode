// Pixel Weather — built-in AI mascot pets.
// Original pixel-art characters inspired by AI assistants, drawn here as text grids
// so they ship with the extension and work offline. Each grid row is one pixel row;
// "." is transparent and every other character is a key into the palette. Sprites
// face left, like the other pet sprites (pets.js flips them when walking right).
// Shared by the extension host (names, validation) and the webview (rendering).
(function (root, factory) {
    if (typeof module === "object" && module.exports) module.exports = factory();
    else root.PW_MASCOTS = factory();
})(typeof self !== "undefined" ? self : this, function () {
    "use strict";

    /**
     * label: shown in pickers and tooltips.
     * frames: one or two grids; with one grid the second frame is generated
     *   (a one-pixel bob), so walkers step and floaters hover.
     * float: true for characters that hover instead of walking on legs.
     * halo: true for dark characters; a soft light edge keeps them visible against
     *   dark ground, buildings and night skies.
     * group: "ai" (default) or "meme"; the Add a Pet menu lists each group on its own.
     */
    const MASCOTS = {
        // Clawd, the Claude Code pixel critter.
        claude: {
            label: "Claude",
            palette: { o: "#D97757", d: "#B5573A", k: "#1B1B1B" },
            frames: [
                [
                    "..oooooooooo..",
                    "..oooooooooo..",
                    "..ookooookoo..",
                    "..ookooookoo..",
                    "oooooooooooooo",
                    "oooooooooooooo",
                    "..oooooooooo..",
                    "..dddddddddd..",
                    "..o.o....o.o..",
                    "..o.o....o.o..",
                ],
                [
                    "..............",
                    "..oooooooooo..",
                    "..oooooooooo..",
                    "..ookooookoo..",
                    "..ookooookoo..",
                    "oooooooooooooo",
                    "oooooooooooooo",
                    "..dddddddddd..",
                    "...o.o..o.o...",
                    "...o.o..o.o...",
                ],
            ],
        },
        // A concave four-point sparkle with a diagonal blue-to-rose gradient.
        gemini: {
            label: "Gemini",
            float: true,
            palette: { a: "#3F8CF0", b: "#5E87E4", c: "#8A7CD2", d: "#B06FA8", e: "#D0667A", k: "#14142A" },
            frames: [
                [
                    "........b........",
                    "........b........",
                    "........b........",
                    ".......bbb.......",
                    "......bbbcc......",
                    ".....bbbcccc.....",
                    "....bbbcccccc....",
                    "...bbbkccckccd...",
                    "bbbbbckccckcddddd",
                    "...bcccccccddd...",
                    "....ccccccddd....",
                    ".....ccccddd.....",
                    "......ccddd......",
                    ".......ddd.......",
                    "........d........",
                    "........d........",
                    "........d........",
                ],
            ],
        },
        // Meta AI's gradient ring around a dark face, with a small spark on top.
        muse: {
            label: "Muse",
            float: true,
            palette: { c: "#0064E0", v: "#A33BFF", p: "#FF3D9A", n: "#161A33", w: "#F4F6FF", y: "#FFF1A8" },
            frames: [
                [
                    ".......y.......",
                    "......yyy......",
                    ".......y.......",
                    ".....ccccc.....",
                    "...ccccccccv...",
                    "..ccccccccvvv..",
                    ".cccccnnncvvvv.",
                    ".ccccnnnnnvvvv.",
                    "ccccnnnnnnnvvvv",
                    "cccnnwnnnwnnvvv",
                    "cccnnwnnnwnnvvv",
                    "cccnnnnnnnnnvvv",
                    "ccccnnnnnnnvvvv",
                    ".ccccnnnnnpvvv.",
                    ".cccppnnnpppvv.",
                    "..cpppppppppp..",
                    "...ppppppppp...",
                    ".....ppppp.....",
                ],
            ],
        },
        // The hexagonal knot as a body, with a face in the white centre.
        chatgpt: {
            label: "ChatGPT",
            halo: true,
            palette: { k: "#1B1B1B", w: "#FFFFFF" },
            frames: [
                [
                    "......kkk......",
                    "....kkk.kkk....",
                    "..kkk.k.k.kkk..",
                    ".kk..kk.kk..kk.",
                    ".k..kkwwwkk..k.",
                    ".k.kkwwwwwkk.k.",
                    ".kkkwkwwwkwkkk.",
                    ".k.kwkwwwkwk.k.",
                    ".kkkwwwwwwwkkk.",
                    ".k.kkwwkwwkk.k.",
                    ".k..kkwwwkk..k.",
                    ".kk..kk.kk..kk.",
                    "..kkk.k.k.kkk..",
                    "....kkk.kkk....",
                    "......kkk......",
                    "....kk...kk....",
                ],
                [
                    "...............",
                    "......kkk......",
                    "....kkk.kkk....",
                    "..kkk.k.k.kkk..",
                    ".kk..kk.kk..kk.",
                    ".k..kkwwwkk..k.",
                    ".k.kkwwwwwkk.k.",
                    ".kkkwkwwwkwkkk.",
                    ".k.kwkwwwkwk.k.",
                    ".kkkwwwwwwwkkk.",
                    ".k.kkwwkwwkk.k.",
                    ".k..kkwwwkk..k.",
                    ".kk..kk.kk..kk.",
                    "..kkk.k.k.kkk..",
                    "....kkk.kkk....",
                    ".....kk.kk.....",
                ],
            ],
        },
        // Goggles up on the helmet, a light face with two tall eyes, headphone ears.
        copilot: {
            label: "Copilot",
            halo: true,
            palette: { k: "#24292F", g: "#57606A", w: "#D0D7DE", f: "#EAEEF2", p: "#8957E5" },
            frames: [
                [
                    "...kkkkkkkkkk...",
                    "..kggggkkggggk..",
                    ".kgwgggkkgwgggk.",
                    ".kggggkkkkggggk.",
                    "kkkkkkkkkkkkkkkk",
                    "kpkffffffffffkpk",
                    "kpkffkffffkffkpk",
                    "kpkffkffffkffkpk",
                    ".kkffffffffffkk.",
                    "..kkkffffffkkk..",
                    "....kkkkkkkk....",
                    "....kk....kk....",
                ],
                [
                    "................",
                    "...kkkkkkkkkk...",
                    "..kggggkkggggk..",
                    ".kgwgggkkgwgggk.",
                    ".kggggkkkkggggk.",
                    "kkkkkkkkkkkkkkkk",
                    "kpkffffffffffkpk",
                    "kpkffkffffkffkpk",
                    "kpkffkffffkffkpk",
                    ".kkffffffffffkk.",
                    "..kkkffffffkkk..",
                    ".....kk..kk.....",
                ],
            ],
        },
        // The front-facing llama, black outline on white.
        ollama: {
            label: "Ollama",
            palette: { k: "#1B1B1B", w: "#FFFFFF" },
            frames: [
                [
                    "..kk......kk..",
                    ".kwk......kwk.",
                    ".kwk......kwk.",
                    ".kwk......kwk.",
                    ".kwkkkkkkkkwk.",
                    ".kwwwwwwwwwwk.",
                    "kwwwkwwwwkwwwk",
                    "kwwwkwwwwkwwwk",
                    "kwwwwwwwwwwwwk",
                    ".kwwwkkkkwwwk.",
                    "..kwkwwwwkwk..",
                    "..kwkwkkwkwk..",
                    "..kwwkwwkwwk..",
                    "...kwkkkkwk...",
                    "...kwwwwwwk...",
                    "..kwwwwwwwwk..",
                    "..kwkwwwwkwk..",
                    "..kk.k..k.kk..",
                ],
                [
                    "..............",
                    "..kk......kk..",
                    ".kwk......kwk.",
                    ".kwk......kwk.",
                    ".kwk......kwk.",
                    ".kwkkkkkkkkwk.",
                    ".kwwwwwwwwwwk.",
                    "kwwwkwwwwkwwwk",
                    "kwwwkwwwwkwwwk",
                    "kwwwwwwwwwwwwk",
                    ".kwwwkkkkwwwk.",
                    "..kwkwwwwkwk..",
                    "..kwkwkkwkwk..",
                    "..kwwkwwkwwk..",
                    "...kwkkkkwk...",
                    "...kwwwwwwk...",
                    "..kwwwwwwwwk..",
                    "...kk.kk.kk...",
                ],
            ],
        },
        // The blue whale, tail raised and curling forward.
        deepseek: {
            label: "DeepSeek",
            float: true,
            palette: { b: "#4D6BFE", l: "#8FA6FF", w: "#FFFFFF" },
            frames: [
                [
                    "...........bb.....",
                    "..........bbbb.bb.",
                    "...........bbbbbb.",
                    "..............bbb.",
                    "....bbbbbbb...bbb.",
                    "..bbbbbbbbbbbbbbb.",
                    ".bbwbbbbbbbbbbbb..",
                    "bbbbbbbbbbbbbbb...",
                    "bllllllbbbbbbb....",
                    ".llllllllbbb......",
                    "...lllll..........",
                ],
            ],
        },
        // The hugging face, with both hands in front.
        huggingface: {
            label: "Hugging Face",
            float: true,
            palette: { y: "#FFD21E", o: "#FF9D0B", k: "#3A2A10", r: "#F05A5A", w: "#FFFFFF" },
            frames: [
                [
                    ".....yyyyyy.....",
                    "...yyyyyyyyyy...",
                    "..yyyyyyyyyyyy..",
                    ".yyyyyyyyyyyyyy.",
                    ".yyykkyyyykkyyy.",
                    "yyyykwyyyykwyyyy",
                    "yyyykkyyyykkyyyy",
                    "yyyyyyyyyyyyyyyy",
                    "yyykkkkkkkkkkyyy",
                    "yyyykkkrrkkkyyyy",
                    "oooyykkkkkkyyooo",
                    "oooooyyyyyyooooo",
                    ".ooooyyyyyyoooo.",
                    "..oo..yyyy..oo..",
                ],
            ],
        },
        // Le Chat as a cat in Mistral's yellow-to-red bands.
        mistral: {
            label: "Le Chat",
            palette: { 1: "#FFD800", 2: "#FFAF00", 3: "#FF8205", 4: "#FA500F", 5: "#E10500", k: "#1B1B1B", p: "#E10500" },
            frames: [
                [
                    "1..1..........",
                    "1111.........1",
                    "2k22........2.",
                    "2222.......2..",
                    "p333333333333.",
                    ".33333333333..",
                    ".44444444444..",
                    ".4.4....4.4...",
                    ".5.5....5.5...",
                ],
                [
                    "..............",
                    "1..1..........",
                    "2222.........2",
                    "2k22........2.",
                    "3333.......3..",
                    "p333333333333.",
                    ".44444444444..",
                    ".44444444444..",
                    "..5.5..5.5....",
                ],
            ],
        },
        // A dark disc in a broken ring, crossed by the slash.
        grok: {
            label: "Grok",
            float: true,
            palette: { k: "#111111", w: "#F2F2F2", e: "#7FD4FF" },
            frames: [
                [
                    "..............w",
                    ".....wwwww...w.",
                    "...wwwkkkw..w..",
                    "..wwkkkkkkkw...",
                    "..wkkkkkkkwk...",
                    ".wwkekkekwkkww.",
                    ".wkkekkewkkkkw.",
                    ".wkkkkkwkkkkkw.",
                    ".wkkkkwkkkkkkw.",
                    ".wwkkwkkkkkkww.",
                    "...kwkkkkkkkw..",
                    "...wkkkkkkkww..",
                    "..w..wkkkwww...",
                    ".w...wwwww.....",
                    "w..............",
                ],
            ],
        },
        // One wire bent into nested loops, eyes and brows on the top bend.
        clippy: {
            label: "Clippy",
            palette: { g: "#B4BCC4", d: "#7D868F", k: "#1B1B1B", w: "#FFFFFF" },
            frames: [
                [
                    "...ggggg...",
                    "..g.....g..",
                    "kkk.....kkk",
                    "www.....www",
                    "wkw.ggg.wkw",
                    "www.g.g.www",
                    ".g..g.g..g.",
                    ".g..g.g..g.",
                    ".g..g.g..g.",
                    ".g..g.g..g.",
                    ".g..g.g..g.",
                    ".g..g.g..g.",
                    ".g..g.g..g.",
                    ".g..g.d..g.",
                    ".g..g....g.",
                    "..g..g..g..",
                    "...ggggg...",
                ],
            ],
        },
        // The geometric book mark, with a face on its middle panel.
        perplexity: {
            label: "Perplexity",
            float: true,
            palette: { t: "#20808D", d: "#0B3B40", e: "#FFFFFF" },
            frames: [
                [
                    "t.....t.....t",
                    ".t....t....t.",
                    "..t...t...t..",
                    "...t..t..t...",
                    "....t.t.t....",
                    "ttttttttttttt",
                    "tddddtttddddt",
                    "tdddtdtdtdddt",
                    "tddtdetetdddt",
                    "tdtdddtdddtdt",
                    "ttddddtddddtt",
                    "ttttttttttttt",
                    "....t.t.t....",
                    "...t..t..t...",
                    "..t...t...t..",
                    ".t....t....t.",
                    "t.....t.....t",
                ],
            ],
        },

        // ---------- Memes: original pixel takes on famous animal memes ----------
        // Drawn from scratch here, not traced from any photo or video. `meme.act` is the
        // signature move pets.js plays now and then (and on a tap); `meme.quips` are what
        // it says, with `rain` lines used instead while it rains.

        // A crying cat in a banana costume.
        bananacat: {
            label: "Banana Cat",
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
            group: "meme",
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
    };

    // Other spellings people type, after normalising (lower case, spaces -> "-").
    const ALIASES = {
        "claude-code": "claude",
        clawd: "claude",
        anthropic: "claude",
        bard: "gemini",
        "google-gemini": "gemini",
        "muse-spark": "muse",
        "meta-ai": "muse",
        meta: "muse",
        openai: "chatgpt",
        gpt: "chatgpt",
        "chat-gpt": "chatgpt",
        "github-copilot": "copilot",
        llama: "ollama",
        whale: "deepseek",
        "hugging-face": "huggingface",
        hf: "huggingface",
        "le-chat": "mistral",
        lechat: "mistral",
        xai: "grok",
        clippit: "clippy",
        pplx: "perplexity",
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
    };

    /** The mascot key for what a user typed, or "" when it is not a built-in mascot. */
    function resolve(input) {
        const s = String(input == null ? "" : input)
            .trim()
            .toLowerCase()
            .replace(/^ai:/, "")
            .replace(/[\s_.]+/g, "-");
        const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
        if (own(MASCOTS, s)) return s;
        return own(ALIASES, s) ? ALIASES[s] : "";
    }

    function groupOf(key) {
        return (MASCOTS[key] && MASCOTS[key].group) || "ai";
    }

    /** Every mascot, or only one group ("ai" or "meme"). */
    function list(group) {
        return Object.keys(MASCOTS)
            .filter((key) => !group || groupOf(key) === group)
            .map((key) => ({ key, label: MASCOTS[key].label, group: groupOf(key) }));
    }

    /** Both animation frames as grids of equal size (the second one generated if missing). */
    function frames(key) {
        const m = MASCOTS[key];
        if (!m) return [];
        if (m.frames.length > 1) return m.frames;
        const a = m.frames[0];
        const blank = ".".repeat(a[0].length);
        // Floaters hover one pixel up and sink back; single-grid walkers bob.
        return [a.slice(1).concat([blank]), a];
    }

    /** Render each frame to a PNG data URL, `px` screen pixels per art pixel (browser only). */
    function toDataUrls(key, px) {
        const m = MASCOTS[key];
        if (!m || typeof document === "undefined") return [];
        // The halo needs one spare pixel at the sides and top; none at the bottom, so
        // the feet still touch the ground.
        const pad = m.halo ? 1 : 0;
        return frames(key).map((grid) => {
            const w = grid[0].length;
            const h = grid.length;
            const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < w && grid[y][x] !== ".";
            const c = document.createElement("canvas");
            c.width = (w + pad * 2) * px;
            c.height = (h + pad) * px;
            const g = c.getContext("2d");
            if (pad) {
                g.fillStyle = "rgba(255, 255, 255, 0.55)";
                for (let y = -1; y < h; y++) {
                    for (let x = -1; x <= w; x++) {
                        if (solid(x, y)) continue;
                        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
                            g.fillRect((x + pad) * px, (y + pad) * px, px, px);
                        }
                    }
                }
            }
            grid.forEach((row, y) => {
                for (let x = 0; x < row.length; x++) {
                    const col = m.palette[row[x]];
                    if (!col) continue;
                    g.fillStyle = col;
                    g.fillRect((x + pad) * px, (y + pad) * px, px, px);
                }
            });
            return c.toDataURL("image/png");
        });
    }

    return { MASCOTS, ALIASES, resolve, list, groupOf, frames, toDataUrls };
});
