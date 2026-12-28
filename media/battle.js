// Pixel Weather — pet fight mode.
// With two or more pets and fight mode on, the pets battle: each has HP, attacks the
// nearest rival on a cooldown set by its speed, and is knocked out at 0 HP. Rounds are
// staged like a film (see the engine): an intro, the fight, a slow-motion finishing
// blow, the winner's celebration, then a countdown to the next round that can be skipped. Character pets fight with moves from their types and their base stats;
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
        tanjiro: {
            weapon: "sword", label: "Water Breathing", type: "water",
            stats: { hp: 85, atk: 88, def: 75, spd: 88 },
            moves: [
                { name: "Water Wheel", fx: "wave", power: 75, type: "water", color: "#38BDF8" },
                { name: "Hinokami Kagura", fx: "slash", power: 90, melee: true, type: "fire", color: "#FF6B2B" },
            ],
        },
        nezuko: {
            weapon: null, label: "Exploding Blood", type: "fire",
            stats: { hp: 92, atk: 90, def: 80, spd: 86 },
            moves: [
                { name: "Exploding Blood", fx: "ball", power: 85, type: "fire", color: "#FF4D94" },
                { name: "Demon Kick", fx: "punch", power: 75, melee: true, type: "fighting" },
            ],
        },
        zenitsu: {
            weapon: "sword", label: "Thunder Breathing", type: "electric",
            stats: { hp: 70, atk: 92, def: 60, spd: 110 },
            moves: [
                { name: "Thunderclap & Flash", fx: "bolt", power: 90, type: "electric", color: "#FFE14A" },
                { name: "Sixfold", fx: "slash", power: 80, melee: true, type: "electric", color: "#FFF07A" },
            ],
        },
        inosuke: {
            weapon: "sword", label: "Beast Breathing", type: "fighting",
            stats: { hp: 86, atk: 92, def: 72, spd: 88 },
            moves: [
                { name: "Crazy Cutting", fx: "slash", power: 85, melee: true, type: "fighting", color: "#7DD3FC" },
                { name: "Pierce", fx: "lunge", power: 75, melee: true, type: "normal" },
            ],
        },
        giyu: {
            weapon: "sword", label: "Dead Calm", type: "water",
            stats: { hp: 90, atk: 90, def: 92, spd: 94 },
            moves: [
                { name: "Dead Calm", fx: "wave", power: 85, type: "water", color: "#2563EB" },
                { name: "Surface Slash", fx: "slash", power: 80, melee: true, type: "water", color: "#60A5FA" },
            ],
        },
        rengoku: {
            weapon: "sword", label: "Flame Breathing", type: "fire",
            stats: { hp: 94, atk: 98, def: 82, spd: 92 },
            moves: [
                { name: "Blazing Universe", fx: "slash", power: 90, melee: true, type: "fire", color: "#F97316" },
                { name: "Rengoku Ninth Form", fx: "beam", power: 95, type: "fire", color: "#FFD43B" },
            ],
        },
        shinobu: {
            weapon: "sword", label: "Insect Breathing", type: "poison",
            stats: { hp: 72, atk: 84, def: 66, spd: 112 },
            moves: [
                { name: "Butterfly Dance", fx: "sparkles", power: 75, type: "poison", color: "#C084FC" },
                { name: "Dragonfly Thrust", fx: "lunge", power: 82, melee: true, type: "bug", color: "#5EEAD4" },
            ],
        },
        tengen: {
            weapon: "sword", label: "Sound Breathing", type: "electric",
            stats: { hp: 92, atk: 94, def: 80, spd: 100 },
            moves: [
                { name: "Roar", fx: "wave", power: 85, type: "electric", color: "#F5C542" },
                { name: "String Performance", fx: "slash", power: 88, melee: true, type: "fire", color: "#FB7185" },
            ],
        },
        mitsuri: {
            weapon: "sword", label: "Love Breathing", type: "fairy",
            stats: { hp: 88, atk: 92, def: 78, spd: 96 },
            moves: [
                { name: "Shivers of First Love", fx: "slash", power: 84, melee: true, type: "fairy", color: "#FF85B3" },
                { name: "Catlove Shower", fx: "sparkles", power: 82, type: "fairy", color: "#86EFAC" },
            ],
        },
        obanai: {
            weapon: "sword", label: "Serpent Breathing", type: "poison",
            stats: { hp: 80, atk: 90, def: 78, spd: 98 },
            moves: [
                { name: "Twisting Serpent", fx: "wave", power: 82, type: "poison", color: "#2DD4BF" },
                { name: "Slithering Fang", fx: "slash", power: 86, melee: true, type: "dark", color: "#E2E8F0" },
            ],
        },
        sanemi: {
            weapon: "sword", label: "Wind Breathing", type: "flying",
            stats: { hp: 92, atk: 98, def: 82, spd: 98 },
            moves: [
                { name: "Dust Whirlwind", fx: "wave", power: 88, type: "flying", color: "#E2E8F0" },
                { name: "Gale Slash", fx: "slash", power: 86, melee: true, type: "flying", color: "#34D399" },
            ],
        },
        muichiro: {
            weapon: "sword", label: "Mist Breathing", type: "ice",
            stats: { hp: 78, atk: 90, def: 74, spd: 108 },
            moves: [
                { name: "Obscuring Clouds", fx: "wave", power: 84, type: "ice", color: "#5EEAD4" },
                { name: "Scattering Mist", fx: "slash", power: 86, melee: true, type: "water", color: "#99F6E4" },
            ],
        },
        gyomei: {
            weapon: "hammer", label: "Stone Breathing", type: "rock",
            stats: { hp: 115, atk: 105, def: 105, spd: 78 },
            moves: [
                { name: "Volcanic Rock", fx: "quake", power: 92, type: "rock", color: "#84CC16" },
                { name: "Upper Smash", fx: "smash", power: 95, melee: true, type: "fighting" },
            ],
        },
        kanao: {
            weapon: "sword", label: "Flower Breathing", type: "grass",
            stats: { hp: 78, atk: 86, def: 74, spd: 102 },
            moves: [
                { name: "Crimson Hanagoromo", fx: "leaves", power: 80, type: "grass", color: "#F472B6" },
                { name: "Equinoctial Eye", fx: "slash", power: 88, melee: true, type: "fairy", color: "#F9A8D4" },
            ],
        },
        genya: {
            weapon: "blaster", label: "Shotgun & Blade", type: "dark",
            stats: { hp: 90, atk: 90, def: 78, spd: 80 },
            moves: [
                { name: "Nichirin Shot", fx: "bullet", power: 85, type: "dark", color: "#F59E0B" },
                { name: "Demon Bite", fx: "lunge", power: 80, melee: true, type: "dark" },
            ],
        },
        muzan: {
            weapon: null, label: "Biokinesis", type: "dark",
            stats: { hp: 120, atk: 108, def: 96, spd: 102 },
            moves: [
                { name: "Blood Whips", fx: "slash", power: 95, melee: true, type: "dark", color: "#DC2626" },
                { name: "Black Blood Brambles", fx: "quake", power: 92, type: "poison", color: "#991B1B" },
            ],
        },
        akaza: {
            weapon: null, label: "Destructive Death", type: "fighting",
            stats: { hp: 104, atk: 104, def: 88, spd: 104 },
            moves: [
                { name: "Compass Needle", fx: "wave", power: 90, type: "ice", color: "#60A5FA" },
                { name: "Air Type", fx: "punch", power: 92, melee: true, type: "fighting" },
            ],
        },
        luffy: {
            weapon: null, label: "Gum-Gum Fruit", type: "fighting",
            stats: { hp: 105, atk: 102, def: 88, spd: 100 },
            moves: [
                { name: "Gum-Gum Pistol", fx: "punch", power: 88, melee: true, type: "fighting" },
                { name: "Red Hawk", fx: "ball", power: 95, type: "fire", color: "#FF5A1F" },
            ],
        },
        zoro: {
            weapon: "sword", label: "Three-Sword Style", type: "steel",
            stats: { hp: 96, atk: 104, def: 88, spd: 92 },
            moves: [
                { name: "Oni Giri", fx: "slash", power: 92, melee: true, type: "steel", color: "#22C55E" },
                { name: "1080 Pound Phoenix", fx: "wave", power: 90, type: "flying", color: "#4ADE80" },
            ],
        },
        nami: {
            weapon: "wand", label: "Clima-Tact", type: "electric",
            stats: { hp: 70, atk: 88, def: 62, spd: 90 },
            moves: [
                { name: "Thunderbolt Tempo", fx: "bolt", power: 90, type: "electric", color: "#FFE14A" },
                { name: "Gust Sword", fx: "wave", power: 72, type: "flying", color: "#7DD3FC" },
            ],
        },
        usopp: {
            weapon: "bow", label: "Kabuto Slingshot", type: "grass",
            stats: { hp: 76, atk: 82, def: 70, spd: 86 },
            moves: [
                { name: "Pop Green", fx: "leaves", power: 78, type: "grass", color: "#4ADE80" },
                { name: "Fire Bird Star", fx: "arrow", power: 86, type: "fire", color: "#F97316" },
            ],
        },
        sanji: {
            weapon: null, label: "Black Leg Style", type: "fire",
            stats: { hp: 90, atk: 98, def: 80, spd: 106 },
            moves: [
                { name: "Diable Jambe", fx: "punch", power: 92, melee: true, type: "fire", color: "#FB923C" },
                { name: "Ifrit Kick", fx: "slash", power: 94, melee: true, type: "fire", color: "#FACC15" },
            ],
        },
        chopper: {
            weapon: null, label: "Rumble Ball", type: "normal",
            stats: { hp: 82, atk: 78, def: 80, spd: 88 },
            moves: [
                { name: "Heavy Gong", fx: "smash", power: 78, melee: true, type: "fighting" },
                { name: "Hoof Dash", fx: "lunge", power: 68, melee: true, type: "normal" },
            ],
        },
        robin: {
            weapon: null, label: "Flower-Flower Fruit", type: "psychic",
            stats: { hp: 82, atk: 88, def: 78, spd: 88 },
            moves: [
                { name: "Cien Fleur", fx: "sparkles", power: 84, type: "psychic", color: "#F472B6" },
                { name: "Clutch", fx: "smash", power: 88, melee: true, type: "dark" },
            ],
        },
        franky: {
            weapon: "raygun", label: "SUPER Cyborg", type: "steel",
            stats: { hp: 108, atk: 96, def: 102, spd: 66 },
            moves: [
                { name: "Radical Beam", fx: "beam", power: 96, type: "electric", color: "#38BDF8" },
                { name: "Strong Right", fx: "punch", power: 86, melee: true, type: "steel" },
            ],
        },
        brook: {
            weapon: "sword", label: "Soul Solid", type: "ice",
            stats: { hp: 78, atk: 86, def: 70, spd: 108 },
            moves: [
                { name: "Hanauta Sancho", fx: "slash", power: 86, melee: true, type: "ice", color: "#BAE6FD" },
                { name: "Soul Parade", fx: "wave", power: 80, type: "ghost", color: "#C4B5FD" },
            ],
        },
        jinbe: {
            weapon: null, label: "Fish-Man Karate", type: "water",
            stats: { hp: 112, atk: 96, def: 96, spd: 76 },
            moves: [
                { name: "Vagabond Drill", fx: "stream", power: 92, type: "water", color: "#38BDF8" },
                { name: "Shark Skin Palm", fx: "punch", power: 88, melee: true, type: "water" },
            ],
        },
        ace: {
            weapon: null, label: "Flame-Flame Fruit", type: "fire",
            stats: { hp: 90, atk: 100, def: 76, spd: 96 },
            moves: [
                { name: "Fire Fist", fx: "ball", power: 94, type: "fire", color: "#F97316" },
                { name: "Flame Emperor", fx: "beam", power: 98, type: "fire", color: "#FACC15" },
            ],
        },
        shanks: {
            weapon: "sword", label: "Conqueror's Haki", type: "dark",
            stats: { hp: 112, atk: 110, def: 98, spd: 104 },
            moves: [
                { name: "Divine Departure", fx: "slash", power: 100, melee: true, type: "dark", color: "#DC2626" },
                { name: "Haki Burst", fx: "wave", power: 94, type: "psychic", color: "#EF4444" },
            ],
        },
        law: {
            weapon: "sword", label: "Op-Op Fruit", type: "psychic",
            stats: { hp: 92, atk: 98, def: 84, spd: 100 },
            moves: [
                { name: "ROOM: Shambles", fx: "wave", power: 86, type: "psychic", color: "#38BDF8" },
                { name: "Gamma Knife", fx: "slash", power: 95, melee: true, type: "electric", color: "#22D3EE" },
            ],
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
     * Returns { miss, dmg, eff, boost, crit }; a critical hit (1 in 16) deals 1.5x.
     */
    function damage(att, def, move, env, rnd = Math.random) {
        if (rnd() < missChance(env)) return { miss: true, dmg: 0, eff: 1, boost: 1, crit: false };
        const eff = effectiveness(move.type, def.types);
        const boost = weatherBoost(move.type, env);
        const stab = att.types.includes(move.type) ? 1.25 : 1;
        const base = (22 * move.power * att.stats.atk) / def.stats.def / 50 + 2;
        const roll = 0.85 + rnd() * 0.15;
        const crit = rnd() < CRIT_CHANCE;
        const dmg = Math.max(1, Math.round(base * eff * boost * stab * roll * (crit ? 1.5 : 1)));
        return { miss: false, dmg, eff, boost, crit };
    }

    // ---------- fight HUD wording ----------
    // English by default. The Hindi, Marathi and Sanskrit options keep the English words but
    // write them in Devanagari, the way Hinglish is typed ("K.O." -> "के.ओ.", "FIGHT!" ->
    // "फाइट!"), with Devanagari digits (pixelWeather.pets.fightLanguage). Each follows its
    // own spelling habits: Marathi long vowels and व्ह for "v" (राऊंड, इफेक्टिव्ह), and
    // Sanskrit-style halant endings and class nasals (राउण्ड्, फाइट्). Pet and move names
    // stay as they are.
    const LANGS = ["english", "hindi", "marathi", "sanskrit"];
    const STRINGS = {
        english: {
            round: "ROUND {n}", roundSub: "Round {n}", fight: "FIGHT!", ko: "K.O.!", down: "{name} is down!",
            wins: "{name} wins!", draw: "Draw!", miss: "Miss", dodge: "Dodge!", crit: "Critical!",
            superEff: "Super effective!", notEff: "Not very effective", next: "Next round in {n}s",
            skip: "Skip", skipTitle: "Start the next round now",
        },
        hindi: {
            round: "राउंड {n}", roundSub: "राउंड {n}", fight: "फाइट!", ko: "के.ओ.!", down: "{name} इज़ डाउन!",
            wins: "{name} विन्स!", draw: "ड्रॉ!", miss: "मिस", dodge: "डॉज!", crit: "क्रिटिकल!",
            superEff: "सुपर इफेक्टिव!", notEff: "नॉट वेरी इफेक्टिव", next: "नेक्स्ट राउंड इन {n} सेकंड्स",
            skip: "स्किप", skipTitle: "स्टार्ट द नेक्स्ट राउंड नाउ",
        },
        marathi: {
            round: "राऊंड {n}", roundSub: "राऊंड {n}", fight: "फाईट!", ko: "के.ओ.!", down: "{name} इज डाऊन!",
            wins: "{name} विन्स!", draw: "ड्रॉ!", miss: "मिस", dodge: "डॉज!", crit: "क्रिटिकल!",
            superEff: "सुपर इफेक्टिव्ह!", notEff: "नॉट व्हेरी इफेक्टिव्ह", next: "नेक्स्ट राऊंड इन {n} सेकंड्स",
            skip: "स्किप", skipTitle: "स्टार्ट द नेक्स्ट राऊंड नाऊ",
        },
        sanskrit: {
            round: "राउण्ड् {n}", roundSub: "राउण्ड् {n}", fight: "फाइट्!", ko: "के.ओ.!", down: "{name} इज् डाउन्!",
            wins: "{name} विन्स्!", draw: "ड्रॉ!", miss: "मिस्", dodge: "डॉज्!", crit: "क्रिटिकल्!",
            superEff: "सुपर् इफेक्टिव्!", notEff: "नॉट् वेरी इफेक्टिव्", next: "नेक्स्ट् राउण्ड् इन् {n} सेकण्ड्स्",
            skip: "स्किप्", skipTitle: "स्टार्ट् द नेक्स्ट् राउण्ड् नाउ",
        },
    };

    /** Write a number in the language's digits (Devanagari ०-९ for the Indian languages). */
    function digits(lang, n) {
        const str = String(n);
        if (!lang || lang === "english" || !STRINGS[lang]) return str;
        return str.replace(/[0-9]/g, (d) => String.fromCharCode(0x0966 + Number(d)));
    }

    /** A HUD phrase in `lang` (English when unknown), with {name} and {n} filled in. */
    function phrase(lang, key, vars) {
        const table = STRINGS[lang] || STRINGS.english;
        const text = table[key] || STRINGS.english[key] || key;
        return text.replace(/\{(\w+)\}/g, (_, k) => {
            const v = vars && vars[k] != null ? vars[k] : "";
            return k === "n" ? digits(lang, v) : String(v);
        });
    }

    // ---------- engine ----------
    // The engine is a small film director. Each round runs:
    //   intro (letterbox, "ROUND n", "FIGHT!") -> fight -> finish (slow motion after the
    //   last knockout) -> victory (the winner celebrates) -> respawn (a countdown the user
    //   can skip) -> intro of the next round.
    // Hits freeze the action for a few frames (hit-stop), knock the target back, and
    // shake the camera; big moves wind up first, and a fighter low on HP can let loose
    // one super move per round. It keeps no DOM of its own: the webview draws its state
    // (hud(), floats()), so the round logic runs in the node tests too.

    /** Seconds each phase lasts (respawn is the default; the user can change it). */
    const TIMING = { intro: 2.4, finish: 1.8, victory: 3.2, respawn: 15 };
    const SLOW_MOTION = 0.3; // game speed during the finishing blow
    const SUPER_AT = 0.35; // HP fraction that unlocks the super move
    const CRIT_CHANCE = 1 / 16;

    /** A faster fighter sometimes sidesteps a slower one's attack. */
    function dodgeChance(att, def) {
        return clamp(0.04 + (def.stats.spd - att.stats.spd) / 400, 0.02, 0.18);
    }

    /** Wind-up before an attack: big moves take longer to charge, a super longest. */
    function windUp(move) {
        if (move.super) return 0.8;
        return move.power >= 90 ? 0.45 : 0.22;
    }

    /**
     * api: { size() -> {W, H, PS}, center(p) -> {x, y} in art px, top(p) -> art y of the
     * head, groundAt(x) -> art y, jump(p, power), say(p, text, secs), name(p) }.
     */
    function createEngine(api) {
        let projectiles = [];
        let effects = [];
        let floats = [];
        let pending = [];
        let phase = "intro";
        let phaseT = TIMING.intro;
        let round = 1;
        let respawnDelay = TIMING.respawn;
        let winner = null;
        let shake = 0;
        let hitStop = 0;
        let timeScale = 1;
        let flash = 0;
        let letterbox = 0;
        let letterTarget = 1;
        let floatId = 0;
        let fightShown = false;
        let lang = "english";
        const hud = { banner: "", sub: "", kind: "", bannerT: 0, bannerLife: 1, countdown: null, lang };
        const T = (key, vars) => phrase(lang, key, vars);
        const rand = (a, b) => a + Math.random() * (b - a);
        const name = (p) => (api.name ? api.name(p) : (p.m && p.m.name) || "?");

        function setup(p) {
            const f = fighterFor(p.m);
            const max = maxHp(f.stats);
            p.bt = { ...f, hp: max, max, lag: max, cd: rand(0.6, 1.6), ko: false, koT: 0, swing: 0, flash: 0,
                next: null, charging: 0, kb: 0, superUsed: false, revive: 0, win: false };
        }

        function banner(text, kind, secs, sub) {
            hud.banner = text;
            hud.kind = kind;
            hud.sub = sub || "";
            hud.bannerT = secs;
            hud.bannerLife = secs;
        }

        function startIntro() {
            phase = "intro";
            phaseT = TIMING.intro;
            fightShown = false;
            letterTarget = 1;
            hud.countdown = null;
            banner(T("round", { n: round }), "round", 1.3);
        }

        function reset(list) {
            projectiles = [];
            effects = [];
            pending = [];
            floats = [];
            round = 1;
            winner = null;
            shake = hitStop = flash = letterbox = 0;
            timeScale = 1;
            hud.banner = "";
            hud.bannerT = 0;
            hud.countdown = null;
            startIntro();
            for (const p of list || []) p.bt = null;
        }

        function configure(o) {
            if (o && Number.isFinite(o.respawn)) respawnDelay = clamp(o.respawn, 0, 600);
            if (o && o.lang) hud.lang = lang = LANGS.includes(o.lang) ? o.lang : "english";
        }

        /** Skip the wait between rounds (the countdown's button). */
        function skip() {
            if (phase === "respawn" || phase === "victory") phaseT = 0;
        }

        function pickMove(p) {
            const ms = p.bt.moves;
            return ms[Math.floor(Math.random() * ms.length)];
        }

        /** A number or word that rises from a pet's head; the webview follows the pet with it. */
        function float(p, text, color, big) {
            const row = floats.filter((f) => f.p === p).length % 3; // stack, don't overlap
            floats.push({ id: ++floatId, p, text, color, row, t: 0, big: !!big });
        }

        function hit(att, tgt, move, env, list) {
            if (!tgt.bt || tgt.bt.ko || phase !== "fight") return;
            const c = api.center(tgt);
            const dir = Math.sign(tgt.x - att.x) || att.dir || 1;
            if (Math.random() < dodgeChance(att.bt, tgt.bt)) {
                api.jump(tgt, 90);
                tgt.bt.kb = dir * 45;
                float(tgt, T("dodge"), "#9BD7FF");
                return;
            }
            const r = damage(att.bt, tgt.bt, move, env);
            if (r.miss) {
                float(tgt, T("miss"), "#DDDDDD");
                return;
            }
            tgt.bt.hp = Math.max(0, tgt.bt.hp - r.dmg);
            tgt.bt.flash = 0.25;
            const heavy = r.dmg >= tgt.bt.max * 0.15 || r.crit || move.super;
            tgt.bt.kb = dir * clamp(40 + r.dmg * 2, 40, heavy ? 170 : 110);
            if (heavy) api.jump(tgt, 60 + Math.min(90, r.dmg * 2));
            float(tgt, `-${digits(lang, r.dmg)}`, r.crit ? "#FFB020" : "#FF5A5A", r.crit || move.super);
            if (r.crit) float(tgt, T("crit"), "#FFB020");
            if (r.eff > 1) float(tgt, T("superEff"), "#FFD84A");
            else if (r.eff < 1) float(tgt, T("notEff"), "#B0B0B0");
            effects.push({ kind: "burst", x: c.x, y: c.y, color: move.color || "#FFFFFF", t: 0, life: 0.3 });
            effects.push({ kind: "ring", x: c.x, y: c.y, color: "#FFFFFF", t: 0, life: heavy ? 0.35 : 0.2, r: heavy ? 8 : 5 });
            hitStop = Math.max(hitStop, 0.05 + (r.eff > 1 ? 0.04 : 0) + (r.crit ? 0.07 : 0) + (move.super ? 0.1 : 0));
            shake = Math.max(shake, heavy ? 0.3 : 0.12);
            if (tgt.bt.hp > 0) return;
            // Knocked out: it flies back, spins down, and stays down until the next round.
            tgt.bt.ko = true;
            tgt.bt.koT = 0;
            tgt.bt.kb = dir * 190;
            api.jump(tgt, 170);
            api.say(tgt, "x_x", 4);
            const standing = list.filter((p) => p.bt && !p.bt.ko);
            if (standing.length <= 1) {
                // The finishing blow: freeze, flash, then play it out in slow motion.
                winner = standing[0] || null;
                phase = "finish";
                phaseT = TIMING.finish;
                timeScale = SLOW_MOTION;
                hitStop = 0.35;
                flash = 1;
                shake = 0.7;
                letterTarget = 1;
                banner(T("ko"), "ko", TIMING.finish + 0.4);
            } else {
                hitStop = Math.max(hitStop, 0.2);
                banner(T("down", { name: name(tgt) }), "down", 1.4);
            }
        }

        /** Start an attack: wind up (and maybe call a super), then release it. */
        function attack(p, tgt, move, list) {
            let m = move;
            if (!p.bt.superUsed && p.bt.hp <= p.bt.max * SUPER_AT && Math.random() < 0.6) {
                p.bt.superUsed = true;
                m = { ...move, power: Math.round(move.power * 1.6), super: true };
                banner(`★ ${move.name} ★`, "super", 1.5, name(p));
                letterTarget = 1;
                pending.push({ t: 1.6, run: () => { if (phase === "fight") letterTarget = 0; } });
            }
            const w = windUp(m);
            p.bt.charging = w;
            api.say(p, `${m.super ? "★ " : ""}${m.name}!`, w + 0.9);
            effects.push({ kind: "charge", owner: p, color: m.color || "#FFFFFF", t: 0, life: w, big: !!m.super });
            pending.push({ t: w, run: () => release(p, tgt, m, list) });
        }

        function release(p, tgt, move, list) {
            if (phase !== "fight" || !p.bt || p.bt.ko || !tgt.bt || tgt.bt.ko) return;
            const env = list.env;
            const from = api.center(p);
            const to = api.center(tgt);
            p.bt.swing = 0.35;
            if (move.super) { flash = Math.max(flash, 0.5); shake = Math.max(shake, 0.25); }
            if (move.melee) {
                // Dash in, then strike.
                api.jump(p, 60);
                p.bt.kb = p.dir * 140;
                pending.push({ t: 0.15, run: () => {
                    if (!tgt.bt) return;
                    const at = api.center(tgt);
                    effects.push({ kind: move.fx, x: at.x, y: at.y, color: move.color || "#FFFFFF", t: 0, life: 0.25, dir: p.dir });
                    if (move.fx === "smash") shake = Math.max(shake, 0.35);
                    hit(p, tgt, move, env, list);
                } });
                return;
            }
            if (move.fx === "beam" || move.fx === "bolt") {
                const pts = move.fx === "bolt" ? zigzag(from, to) : null;
                effects.push({ kind: move.fx, x: from.x, y: from.y, tx: to.x, ty: to.y, pts, color: move.color, t: 0, life: 0.28, twin: move.twin });
                hit(p, tgt, move, env, list);
                return;
            }
            if (move.fx === "quake") {
                shake = Math.max(shake, 0.4);
                projectiles.push({ kind: "quake", x: from.x, y: api.groundAt(from.x), owner: p, target: tgt, move, env, list, speed: 70, t: 0, first: true, trail: [] });
                return;
            }
            const shots = move.fx === "bullet" ? 3 : 1;
            for (let i = 0; i < shots; i++) {
                pending.push({ t: i * 0.12, run: () => {
                    if (!p.bt || p.bt.ko) return;
                    const f = api.center(p);
                    const proj = { kind: move.fx, x: f.x + p.dir * 3, y: f.y, owner: p, target: tgt, move, env, list, t: 0, color: move.color || "#FFFFFF",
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
                    if (pr.first && pr.kind !== "boomerangBack") hit(pr.owner, tgt, pr.move, pr.env, pr.list);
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

        function revive(list) {
            for (const p of list) {
                const b = p.bt;
                b.hp = b.max;
                b.lag = b.max;
                b.ko = false;
                b.koT = 0;
                b.win = false;
                b.superUsed = false;
                b.charging = 0;
                b.kb = 0;
                b.next = null;
                b.cd = rand(0.8, 1.8);
                b.revive = 0.9;
                const c = api.center(p);
                effects.push({ kind: "revive", x: c.x, y: c.y, color: "#FFF6A0", t: 0, life: 0.9 });
            }
            winner = null;
            round++;
            startIntro();
        }

        /** Face the nearest standing rival. */
        function faceNearest(p, standing) {
            let tgt = null;
            for (const o of standing) if (o !== p && (!tgt || Math.abs(o.x - p.x) < Math.abs(tgt.x - p.x))) tgt = o;
            if (tgt) p.dir = tgt.x >= p.x ? 1 : -1;
            return tgt;
        }

        /** One step of the fight (real seconds). Returns false when there is no fight. */
        function tick(dt, list, env) {
            if (list.length < 2) {
                if (list.some((p) => p.bt)) reset(list);
                return false;
            }
            for (const p of list) if (!p.bt) setup(p);
            list.env = env;
            // Things that run in real time, even during a freeze frame.
            hud.bannerT = Math.max(0, hud.bannerT - dt);
            flash = Math.max(0, flash - dt * 2.5);
            shake = Math.max(0, shake - dt);
            letterbox += (letterTarget - letterbox) * Math.min(1, dt * 5);
            for (const f of floats) f.t += dt;
            floats = floats.filter((f) => f.t < 1.1);
            for (const p of list) {
                // The HP bar's pale "damage taken" part catches up after a moment.
                if (p.bt.lag > p.bt.hp) p.bt.lag = Math.max(p.bt.hp, p.bt.lag - p.bt.max * dt * 0.6);
                p.bt.revive = Math.max(0, p.bt.revive - dt);
            }
            if (hitStop > 0) {
                hitStop -= dt;
                return true;
            }
            const sdt = dt * timeScale;
            for (const pd of pending) pd.t -= sdt;
            const due = pending.filter((pd) => pd.t <= 0);
            pending = pending.filter((pd) => pd.t > 0);
            for (const pd of due) pd.run();
            updateProjectiles(sdt);
            for (const e of effects) e.t += e.kind === "confetti" ? dt : sdt;
            effects = effects.filter((e) => e.t < e.life);
            for (const p of list) {
                const b = p.bt;
                b.swing = Math.max(0, b.swing - sdt);
                b.flash = Math.max(0, b.flash - dt);
                if (b.ko) b.koT += sdt;
                if (b.kb) {
                    p.x += b.kb * sdt;
                    b.kb *= Math.exp(-7 * sdt);
                    if (Math.abs(b.kb) < 2) b.kb = 0;
                }
            }
            const standing = list.filter((p) => !p.bt.ko);

            if (phase === "intro") {
                phaseT -= dt;
                for (const p of standing) { faceNearest(p, standing); if (!p.held) p.state = "idle"; }
                if (!fightShown && phaseT <= 1) {
                    fightShown = true;
                    banner(T("fight"), "fight", 1.1);
                }
                if (phaseT <= 0) {
                    phase = "fight";
                    letterTarget = 0;
                }
                return true;
            }
            if (phase === "finish") {
                phaseT -= dt;
                if (phaseT <= 0) {
                    timeScale = 1;
                    phase = "victory";
                    phaseT = TIMING.victory;
                    if (winner) {
                        winner.bt.win = true;
                        api.jump(winner, 160);
                        api.say(winner, "🏆", 3);
                        banner(T("wins", { name: name(winner) }), "win", TIMING.victory, T("roundSub", { n: round }));
                        const c = api.center(winner);
                        effects.push({ kind: "confetti", x: c.x, y: c.y - 6, t: 0, life: 2.6, parts: confetti() });
                    } else {
                        banner(T("draw"), "win", TIMING.victory);
                    }
                }
                return true;
            }
            if (phase === "victory") {
                phaseT -= dt;
                if (winner && !winner.held && winner.lift === 0 && Math.random() < dt * 1.2) api.jump(winner, 110);
                if (phaseT <= 0) {
                    letterTarget = 0;
                    phase = "respawn";
                    phaseT = respawnDelay;
                }
                return true;
            }
            if (phase === "respawn") {
                phaseT -= dt;
                hud.countdown = Math.max(0, Math.ceil(phaseT));
                for (const p of standing) if (!p.held) p.state = "idle";
                if (phaseT <= 0) revive(list);
                return true;
            }

            // phase === "fight"
            if (standing.length <= 1) {
                // Someone left mid-fight (dragged out of range or removed): no finisher.
                winner = standing[0] || null;
                phase = "finish";
                phaseT = 0;
                return true;
            }
            for (const p of standing) {
                if (p.held) continue;
                const tgt = faceNearest(p, standing);
                if (!tgt) continue;
                if (p.bt.charging > 0) {
                    p.bt.charging -= sdt;
                    p.state = "idle";
                    continue;
                }
                if (!p.bt.next) p.bt.next = pickMove(p);
                const move = p.bt.next;
                const want = move.melee ? 10 : 28;
                const dist = Math.abs(tgt.x - p.x);
                const speed = 10 + p.bt.stats.spd / 10;
                if (p.bt.kb) p.state = "idle";
                else if (dist > want + 3) { p.x += p.dir * speed * sdt; p.state = "walk"; }
                else if (!move.melee && dist < want - 8) { p.x -= p.dir * speed * 0.6 * sdt; p.state = "walk"; }
                else p.state = "idle";
                p.bt.cd -= sdt;
                if (p.bt.cd <= 0 && dist <= want + 6) {
                    attack(p, tgt, move, list);
                    p.bt.cd = cooldown(p.bt.stats) * rand(0.85, 1.15) + p.bt.charging;
                    p.bt.next = null;
                }
            }
            return true;
        }

        function confetti() {
            const cols = ["#FF5A5A", "#FFD84A", "#4ADE80", "#60A5FA", "#F472B6", "#FFFFFF"];
            const parts = [];
            for (let i = 0; i < 26; i++) {
                parts.push({ vx: rand(-28, 28), vy: rand(-60, -25), c: cols[i % cols.length], ph: rand(0, 6) });
            }
            return parts;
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
                    case "ring": {
                        // Shockwave from an impact.
                        const r = 1 + k * e.r;
                        for (let i = 0; i < 16; i++) {
                            const ang = (i / 16) * Math.PI * 2;
                            px(ctx, e.x + Math.cos(ang) * r, e.y + Math.sin(ang) * r * 0.7, c, a * 0.8);
                        }
                        break;
                    }
                    case "charge": {
                        // Sparks drawn in towards the fighter while it winds up.
                        if (!e.owner.bt) break;
                        const o = api.center(e.owner);
                        const n = e.big ? 10 : 6;
                        const reach = (e.big ? 12 : 8) * (1 - k);
                        for (let i = 0; i < n; i++) {
                            const ang = (i / n) * Math.PI * 2 + now * 6;
                            px(ctx, o.x + Math.cos(ang) * reach, o.y + Math.sin(ang) * reach, c, 0.5 + 0.5 * k);
                        }
                        if (e.big) disc(ctx, o.x, o.y, Math.round(1 + k * 3), c, 0.25 + 0.25 * k);
                        break;
                    }
                    case "revive":
                        // A column of light as a fighter gets back up.
                        for (let i = 0; i < 7; i++) {
                            const yy = e.y + 6 - ((k * 26 + i * 4) % 26);
                            px(ctx, e.x + Math.sin(now * 8 + i) * 3, yy, c, a);
                        }
                        break;
                    case "confetti":
                        for (const pt of e.parts) {
                            const t = e.t;
                            const x = e.x + pt.vx * t + Math.sin(now * 5 + pt.ph) * 2;
                            const y = e.y + pt.vy * t + 40 * t * t;
                            px(ctx, x, y, pt.c, Math.min(1, (e.life - e.t) * 2));
                        }
                        break;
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
        }

        startIntro(); // the first round gets its banner too
        return {
            tick, draw, reset, configure, skip,
            phase: () => phase,
            round: () => round,
            shake: () => shake,
            flash: () => flash,
            letterbox: () => letterbox,
            /** How fast fight time runs now: 0 during a freeze frame, slower in the finish. */
            speed: () => (hitStop > 0 ? 0 : timeScale),
            hud: () => hud,
            /** A HUD phrase in the current language (for the webview's own labels). */
            text: (key, vars) => T(key, vars),
            floats: () => floats,
        };
    }

    return {
        TYPE_MOVES, AGENTS, STRONG, WEAK,
        TIMING, fighterFor, maxHp, cooldown, effectiveness, weatherBoost, missChance, damage,
        dodgeChance, windUp, createEngine, LANGS, STRINGS, phrase, digits,
    };
});
