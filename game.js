/*
 * 方境 MiniCraft
 * Three.js r128 + 原生 JavaScript，无构建工具、无后端、支持 file:// 打开。
 * 代码按：配置 -> 资源 -> 存档 -> 无限地形 -> 区块渲染 -> 粒子 -> 玩家 -> 生存 -> 交互 -> UI -> 主循环 组织。
 */
(function () {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const menuScreen = document.getElementById("menu-screen");
  const menuMain = document.getElementById("menu-main");
  const menuSaves = document.getElementById("menu-saves");
  const menuPause = document.getElementById("menu-pause");
  const showSavesButton = document.getElementById("show-saves-button");
  const backMenuButton = document.getElementById("back-menu-button");
  const resumeButton = document.getElementById("resume-button");
  const saveExitButton = document.getElementById("save-exit-button");
  const saveSlotsElement = document.getElementById("save-slots");
  const loadingStatus = document.getElementById("loading-status");
  const hotbarElement = document.getElementById("hotbar");
  const heldName = document.getElementById("held-name");
  const statsElement = document.getElementById("stats");
  const toastElement = document.getElementById("toast");
  const survivalHud = document.getElementById("survival-hud");
  const healthFill = document.getElementById("health-fill");
  const hungerFill = document.getElementById("hunger-fill");
  const healthText = document.getElementById("health-text");
  const hungerText = document.getElementById("hunger-text");
  const inventoryScreen = document.getElementById("inventory-screen");
  const inventoryGrid = document.getElementById("inventory-grid");
  const inventoryHotbar = document.getElementById("inventory-hotbar");
  const closeInventoryButton = document.getElementById("close-inventory");
  const eatButton = document.getElementById("eat-button");
  const appleCountElement = document.getElementById("apple-count");
  const appleIcon = document.getElementById("apple-icon");
  const deathScreen = document.getElementById("death-screen");
  const deathReason = document.getElementById("death-reason");
  const respawnButton = document.getElementById("respawn-button");

  if (!window.THREE) {
    showSavesButton.disabled = true;
    loadingStatus.textContent = "Three.js 加载失败。请联网后刷新，或替换 index.html 中的 Three.js CDN 地址。";
    return;
  }

  // =========================
  // 1. 游戏配置与方块定义
  // =========================
  const CHUNK_SIZE = 16;
  const VIEW_RADIUS = 4;
  const MAX_BUILD_HEIGHT = 40;
  const REACH = 6;
  const EPSILON = 0.001;
  const PLAYER_RADIUS = 0.3;
  const PLAYER_HEIGHT = 1.8;
  const EYE_HEIGHT = 1.62;
  const CROUCH_EYE_HEIGHT = 1.42;
  const MAX_PARTICLES = 180;
  const SLOT_COUNT = 3;
  const SAVE_KEY = "minicraft_saves_v2";
  const AUTOSAVE_INTERVAL_MS = 20000;
  const DAY_LENGTH_MS = 8 * 60 * 1000;

  /*
   * 网络贴图替换位置：
   * 若某个 CDN 或文件失效，只需修改 TEXTURE_BASES / TEXTURE_FILES / ITEM_TEXTURES。
   * 来源：PrismarineJS/minecraft-assets（公开 GitHub / npm 资源，仅作学习演示）。
   * 多个来源均失败时才改用 Canvas 生成的像素纹理，不会阻断游戏。
   */
  const TEXTURE_BASES = [
    "https://cdn.jsdelivr.net/gh/PrismarineJS/minecraft-assets@master/data/1.16.4/blocks/",
    "https://unpkg.com/minecraft-assets@latest/data/1.16.4/blocks/",
    "https://raw.githubusercontent.com/PrismarineJS/minecraft-assets/master/data/1.16.4/blocks/"
  ];
  const ITEM_BASES = [
    "https://cdn.jsdelivr.net/gh/PrismarineJS/minecraft-assets@master/data/1.16.4/items/",
    "https://unpkg.com/minecraft-assets@latest/data/1.16.4/items/",
    "https://raw.githubusercontent.com/PrismarineJS/minecraft-assets/master/data/1.16.4/items/"
  ];

  const TEXTURE_FILES = {
    grass_top: "grass_block_top.png",
    grass_side: "grass_block_side.png",
    dirt: "dirt.png",
    stone: "stone.png",
    log_side: "oak_log.png",
    log_top: "oak_log_top.png",
    planks: "oak_planks.png",
    leaves: "oak_leaves.png",
    sand: "sand.png",
    cobblestone: "cobblestone.png",
    bricks: "bricks.png",
    bedrock: "bedrock.png",
    stone_bricks: "stone_bricks.png",
    glass: "glass.png",
    snow: "snow.png",
    white_wool: "white_wool.png",
    red_wool: "red_wool.png",
    blue_wool: "blue_wool.png",
    yellow_wool: "yellow_wool.png",
    pumpkin_side: "pumpkin_side.png",
    pumpkin_top: "pumpkin_top.png",
    glowstone: "glowstone.png",
    obsidian: "obsidian.png",
    clay: "clay.png",
    gravel: "gravel.png",
    sandstone: "sandstone.png",
    mossy_cobblestone: "mossy_cobblestone.png"
  };

  const ITEM_TEXTURES = {
    apple: "apple.png"
  };

  // 透明方块：相邻时不互相遮挡面，保证树叶/玻璃可看穿。
  const TRANSPARENT_TYPES = {
    leaves: true,
    glass: true
  };

  const BLOCKS = {
    grass: { name: "草方块", top: "grass_top", side: "grass_side", bottom: "dirt", icon: "grass_top", particleColor: 0x78b84f },
    dirt: { name: "泥土", all: "dirt", icon: "dirt", particleColor: 0x7a5337 },
    stone: { name: "石头", all: "stone", icon: "stone", particleColor: 0x858585 },
    log: { name: "橡木原木", top: "log_top", side: "log_side", bottom: "log_top", icon: "log_side", particleColor: 0x7a5530 },
    planks: { name: "橡木木板", all: "planks", icon: "planks", particleColor: 0xa9854c },
    leaves: { name: "橡树叶", all: "leaves", icon: "leaves", particleColor: 0x4e8a38 },
    sand: { name: "沙子", all: "sand", icon: "sand", particleColor: 0xd6c584 },
    cobblestone: { name: "圆石", all: "cobblestone", icon: "cobblestone", particleColor: 0x777777 },
    bricks: { name: "砖块", all: "bricks", icon: "bricks", particleColor: 0x9c5b4b },
    bedrock: { name: "基岩", all: "bedrock", icon: "bedrock", particleColor: 0x555555, unbreakable: true },
    stone_bricks: { name: "石砖", all: "stone_bricks", icon: "stone_bricks", particleColor: 0x8d8d8d },
    glass: { name: "玻璃", all: "glass", icon: "glass", particleColor: 0xbfe8ef },
    snow: { name: "雪块", all: "snow", icon: "snow", particleColor: 0xeaf6ff },
    white_wool: { name: "白色羊毛", all: "white_wool", icon: "white_wool", particleColor: 0xe8e8e8 },
    red_wool: { name: "红色羊毛", all: "red_wool", icon: "red_wool", particleColor: 0xb33a3a },
    blue_wool: { name: "蓝色羊毛", all: "blue_wool", icon: "blue_wool", particleColor: 0x3a56b3 },
    yellow_wool: { name: "黄色羊毛", all: "yellow_wool", icon: "yellow_wool", particleColor: 0xd6c84a },
    pumpkin: { name: "南瓜", top: "pumpkin_top", side: "pumpkin_side", bottom: "pumpkin_top", icon: "pumpkin_side", particleColor: 0xd07a2c },
    glowstone: { name: "萤石", all: "glowstone", icon: "glowstone", particleColor: 0xffe6a0 },
    obsidian: { name: "黑曜石", all: "obsidian", icon: "obsidian", particleColor: 0x2b2340 },
    clay: { name: "黏土", all: "clay", icon: "clay", particleColor: 0x9aa6b8 },
    gravel: { name: "沙砾", all: "gravel", icon: "gravel", particleColor: 0x8b837c },
    sandstone: { name: "砂岩", all: "sandstone", icon: "sandstone", particleColor: 0xd8c98d },
    mossy_cobblestone: { name: "苔石", all: "mossy_cobblestone", icon: "mossy_cobblestone", particleColor: 0x6f8a5c }
  };

  const PLACEABLE_TYPES = [
    "grass", "dirt", "stone", "log", "planks", "leaves", "sand", "cobblestone", "bricks",
    "stone_bricks", "glass", "snow", "white_wool", "red_wool", "blue_wool", "yellow_wool",
    "pumpkin", "glowstone", "obsidian", "clay", "gravel", "sandstone", "mossy_cobblestone"
  ];

  const DEFAULT_HOTBAR = ["grass", "dirt", "stone", "log", "planks", "leaves", "sand", "cobblestone", "bricks"];

  const textures = {};
  const itemTextures = {};
  const materials = {};
  const keys = Object.create(null);

  // 基础地形由种子即时计算；这里只记录玩家造成的覆盖或挖除，因此可无限扩展。
  const worldEdits = new Map();
  const editsByChunk = new Map();
  const chunkMeshes = new Map();
  const dirtyChunks = new Set();
  const particles = [];

  let scene;
  let camera;
  let renderer;
  let selectionBox;
  let hemisphereLight;
  let sunLight;
  let selectedHotbarIndex = 0;
  let pointerLocked = false;
  let worldReady = false;
  let worldActive = false;
  let loadedTextureCount = 0;
  let failedTextureCount = 0;
  let toastTimer = 0;
  let lastFrameTime = performance.now();
  let fpsStartTime = lastFrameTime;
  let fpsFrames = 0;
  let currentFps = 0;
  let worldSeed = 1;
  let activeSlotIndex = -1;
  let lastPlayerChunkX = Number.POSITIVE_INFINITY;
  let lastPlayerChunkZ = Number.POSITIVE_INFINITY;
  let saveDebounceTimer = 0;
  let lastAutoSaveTime = 0;
  let dayTime = 0.18;
  let uiMode = "menu";
  let pendingSlotPicker = false;

  let particleGeometry;
  let particlePositions;
  let particleColors;
  let particlePositionAttribute;
  let particleColorAttribute;
  let particleMaterial;
  let particleTexture;

  let audioContext = null;

  const player = {
    position: new THREE.Vector3(),
    verticalVelocity: 0,
    onGround: false,
    yaw: Math.PI * 0.12,
    pitch: -0.32,
    health: 20,
    hunger: 20,
    apples: 3,
    hotbar: DEFAULT_HOTBAR.slice(),
    sneaking: false,
    maxFallY: Number.NEGATIVE_INFINITY,
    invulnerableUntil: 0,
    hungerTimer: 0
  };

  function blockKey(x, y, z) {
    return x + "," + y + "," + z;
  }

  function chunkKey(chunkX, chunkZ) {
    return chunkX + ":" + chunkZ;
  }

  function floorDiv(value, divisor) {
    return Math.floor(value / divisor);
  }

  function insideBuildable(x, y, z) {
    return y >= 1 && y <= MAX_BUILD_HEIGHT;
  }

  function isTransparentType(type) {
    return !!TRANSPARENT_TYPES[type];
  }

  function getTextureKey(type, faceDirection) {
    const definition = BLOCKS[type];
    if (!definition) return "stone";
    if (definition.all) return definition.all;
    if (faceDirection[1] === 1) return definition.top;
    if (faceDirection[1] === -1) return definition.bottom;
    return definition.side;
  }

  // =========================
  // 2. 随机种子（创建后锁定，不可修改）
  // =========================
  function randomSeedNumber() {
    return Math.floor(Math.random() * 2147483647) + 1;
  }

  // =========================
  // 3. 简易音效（WebAudio，无外部资源）
  // =========================
  function ensureAudio() {
    try {
      if (!audioContext) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return null;
        audioContext = new AudioCtor();
      }
      if (audioContext.state === "suspended") audioContext.resume();
      return audioContext;
    } catch (error) {
      return null;
    }
  }

  function tone(frequency, duration, type, volume, slideTo) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type || "square";
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + duration);
    gain.gain.setValueAtTime(volume || 0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  function playSound(kind) {
    try {
      if (kind === "break") {
        tone(180, 0.08, "square", 0.05, 90);
        tone(90, 0.12, "triangle", 0.035, 50);
      } else if (kind === "place") {
        tone(320, 0.05, "square", 0.04, 380);
      } else if (kind === "jump") {
        tone(260, 0.08, "square", 0.035, 420);
      } else if (kind === "eat") {
        tone(420, 0.07, "triangle", 0.05, 520);
        tone(520, 0.08, "triangle", 0.04, 620);
      } else if (kind === "hurt") {
        tone(180, 0.14, "sawtooth", 0.05, 90);
      } else if (kind === "death") {
        tone(220, 0.18, "sawtooth", 0.05, 110);
        tone(140, 0.28, "triangle", 0.045, 70);
      } else if (kind === "click") {
        tone(520, 0.035, "square", 0.035, 620);
      } else if (kind === "land") {
        tone(120, 0.07, "triangle", 0.035, 70);
      }
    } catch (error) {
      // 音频不可用时静默跳过，不能影响玩法。
    }
  }

  // =========================
  // 4. 网络纹理与加载失败兜底
  // =========================
  function configureTexture(texture) {
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestMipmapNearestFilter;
    texture.encoding = THREE.sRGBEncoding;
    texture.needsUpdate = true;
  }

  function createFallbackCanvas(textureKey) {
    const image = document.createElement("canvas");
    image.width = 16;
    image.height = 16;
    const context = image.getContext("2d");
    const palettes = {
      grass_top: ["#5e9f42", "#72ad4c", "#4d8738", "#83b85b"],
      grass_side: ["#795438", "#6a492f", "#886043", "#5d913d"],
      dirt: ["#795438", "#67462f", "#886043", "#91694a"],
      stone: ["#858585", "#737373", "#969696", "#676767"],
      log_side: ["#73512e", "#614325", "#856139", "#4f381f"],
      log_top: ["#aa8651", "#987444", "#b79660", "#72572f"],
      planks: ["#ad8850", "#9c7744", "#bc985e", "#8c693b"],
      leaves: ["#3f7e36", "#4d8e3d", "#326c2c", "#609c48"],
      sand: ["#d8ca86", "#caba78", "#e4d798", "#bfae6d"],
      cobblestone: ["#777777", "#626262", "#8e8e8e", "#515151"],
      bricks: ["#9a5948", "#864b3e", "#aa6754", "#c0a08a"],
      bedrock: ["#4c4c4c", "#333333", "#686868", "#242424"],
      stone_bricks: ["#8a8a8a", "#7a7a7a", "#999999", "#6d6d6d"],
      glass: ["#cfeaf2", "#b7dce6", "#e5f7fb", "#9fc8d2"],
      snow: ["#f2f8ff", "#e5eef8", "#ffffff", "#d7e4f0"],
      white_wool: ["#f0f0f0", "#e4e4e4", "#fafafa", "#d8d8d8"],
      red_wool: ["#b83b3b", "#a33232", "#c94a4a", "#8f2b2b"],
      blue_wool: ["#3d58b5", "#33499a", "#4c68c4", "#2a3d84"],
      yellow_wool: ["#d9c94d", "#c7b73f", "#e7d85c", "#b3a334"],
      pumpkin_side: ["#d07a2c", "#bf6a22", "#e08a3c", "#a85c1d"],
      pumpkin_top: ["#c98a3d", "#b97833", "#d79a4d", "#a46b2c"],
      glowstone: ["#ffd98a", "#f2c56e", "#ffe7a8", "#d9b35e"],
      obsidian: ["#2b2340", "#211a33", "#372e50", "#181226"],
      clay: ["#9aa6b8", "#8b98ab", "#aab5c4", "#7d8a9d"],
      gravel: ["#8b837c", "#7a736d", "#9a928b", "#6c655f"],
      sandstone: ["#d8c98d", "#cbbb80", "#e4d69c", "#b7a972"],
      mossy_cobblestone: ["#6f8a5c", "#617a50", "#7d9768", "#536845"],
      apple: ["#d64545", "#c23838", "#e25757", "#3f8f4a"]
    };
    const palette = palettes[textureKey] || palettes.stone;

    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        const noise = Math.abs((x * 19 + y * 37 + textureKey.length * 23 + x * y * 3) % 17);
        let color = palette[noise % Math.min(3, palette.length)];

        if (textureKey === "grass_side") {
          color = y < 4 + ((x * 7) % 3) ? palette[3] : palette[noise % 3];
        } else if (textureKey === "log_side" && x % 5 === 0) {
          color = palette[3];
        } else if (textureKey === "log_top" && (x === 2 || x === 13 || y === 2 || y === 13)) {
          color = palette[3];
        } else if ((textureKey === "planks" && y % 5 === 0) || (textureKey === "bricks" && (y % 5 === 0 || (x + (Math.floor(y / 5) % 2) * 4) % 8 === 0))) {
          color = palette[3];
        } else if (textureKey === "stone_bricks" && (y % 4 === 0 || (x + (Math.floor(y / 4) % 2) * 4) % 8 === 0)) {
          color = palette[3];
        } else if (textureKey === "glass") {
          color = (x === 0 || y === 0 || x === 15 || y === 15) ? palette[3] : (noise < 5 ? "rgba(255,255,255,0.18)" : "rgba(191,232,239,0.12)");
        } else if (textureKey === "apple") {
          color = (x - 8) * (x - 8) + (y - 7) * (y - 7) < 28 ? palette[noise % 2] : "rgba(0,0,0,0)";
        }
        context.fillStyle = color;
        context.fillRect(x, y, 1, 1);
      }
    }
    return image;
  }

  function updateLoadingMessage() {
    const total = Object.keys(TEXTURE_FILES).length + Object.keys(ITEM_TEXTURES).length;
    if (loadedTextureCount < total) {
      loadingStatus.textContent = "贴图加载中 " + loadedTextureCount + "/" + total;
    } else if (failedTextureCount > 0) {
      loadingStatus.textContent = "已就绪 · " + failedTextureCount + " 张贴图使用本地兜底纹理";
    } else {
      loadingStatus.textContent = "资源已就绪 · 选择存档后进入世界";
    }
  }

  function textureSettled(failed) {
    loadedTextureCount += 1;
    if (failed) failedTextureCount += 1;
    updateLoadingMessage();
  }

  function loadTextureList(baseList, fileMap, store, onDone) {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");

    Object.keys(fileMap).forEach(function (textureKey) {
      const texture = new THREE.Texture();
      configureTexture(texture);
      store[textureKey] = texture;

      function tryTextureSource(sourceIndex) {
        if (sourceIndex >= baseList.length) {
          texture.image = createFallbackCanvas(textureKey);
          configureTexture(texture);
          textureSettled(true);
          if (onDone) onDone(textureKey, texture, true);
          return;
        }

        loader.load(
          baseList[sourceIndex] + fileMap[textureKey],
          function (loadedTexture) {
            texture.image = loadedTexture.image;
            configureTexture(texture);
            textureSettled(false);
            if (onDone) onDone(textureKey, texture, false);
          },
          undefined,
          function () {
            tryTextureSource(sourceIndex + 1);
          }
        );
      }

      tryTextureSource(0);
    });
  }

  function loadTextures() {
    loadTextureList(TEXTURE_BASES, TEXTURE_FILES, textures);
    loadTextureList(ITEM_BASES, ITEM_TEXTURES, itemTextures, function (key) {
      if (key === "apple" && appleIcon) {
        appleIcon.src = ITEM_BASES[0] + ITEM_TEXTURES.apple;
        appleIcon.onerror = function () {
          appleIcon.onerror = null;
          appleIcon.src = createFallbackCanvas("apple").toDataURL();
        };
      }
    });
  }

  function getMaterial(textureKey) {
    if (!materials[textureKey]) {
      const isLeaves = textureKey === "leaves";
      const isGlass = textureKey === "glass";
      const isGrassTop = textureKey === "grass_top";
      const isGlow = textureKey === "glowstone";
      let tint = 0xffffff;
      if (isGrassTop) tint = 0x82bd55;
      if (isLeaves) tint = 0x6db54a;
      if (isGlow) tint = 0xffe4a1;

      materials[textureKey] = new THREE.MeshLambertMaterial({
        map: textures[textureKey],
        color: tint,
        alphaTest: (isLeaves || isGlass) ? 0.5 : 0,
        side: (isLeaves || isGlass) ? THREE.DoubleSide : THREE.FrontSide,
        transparent: false,
        depthWrite: true
      });
    }
    return materials[textureKey];
  }

  // =========================
  // 5. 存档槽（每槽独立世界，种子随机且锁定）
  // =========================
  function readAllSlots() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return new Array(SLOT_COUNT).fill(null);
      const data = JSON.parse(raw);
      const slots = new Array(SLOT_COUNT).fill(null);
      if (data && Array.isArray(data.slots)) {
        for (let i = 0; i < SLOT_COUNT; i += 1) {
          slots[i] = data.slots[i] || null;
        }
      }
      return slots;
    } catch (error) {
      return new Array(SLOT_COUNT).fill(null);
    }
  }

  function writeAllSlots(slots) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ version: 2, slots: slots }));
      return true;
    } catch (error) {
      return false;
    }
  }

  function collectSaveData() {
    return {
      version: 2,
      seed: worldSeed,
      edits: Array.from(worldEdits.entries()),
      player: {
        x: player.position.x,
        y: player.position.y,
        z: player.position.z,
        yaw: player.yaw,
        pitch: player.pitch
      },
      hotbar: player.hotbar.slice(),
      selectedHotbar: selectedHotbarIndex,
      health: player.health,
      hunger: player.hunger,
      apples: player.apples,
      dayTime: dayTime,
      savedAt: Date.now()
    };
  }

  function saveGame() {
    if (activeSlotIndex < 0 || !worldActive) return false;
    const slots = readAllSlots();
    const previous = slots[activeSlotIndex] || {};
    const next = collectSaveData();
    next.createdAt = previous.createdAt || next.savedAt;
    next.lastPlayed = next.savedAt;
    slots[activeSlotIndex] = next;
    return writeAllSlots(slots);
  }

  function scheduleSave() {
    window.clearTimeout(saveDebounceTimer);
    saveDebounceTimer = window.setTimeout(saveGame, 600);
  }

  function formatSlotTime(timestamp) {
    if (!timestamp) return "未知时间";
    try {
      return new Date(timestamp).toLocaleString("zh-CN", { hour12: false });
    } catch (error) {
      return "未知时间";
    }
  }

  function renderSaveSlots() {
    const slots = readAllSlots();
    saveSlotsElement.innerHTML = "";

    slots.forEach(function (slot, index) {
      const card = document.createElement("article");
      card.className = "save-slot" + (slot ? "" : " empty");

      const info = document.createElement("div");
      const title = document.createElement("h3");
      const meta = document.createElement("p");
      if (slot) {
        title.textContent = "存档 " + (index + 1);
        meta.textContent = "最后游玩：" + formatSlotTime(slot.lastPlayed || slot.savedAt) + " · 苹果 " + Math.round(slot.apples || 0) + " · 生命 " + Math.round(slot.health || 20);
      } else {
        title.textContent = "存档 " + (index + 1) + " · 空";
        meta.textContent = "点击创建新的随机世界";
      }
      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "slot-actions";

      const playButton = document.createElement("button");
      playButton.type = "button";
      playButton.className = "slot-play";
      playButton.textContent = slot ? "进入世界" : "创建新世界";
      playButton.addEventListener("click", function () {
        try {
          startSlot(index, !slot);
          playSound("click");
        } catch (error) {
          console.error("进入世界失败：", error);
          showToast("进入失败：" + error.message);
        }
      });

      actions.appendChild(playButton);

      if (slot) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "slot-delete";
        deleteButton.textContent = "删除存档";
        deleteButton.addEventListener("click", function () {
          playSound("click");
          if (!window.confirm("确定删除存档 " + (index + 1) + " 吗？此操作不可恢复。")) return;
          const nextSlots = readAllSlots();
          nextSlots[index] = null;
          writeAllSlots(nextSlots);
          renderSaveSlots();
          showToast("存档已删除");
        });
        actions.appendChild(deleteButton);
      }

      card.appendChild(info);
      card.appendChild(actions);
      saveSlotsElement.appendChild(card);
    });
  }

  function startSlot(index, createNew) {
    try {
      const slots = readAllSlots();
      let slot = slots[index];

      if (!slot || createNew) {
        // 新世界：随机种子，创建后写入存档并锁定，之后永不更改。
        slot = {
          version: 2,
          seed: randomSeedNumber(),
          edits: [],
          player: null,
          hotbar: DEFAULT_HOTBAR.slice(),
          selectedHotbar: 0,
          health: 20,
          hunger: 20,
          apples: 3,
          dayTime: 0.18,
          createdAt: Date.now(),
          lastPlayed: Date.now()
        };
        slots[index] = slot;
        writeAllSlots(slots);
      }

      activeSlotIndex = index;
      worldActive = true;
      // 先切界面再加载世界，避免重建耗时阻塞 UI 反馈。
      setUiMode("game");
      try {
        applySaveData(slot);
      } catch (applyError) {
        console.error("applySaveData 错误：", applyError);
        statsElement.textContent = "世界载入错误：" + applyError.message;
        // 即使载入失败也强制刷新一次区块，便于继续排查。
        try { ensureChunksAroundPlayer(true); } catch (chunkError) {
          statsElement.textContent = "区块生成错误：" + chunkError.message;
        }
      }
      showToast(createNew ? "已创建新世界，种子已锁定 · 点击画面开始操控" : "已载入存档 " + (index + 1) + " · 点击画面开始操控");
    } catch (error) {
      console.error("进入世界失败：", error);
      showToast("进入失败：" + error.message);
    }
  }

  function applySaveData(data) {
    worldSeed = data.seed || randomSeedNumber();
    worldEdits.clear();
    editsByChunk.clear();
    dirtyChunks.clear();
    clearParticles();

    if (Array.isArray(data.edits)) {
      data.edits.forEach(function (entry) {
        if (!entry || !entry[0]) return;
        const key = String(entry[0]);
        const type = entry[1] === undefined ? null : entry[1];
        const parts = key.split(",").map(Number);
        if (parts.length !== 3 || parts.some(function (n) { return !Number.isFinite(n); })) return;
        worldEdits.set(key, type);
        const keyForChunk = chunkKey(floorDiv(parts[0], CHUNK_SIZE), floorDiv(parts[2], CHUNK_SIZE));
        if (!editsByChunk.has(keyForChunk)) editsByChunk.set(keyForChunk, new Map());
        editsByChunk.get(keyForChunk).set(key, type);
      });
    }

    player.hotbar = Array.isArray(data.hotbar) && data.hotbar.length === 9
      ? data.hotbar.map(function (type) { return BLOCKS[type] ? type : "dirt"; })
      : DEFAULT_HOTBAR.slice();

    selectedHotbarIndex = typeof data.selectedHotbar === "number"
      ? ((Math.floor(data.selectedHotbar) % 9) + 9) % 9
      : 0;

    player.health = clamp(Number(data.health), 1, 20, 20);
    player.hunger = clamp(Number(data.hunger), 0, 20, 20);
    player.apples = Math.max(0, Math.round(Number(data.apples) || 0));
    dayTime = Number.isFinite(data.dayTime) ? data.dayTime : 0.18;

    player.yaw = Number.isFinite(data.player && data.player.yaw) ? data.player.yaw : Math.PI * 0.12;
    player.pitch = Number.isFinite(data.player && data.player.pitch) ? data.player.pitch : -0.32;
    player.verticalVelocity = 0;
    player.onGround = false;
    player.maxFallY = Number.NEGATIVE_INFINITY;

    if (data.player && Number.isFinite(data.player.x) && Number.isFinite(data.player.y) && Number.isFinite(data.player.z)) {
      player.position.set(data.player.x, data.player.y, data.player.z);
    } else {
      respawnPlayer(false);
    }

    rebuildAllChunks();
    resolveStuckPlayer();
    updateCamera();
    rebuildHotbarUi();
    updateSurvivalHud();
    updateHeldName();
  }

  function clamp(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, number));
  }

  // =========================
  // 6. 无限程序化地形：种子噪声 + 确定性树木
  // =========================
  function hash2(x, z) {
    let value = Math.imul(x, 374761393) + Math.imul(z, 668265263) + worldSeed;
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  }

  function smoothStep(value) {
    return value * value * (3 - 2 * value);
  }

  function valueNoise(x, z, scale) {
    const sampleX = x / scale;
    const sampleZ = z / scale;
    const x0 = Math.floor(sampleX);
    const z0 = Math.floor(sampleZ);
    const tx = smoothStep(sampleX - x0);
    const tz = smoothStep(sampleZ - z0);
    const a = hash2(x0, z0);
    const b = hash2(x0 + 1, z0);
    const c = hash2(x0, z0 + 1);
    const d = hash2(x0 + 1, z0 + 1);
    const top = a + (b - a) * tx;
    const bottom = c + (d - c) * tx;
    return top + (bottom - top) * tz;
  }

  function terrainHeight(x, z) {
    const broad = valueNoise(x, z, 42) * 8;
    const detail = valueNoise(x + 100, z - 80, 14) * 4;
    const roughness = valueNoise(x - 40, z + 60, 5) * 1.4;
    return Math.max(4, Math.floor(4 + broad + detail + roughness));
  }

  function terrainBlockAt(x, y, z, groundY) {
    if (y === 0) return "bedrock";
    if (y === groundY) {
      if (groundY <= 6) return "sand";
      if (hash2(x + 71, z - 33) > 0.93) return "snow";
      return "grass";
    }
    if (y >= groundY - 3) return groundY <= 6 ? "sand" : (hash2(x - 17, z + 21) > 0.78 ? "gravel" : "dirt");
    return hash2(x + 5, z + 9) > 0.9 ? "gravel" : "stone";
  }

  function treeTrunkHeight(x, z) {
    return 3 + Math.floor(hash2(x + 300, z - 200) * 3);
  }

  function isTreeAnchor(x, z) {
    if (Math.abs(x) <= 4 && Math.abs(z) <= 4) return false;
    return terrainHeight(x, z) > 6 && hash2(x * 17 + 9, z * 29 - 5) > 0.982;
  }

  function getCachedTerrainHeight(x, z, cache) {
    const key = x + "," + z;
    if (cache.has(key)) return cache.get(key);
    const height = terrainHeight(x, z);
    cache.set(key, height);
    return height;
  }

  function getBlockAt(x, y, z) {
    if (y < 0 || y > MAX_BUILD_HEIGHT) return null;

    const editKey = blockKey(x, y, z);
    if (worldEdits.has(editKey)) return worldEdits.get(editKey);

    const groundY = terrainHeight(x, z);
    if (y <= groundY) return terrainBlockAt(x, y, z, groundY);

    if (isTreeAnchor(x, z) && y <= groundY + treeTrunkHeight(x, z)) {
      return "log";
    }

    for (let dx = -3; dx <= 3; dx += 1) {
      for (let dz = -3; dz <= 3; dz += 1) {
        const anchorX = x + dx;
        const anchorZ = z + dz;
        if (dx === 0 && dz === 0) continue;
        if (!isTreeAnchor(anchorX, anchorZ)) continue;

        const anchorGround = terrainHeight(anchorX, anchorZ);
        const crownY = anchorGround + treeTrunkHeight(anchorX, anchorZ);
        const dy = y - crownY;
        if (dy < -2 || dy > 2) continue;

        const radius = dy === 2 ? 1 : 2;
        const distance = Math.abs(dx) + Math.abs(dz) + Math.abs(dy) * 0.5;
        if (distance <= radius * 1.65 && !(dx === 0 && dz === 0 && dy <= 0)) {
          return "leaves";
        }
      }
    }

    return null;
  }

  function addTreeBlocks(treeBlocks, anchorX, groundY, anchorZ) {
    const trunkHeight = treeTrunkHeight(anchorX, anchorZ);
    for (let y = groundY + 1; y <= groundY + trunkHeight; y += 1) {
      treeBlocks.set(blockKey(anchorX, y, anchorZ), "log");
    }

    const crownY = groundY + trunkHeight;
    for (let dy = -2; dy <= 2; dy += 1) {
      const radius = dy === 2 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          const distance = Math.abs(dx) + Math.abs(dz) + Math.abs(dy) * 0.5;
          const key = blockKey(anchorX + dx, crownY + dy, anchorZ + dz);
          if (distance <= radius * 1.65 && !(dx === 0 && dz === 0 && dy <= 0) && !treeBlocks.has(key)) {
            treeBlocks.set(key, "leaves");
          }
        }
      }
    }
  }

  function buildChunkBlockMap(chunkX, chunkZ) {
    const minX = chunkX * CHUNK_SIZE - 1;
    const maxX = minX + CHUNK_SIZE + 1;
    const minZ = chunkZ * CHUNK_SIZE - 1;
    const maxZ = minZ + CHUNK_SIZE + 1;
    const heightCache = new Map();
    const blocks = new Map();
    const treeBlocks = new Map();

    for (let anchorX = minX - 3; anchorX <= maxX + 3; anchorX += 1) {
      for (let anchorZ = minZ - 3; anchorZ <= maxZ + 3; anchorZ += 1) {
        if (!isTreeAnchor(anchorX, anchorZ)) continue;
        addTreeBlocks(treeBlocks, anchorX, terrainHeight(anchorX, anchorZ), anchorZ);
      }
    }

    for (let x = minX; x <= maxX; x += 1) {
      for (let z = minZ; z <= maxZ; z += 1) {
        const groundY = getCachedTerrainHeight(x, z, heightCache);
        for (let y = 0; y <= groundY; y += 1) {
          blocks.set(blockKey(x, y, z), terrainBlockAt(x, y, z, groundY));
        }
      }
    }

    treeBlocks.forEach(function (type, key) {
      if (type === "log" || !blocks.has(key)) blocks.set(key, type);
    });

    for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
      for (let offsetZ = -1; offsetZ <= 1; offsetZ += 1) {
        const chunkEdits = editsByChunk.get(chunkKey(chunkX + offsetX, chunkZ + offsetZ));
        if (!chunkEdits) continue;
        chunkEdits.forEach(function (type, key) {
          const coordinates = key.split(",").map(Number);
          const x = coordinates[0];
          const y = coordinates[1];
          const z = coordinates[2];
          if (x < minX || x > maxX || z < minZ || z > maxZ) return;
          if (type === null) blocks.delete(key);
          else blocks.set(key, type);
        });
      }
    }

    return blocks;
  }

  // =========================
  // 7. 区块流式渲染与体素拾取
  // =========================
  const FACES = [
    { dir: [-1, 0, 0], corners: [[[0, 1, 0], [0, 1]], [[0, 0, 0], [0, 0]], [[0, 1, 1], [1, 1]], [[0, 0, 1], [1, 0]]] },
    { dir: [1, 0, 0], corners: [[[1, 1, 1], [0, 1]], [[1, 0, 1], [0, 0]], [[1, 1, 0], [1, 1]], [[1, 0, 0], [1, 0]]] },
    { dir: [0, -1, 0], corners: [[[1, 0, 1], [1, 0]], [[0, 0, 1], [0, 0]], [[1, 0, 0], [1, 1]], [[0, 0, 0], [0, 1]]] },
    { dir: [0, 1, 0], corners: [[[0, 1, 1], [1, 1]], [[1, 1, 1], [0, 1]], [[1, 1, 0], [1, 0]], [[0, 1, 0], [0, 0]]] },
    { dir: [0, 0, -1], corners: [[[1, 0, 0], [0, 0]], [[0, 0, 0], [1, 0]], [[1, 1, 0], [0, 1]], [[0, 1, 0], [1, 1]]] },
    { dir: [0, 0, 1], corners: [[[0, 0, 1], [0, 0]], [[1, 0, 1], [1, 0]], [[1, 1, 1], [0, 1]], [[0, 1, 1], [1, 1]]] }
  ];

  function disposeChunkMesh(key) {
    const mesh = chunkMeshes.get(key);
    if (!mesh) return;
    scene.remove(mesh);
    mesh.geometry.dispose();
    chunkMeshes.delete(key);
  }

  function createChunkMesh(chunkX, chunkZ) {
    const key = chunkKey(chunkX, chunkZ);
    const blockMap = buildChunkBlockMap(chunkX, chunkZ);
    const batches = {};
    const minX = chunkX * CHUNK_SIZE;
    const maxX = minX + CHUNK_SIZE - 1;
    const minZ = chunkZ * CHUNK_SIZE;
    const maxZ = minZ + CHUNK_SIZE - 1;

    blockMap.forEach(function (type, key) {
      const coordinates = key.split(",").map(Number);
      const x = coordinates[0];
      const y = coordinates[1];
      const z = coordinates[2];
      if (x < minX || x > maxX || z < minZ || z > maxZ) return;

      FACES.forEach(function (face) {
        const neighborKey = blockKey(x + face.dir[0], y + face.dir[1], z + face.dir[2]);
        const neighborType = blockMap.get(neighborKey);
        // 透明方块（树叶/玻璃）不遮挡后面的面，避免树冠、玻璃墙出现看穿空壳。
        if (neighborType && !isTransparentType(neighborType)) return;

        const textureKey = getTextureKey(type, face.dir);
        if (!batches[textureKey]) {
          batches[textureKey] = { positions: [], normals: [], uvs: [], indices: [] };
        }
        const batch = batches[textureKey];
        const vertexIndex = batch.positions.length / 3;

        face.corners.forEach(function (corner) {
          const position = corner[0];
          const uv = corner[1];
          batch.positions.push(x + position[0] - 0.5, y + position[1] - 0.5, z + position[2] - 0.5);
          batch.normals.push(face.dir[0], face.dir[1], face.dir[2]);
          batch.uvs.push(uv[0], uv[1]);
        });
        batch.indices.push(vertexIndex, vertexIndex + 1, vertexIndex + 2, vertexIndex + 2, vertexIndex + 1, vertexIndex + 3);
      });
    });

    const textureKeys = Object.keys(batches);
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const groups = [];
    let vertexOffset = 0;
    let indexOffset = 0;

    textureKeys.forEach(function (textureKey, materialIndex) {
      const batch = batches[textureKey];
      positions.push.apply(positions, batch.positions);
      normals.push.apply(normals, batch.normals);
      uvs.push.apply(uvs, batch.uvs);
      batch.indices.forEach(function (index) {
        indices.push(index + vertexOffset);
      });
      groups.push({ start: indexOffset, count: batch.indices.length, materialIndex: materialIndex });
      vertexOffset += batch.positions.length / 3;
      indexOffset += batch.indices.length;
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    groups.forEach(function (group) {
      geometry.addGroup(group.start, group.count, group.materialIndex);
    });
    if (indices.length > 0) geometry.computeBoundingSphere();

    const materialList = textureKeys.map(function (textureKey) {
      return getMaterial(textureKey);
    });
    const mesh = new THREE.Mesh(geometry, materialList);
    mesh.userData.chunkKey = key;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();

    disposeChunkMesh(key);
    scene.add(mesh);
    chunkMeshes.set(key, mesh);
  }

  function ensureChunksAroundPlayer(force) {
    if (!worldActive) return;
    const playerChunkX = floorDiv(player.position.x, CHUNK_SIZE);
    const playerChunkZ = floorDiv(player.position.z, CHUNK_SIZE);
    if (!force && playerChunkX === lastPlayerChunkX && playerChunkZ === lastPlayerChunkZ) return;

    lastPlayerChunkX = playerChunkX;
    lastPlayerChunkZ = playerChunkZ;
    const keep = new Set();

    for (let offsetX = -VIEW_RADIUS; offsetX <= VIEW_RADIUS; offsetX += 1) {
      for (let offsetZ = -VIEW_RADIUS; offsetZ <= VIEW_RADIUS; offsetZ += 1) {
        const chunkX = playerChunkX + offsetX;
        const chunkZ = playerChunkZ + offsetZ;
        const key = chunkKey(chunkX, chunkZ);
        keep.add(key);
        if (!chunkMeshes.has(key)) createChunkMesh(chunkX, chunkZ);
      }
    }

    chunkMeshes.forEach(function (mesh, key) {
      if (!keep.has(key)) disposeChunkMesh(key);
    });
  }

  function rebuildAllChunks() {
    chunkMeshes.forEach(function (mesh, key) {
      disposeChunkMesh(key);
    });
    dirtyChunks.clear();
    lastPlayerChunkX = Number.POSITIVE_INFINITY;
    lastPlayerChunkZ = Number.POSITIVE_INFINITY;
    if (worldActive) ensureChunksAroundPlayer(true);
  }

  function markDirtyChunk(chunkX, chunkZ) {
    if (chunkMeshes.has(chunkKey(chunkX, chunkZ))) {
      dirtyChunks.add(chunkKey(chunkX, chunkZ));
    }
  }

  function refreshDirtyChunks() {
    dirtyChunks.forEach(function (key) {
      const separator = key.indexOf(":");
      createChunkMesh(Number(key.slice(0, separator)), Number(key.slice(separator + 1)));
    });
    dirtyChunks.clear();
  }

  /*
   * 体素射线拾取（Amanatides & Woo DDA）。
   * 不依赖区块网格，刚放置/刚重建的方块与脚下方块都能稳定选中。
   */
  function getTarget() {
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);

    const startX = camera.position.x + 0.5;
    const startY = camera.position.y + 0.5;
    const startZ = camera.position.z + 0.5;

    let x = Math.floor(startX);
    let y = Math.floor(startY);
    let z = Math.floor(startZ);

    const stepX = direction.x >= 0 ? 1 : -1;
    const stepY = direction.y >= 0 ? 1 : -1;
    const stepZ = direction.z >= 0 ? 1 : -1;

    const tDeltaX = direction.x === 0 ? Infinity : Math.abs(1 / direction.x);
    const tDeltaY = direction.y === 0 ? Infinity : Math.abs(1 / direction.y);
    const tDeltaZ = direction.z === 0 ? Infinity : Math.abs(1 / direction.z);

    function boundaryT(origin, dir, step) {
      if (dir === 0) return Infinity;
      const boundary = step > 0 ? Math.floor(origin) + 1 : Math.floor(origin);
      return (boundary - origin) / dir;
    }

    let tMaxX = boundaryT(startX, direction.x, stepX);
    let tMaxY = boundaryT(startY, direction.y, stepY);
    let tMaxZ = boundaryT(startZ, direction.z, stepZ);

    let normalX = 0;
    let normalY = 0;
    let normalZ = 0;

    for (let step = 0; step < 128; step += 1) {
      const type = getBlockAt(x, y, z);
      if (type) {
        // 若起点在实体方块内，用视线反方向主轴作为假想面法线，避免放置坐标塌缩。
        if (normalX === 0 && normalY === 0 && normalZ === 0) {
          const ax = Math.abs(direction.x);
          const ay = Math.abs(direction.y);
          const az = Math.abs(direction.z);
          if (ax >= ay && ax >= az) normalX = direction.x >= 0 ? -1 : 1;
          else if (ay >= az) normalY = direction.y >= 0 ? -1 : 1;
          else normalZ = direction.z >= 0 ? -1 : 1;
        }
        return {
          block: { x: x, y: y, z: z },
          place: { x: x + normalX, y: y + normalY, z: z + normalZ },
          normal: new THREE.Vector3(normalX, normalY, normalZ),
          type: type
        };
      }

      if (tMaxX <= tMaxY && tMaxX <= tMaxZ) {
        if (tMaxX > REACH) break;
        tMaxX += tDeltaX;
        x += stepX;
        normalX = -stepX;
        normalY = 0;
        normalZ = 0;
      } else if (tMaxY <= tMaxZ) {
        if (tMaxY > REACH) break;
        tMaxY += tDeltaY;
        y += stepY;
        normalX = 0;
        normalY = -stepY;
        normalZ = 0;
      } else {
        if (tMaxZ > REACH) break;
        tMaxZ += tDeltaZ;
        z += stepZ;
        normalX = 0;
        normalY = 0;
        normalZ = -stepZ;
      }
    }

    return null;
  }

  function updateSelection() {
    if (!pointerLocked || !worldActive) {
      selectionBox.visible = false;
      return;
    }
    const target = getTarget();
    if (!target) {
      selectionBox.visible = false;
      return;
    }
    selectionBox.position.set(target.block.x, target.block.y, target.block.z);
    selectionBox.visible = true;
  }

  // =========================
  // 8. 方块粒子系统
  // =========================
  function createParticleTexture() {
    const image = document.createElement("canvas");
    image.width = 16;
    image.height = 16;
    const context = image.getContext("2d");
    context.clearRect(0, 0, 16, 16);
    context.fillStyle = "#ffffff";
    context.fillRect(3, 3, 10, 10);
    context.fillRect(5, 1, 6, 2);
    context.fillRect(5, 13, 6, 2);
    context.fillRect(1, 5, 2, 6);
    context.fillRect(13, 5, 2, 6);
    const texture = new THREE.CanvasTexture(image);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    return texture;
  }

  function initializeParticleSystem() {
    particlePositions = new Float32Array(MAX_PARTICLES * 3);
    particleColors = new Float32Array(MAX_PARTICLES * 3);
    particleGeometry = new THREE.BufferGeometry();
    particlePositionAttribute = new THREE.BufferAttribute(particlePositions, 3).setUsage(THREE.DynamicDrawUsage);
    particleColorAttribute = new THREE.BufferAttribute(particleColors, 3).setUsage(THREE.DynamicDrawUsage);
    particleGeometry.setAttribute("position", particlePositionAttribute);
    particleGeometry.setAttribute("color", particleColorAttribute);
    particleGeometry.setDrawRange(0, 0);

    particleTexture = createParticleTexture();
    particleMaterial = new THREE.PointsMaterial({
      map: particleTexture,
      size: 0.16,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      alphaTest: 0.02
    });

    const points = new THREE.Points(particleGeometry, particleMaterial);
    points.frustumCulled = false;
    scene.add(points);
  }

  function clearParticles() {
    particles.length = 0;
    if (particleGeometry) particleGeometry.setDrawRange(0, 0);
    if (particlePositionAttribute) particlePositionAttribute.needsUpdate = true;
    if (particleColorAttribute) particleColorAttribute.needsUpdate = true;
  }

  function spawnBlockParticles(block, type, normal, mode) {
    if (!particleGeometry) return;
    const definition = BLOCKS[type] || BLOCKS.stone;
    const color = new THREE.Color(definition.particleColor);
    const count = mode === "break" ? 14 : 8;
    const outward = mode === "break" ? 1.7 : 0.85;
    const upward = mode === "break" ? 0.85 : 0.3;

    for (let index = 0; index < count; index += 1) {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: block.x + (Math.random() - 0.5) * 0.68,
        y: block.y + (Math.random() - 0.5) * 0.68,
        z: block.z + (Math.random() - 0.5) * 0.68,
        vx: normal.x * outward + (Math.random() - 0.5) * 2.3,
        vy: normal.y * outward + Math.random() * 1.9 + upward,
        vz: normal.z * outward + (Math.random() - 0.5) * 2.3,
        age: 0,
        life: 0.48 + Math.random() * 0.42,
        r: color.r,
        g: color.g,
        b: color.b
      });
    }
  }

  function updateParticles(deltaTime) {
    if (!particleGeometry) return;

    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const particle = particles[index];
      particle.age += deltaTime;
      if (particle.age >= particle.life) {
        particles.splice(index, 1);
        continue;
      }
      particle.vy -= 12 * deltaTime;
      particle.x += particle.vx * deltaTime;
      particle.y += particle.vy * deltaTime;
      particle.z += particle.vz * deltaTime;
    }

    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      const progress = particle.age / particle.life;
      const remain = 1 - progress;
      particlePositions[index * 3] = particle.x;
      particlePositions[index * 3 + 1] = particle.y;
      particlePositions[index * 3 + 2] = particle.z;
      particleColors[index * 3] = particle.r * remain + 0.72 * progress;
      particleColors[index * 3 + 1] = particle.g * remain + 0.8 * progress;
      particleColors[index * 3 + 2] = particle.b * remain + 0.86 * progress;
    }

    particleGeometry.setDrawRange(0, particles.length);
    particlePositionAttribute.needsUpdate = true;
    particleColorAttribute.needsUpdate = true;
  }

  // =========================
  // 9. 第一人称控制、重力与 AABB 碰撞
  // =========================
  function highestBlockAt(x, z) {
    for (let y = MAX_BUILD_HEIGHT; y >= 0; y -= 1) {
      if (getBlockAt(x, y, z)) return y;
    }
    return 0;
  }

  function respawnPlayer(showMessage) {
    player.position.set(0, highestBlockAt(0, 0) + 0.51, 0);
    player.verticalVelocity = 0;
    player.onGround = false;
    player.maxFallY = Number.NEGATIVE_INFINITY;
    player.yaw = Math.PI * 0.12;
    player.pitch = -0.32;
    if (showMessage !== false) {
      player.health = 20;
      player.hunger = Math.max(player.hunger, 14);
    }
    resolveStuckPlayer();
  }

  function resolveStuckPlayer() {
    let tries = 0;
    while (tries < MAX_BUILD_HEIGHT + 4) {
      const collisions = getPlayerCollisions();
      if (collisions.length === 0) return;
      player.position.y += 1;
      tries += 1;
    }
    player.position.set(0, highestBlockAt(0, 0) + 0.51, 0);
  }

  function getPlayerCollisions() {
    const position = player.position;
    const height = player.sneaking ? PLAYER_HEIGHT - 0.12 : PLAYER_HEIGHT;
    const minX = Math.floor(position.x - PLAYER_RADIUS + EPSILON + 0.5);
    const maxX = Math.floor(position.x + PLAYER_RADIUS - EPSILON + 0.5);
    const minY = Math.floor(position.y + EPSILON + 0.5);
    const maxY = Math.floor(position.y + height - EPSILON + 0.5);
    const minZ = Math.floor(position.z - PLAYER_RADIUS + EPSILON + 0.5);
    const maxZ = Math.floor(position.z + PLAYER_RADIUS - EPSILON + 0.5);
    const collisions = [];

    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        for (let z = minZ; z <= maxZ; z += 1) {
          if (getBlockAt(x, y, z)) collisions.push({ x: x, y: y, z: z });
        }
      }
    }
    return collisions;
  }

  function movePlayerAxis(axis, amount) {
    if (amount === 0) return;
    player.position[axis] += amount;
    const collisions = getPlayerCollisions();
    const height = player.sneaking ? PLAYER_HEIGHT - 0.12 : PLAYER_HEIGHT;

    collisions.forEach(function (block) {
      if (axis === "x") {
        player.position.x = amount > 0
          ? Math.min(player.position.x, block.x - 0.5 - PLAYER_RADIUS)
          : Math.max(player.position.x, block.x + 0.5 + PLAYER_RADIUS);
      } else if (axis === "z") {
        player.position.z = amount > 0
          ? Math.min(player.position.z, block.z - 0.5 - PLAYER_RADIUS)
          : Math.max(player.position.z, block.z + 0.5 + PLAYER_RADIUS);
      } else if (axis === "y") {
        if (amount > 0) {
          player.position.y = Math.min(player.position.y, block.y - 0.5 - height);
        } else {
          player.position.y = Math.max(player.position.y, block.y + 0.5);
          player.onGround = true;
        }
        player.verticalVelocity = 0;
      }
    });
  }

  function updatePlayer(deltaTime) {
    player.sneaking = !!(keys.ControlLeft || keys.ControlRight);

    const forwardInput = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const sideInput = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const inputLength = Math.hypot(forwardInput, sideInput) || 1;
    const sprinting = (keys.ShiftLeft || keys.ShiftRight) && !player.sneaking && player.hunger > 0;
    let speed = sprinting ? 7.2 : 4.8;
    if (player.sneaking) speed = 2.2;

    const forwardX = -Math.sin(player.yaw);
    const forwardZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw);
    const rightZ = -Math.sin(player.yaw);
    const moveX = (forwardX * forwardInput + rightX * sideInput) / inputLength * speed * deltaTime;
    const moveZ = (forwardZ * forwardInput + rightZ * sideInput) / inputLength * speed * deltaTime;

    movePlayerAxis("x", moveX);
    movePlayerAxis("z", moveZ);

    player.verticalVelocity = Math.max(player.verticalVelocity - 24 * deltaTime, -32);
    const wasOnGround = player.onGround;
    player.onGround = false;
    movePlayerAxis("y", player.verticalVelocity * deltaTime);

    // 摔落追踪
    if (!player.onGround) {
      player.maxFallY = Math.max(player.maxFallY, player.position.y);
    } else if (!wasOnGround && player.maxFallY > Number.NEGATIVE_INFINITY) {
      const fallDistance = player.maxFallY - player.position.y;
      player.maxFallY = Number.NEGATIVE_INFINITY;
      if (fallDistance > 3.2) {
        const damage = Math.floor(fallDistance - 3);
        applyDamage(damage, "从高处摔落");
        playSound("land");
      }
    }

    // 虚空
    if (player.position.y < -30) {
      applyDamage(6, "坠入虚空");
      respawnPlayer(false);
      showToast("你被传回了出生点");
    }

    // 饥饿消耗
    const moving = Math.abs(moveX) + Math.abs(moveZ) > 0.0005;
    let hungerDrain = 0.008;
    if (moving) hungerDrain += player.sneaking ? 0.004 : 0.012;
    if (sprinting) hungerDrain += 0.03;
    player.hunger = Math.max(0, player.hunger - hungerDrain * deltaTime);
    player.hungerTimer += deltaTime;

    if (player.hunger <= 0 && player.hungerTimer > 1.2) {
      player.hungerTimer = 0;
      applyDamage(0.5, "饥饿");
    } else if (player.hunger >= 16 && player.health < 20 && player.hungerTimer > 2.4) {
      player.hungerTimer = 0;
      player.health = Math.min(20, player.health + 1);
      player.hunger = Math.max(0, player.hunger - 0.35);
      updateSurvivalHud();
    }
  }

  function updateCamera() {
    const eyeHeight = player.sneaking ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    camera.position.set(player.position.x, player.position.y + eyeHeight, player.position.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(player.pitch, player.yaw, 0);
  }

  // =========================
  // 10. 生存属性：血量 / 饥饿 / 进食
  // =========================
  function applyDamage(amount, reason) {
    if (amount <= 0) return;
    const now = performance.now();
    if (now < player.invulnerableUntil && reason !== "饥饿") return;
    player.invulnerableUntil = now + 450;
    player.health = Math.max(0, player.health - amount);
    playSound("hurt");
    showToast("-" + Math.round(amount) + " 生命" + (reason ? " · " + reason : ""));
    updateSurvivalHud();

    if (player.health <= 0) {
      triggerDeath(reason || "未知原因");
    }
  }

  function triggerDeath(reason) {
    playSound("death");
    setUiMode("death");
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    deathReason.textContent = reason;
    player.health = 0;
    updateSurvivalHud();
    saveGame();
  }

  function respawnFromDeath() {
    player.health = 20;
    player.hunger = Math.max(12, player.hunger);
    player.apples = Math.max(0, player.apples - 1);
    respawnPlayer(true);
    updateSurvivalHud();
    setUiMode("game");
    requestGamePointerLock();
    showToast("已重生 · 苹果 -1");
  }

  function eatApple() {
    if (!worldActive) return;
    if (player.apples <= 0) {
      showToast("没有苹果了，去破坏树叶找找吧");
      return;
    }
    if (player.hunger >= 19.5 && player.health >= 20) {
      showToast("现在还不饿");
      return;
    }
    player.apples -= 1;
    player.hunger = Math.min(20, player.hunger + 5);
    player.health = Math.min(20, player.health + 1);
    playSound("eat");
    updateSurvivalHud();
    updateAppleHud();
    showToast("吃下苹果，饥饿 +5");
  }

  function updateSurvivalHud() {
    healthFill.style.width = (player.health / 20 * 100).toFixed(1) + "%";
    hungerFill.style.width = (player.hunger / 20 * 100).toFixed(1) + "%";
    healthText.textContent = String(Math.ceil(player.health));
    hungerText.textContent = String(Math.ceil(player.hunger));
  }

  function updateAppleHud() {
    appleCountElement.textContent = String(player.apples);
  }

  // =========================
  // 11. 挖掘、放置、快捷栏与背包
  // =========================
  function blockOverlapsPlayer(x, y, z) {
    const position = player.position;
    const height = player.sneaking ? PLAYER_HEIGHT - 0.12 : PLAYER_HEIGHT;
    return (
      position.x - PLAYER_RADIUS < x + 0.5 - EPSILON &&
      position.x + PLAYER_RADIUS > x - 0.5 + EPSILON &&
      position.y < y + 0.5 - EPSILON &&
      position.y + height > y - 0.5 + EPSILON &&
      position.z - PLAYER_RADIUS < z + 0.5 - EPSILON &&
      position.z + PLAYER_RADIUS > z - 0.5 + EPSILON
    );
  }

  function recordEditedBlock(x, y, z, type) {
    const key = blockKey(x, y, z);
    const chunkX = floorDiv(x, CHUNK_SIZE);
    const chunkZ = floorDiv(z, CHUNK_SIZE);
    const keyForChunk = chunkKey(chunkX, chunkZ);

    worldEdits.set(key, type);
    if (!editsByChunk.has(keyForChunk)) editsByChunk.set(keyForChunk, new Map());
    editsByChunk.get(keyForChunk).set(key, type);

    markDirtyChunk(chunkX, chunkZ);
    const localX = x - chunkX * CHUNK_SIZE;
    const localZ = z - chunkZ * CHUNK_SIZE;
    if (localX === 0) markDirtyChunk(chunkX - 1, chunkZ);
    if (localX === CHUNK_SIZE - 1) markDirtyChunk(chunkX + 1, chunkZ);
    if (localZ === 0) markDirtyChunk(chunkX, chunkZ - 1);
    if (localZ === CHUNK_SIZE - 1) markDirtyChunk(chunkX, chunkZ + 1);
    // 角点编辑会同时影响对角区块的面剔除。
    if (localX === 0 && localZ === 0) markDirtyChunk(chunkX - 1, chunkZ - 1);
    if (localX === 0 && localZ === CHUNK_SIZE - 1) markDirtyChunk(chunkX - 1, chunkZ + 1);
    if (localX === CHUNK_SIZE - 1 && localZ === 0) markDirtyChunk(chunkX + 1, chunkZ - 1);
    if (localX === CHUNK_SIZE - 1 && localZ === CHUNK_SIZE - 1) markDirtyChunk(chunkX + 1, chunkZ + 1);

    refreshDirtyChunks();
    scheduleSave();
  }

  function breakTargetBlock() {
    const target = getTarget();
    if (!target) return;
    const block = target.block;
    const type = target.type || getBlockAt(block.x, block.y, block.z);
    if (!type) return;
    const definition = BLOCKS[type] || BLOCKS.stone;
    if (definition.unbreakable) {
      showToast("基岩无法破坏");
      return;
    }
    recordEditedBlock(block.x, block.y, block.z, null);
    spawnBlockParticles(block, type, target.normal, "break");
    playSound("break");

    // 破坏树叶有概率掉落苹果，增加探索收益。
    if (type === "leaves" && Math.random() < 0.14) {
      player.apples += 1;
      updateAppleHud();
      showToast("获得苹果 ×1");
      scheduleSave();
    }
  }

  function placeSelectedBlock() {
    const target = getTarget();
    if (!target) return;
    const block = target.place;
    if (!insideBuildable(block.x, block.y, block.z)) {
      showToast("此处超出可建造高度");
      return;
    }
    if (getBlockAt(block.x, block.y, block.z)) return;
    if (blockOverlapsPlayer(block.x, block.y, block.z)) {
      showToast("不能把方块放在玩家身体中");
      return;
    }

    const type = player.hotbar[selectedHotbarIndex] || "dirt";
    recordEditedBlock(block.x, block.y, block.z, type);
    spawnBlockParticles(block, type, target.normal, "place");
    playSound("place");
  }

  function updateHeldName() {
    const type = player.hotbar[selectedHotbarIndex] || "dirt";
    heldName.textContent = (BLOCKS[type] && BLOCKS[type].name) || type;
  }

  function selectHotbar(index) {
    selectedHotbarIndex = (index + player.hotbar.length) % player.hotbar.length;
    Array.prototype.forEach.call(hotbarElement.children, function (slot, slotIndex) {
      slot.classList.toggle("selected", slotIndex === selectedHotbarIndex);
    });
    updateHeldName();
  }

  function createHotbarSlot(type, index, clickable) {
    const definition = BLOCKS[type] || BLOCKS.dirt;
    const slot = document.createElement("div");
    slot.className = "hotbar-slot";
    slot.title = (index + 1) + " · " + definition.name;

    const number = document.createElement("span");
    number.className = "slot-number";
    number.textContent = index + 1;

    const icon = document.createElement("img");
    icon.alt = definition.name;
    icon.draggable = false;
    if (type === "grass") icon.classList.add("biome-grass");
    if (type === "leaves") icon.classList.add("biome-leaves");
    let iconSourceIndex = 0;
    icon.src = TEXTURE_BASES[iconSourceIndex] + TEXTURE_FILES[definition.icon];
    icon.onerror = function () {
      iconSourceIndex += 1;
      if (iconSourceIndex < TEXTURE_BASES.length) {
        icon.src = TEXTURE_BASES[iconSourceIndex] + TEXTURE_FILES[definition.icon];
      } else {
        icon.onerror = null;
        icon.src = createFallbackCanvas(definition.icon).toDataURL();
      }
    };

    slot.appendChild(number);
    slot.appendChild(icon);

    if (clickable) {
      slot.addEventListener("click", function () {
        selectHotbar(index);
        playSound("click");
        renderInventory();
      });
    }
    return slot;
  }

  function rebuildHotbarUi() {
    hotbarElement.innerHTML = "";
    player.hotbar.forEach(function (type, index) {
      hotbarElement.appendChild(createHotbarSlot(type, index, false));
    });
    selectHotbar(selectedHotbarIndex);
  }

  function renderInventory() {
    inventoryGrid.innerHTML = "";
    PLACEABLE_TYPES.forEach(function (type) {
      const definition = BLOCKS[type];
      const item = document.createElement("button");
      item.type = "button";
      item.className = "inventory-item";
      item.title = definition.name;

      const icon = document.createElement("img");
      icon.alt = definition.name;
      icon.draggable = false;
      if (type === "grass") icon.classList.add("biome-grass");
      if (type === "leaves") icon.classList.add("biome-leaves");
      let iconSourceIndex = 0;
      icon.src = TEXTURE_BASES[iconSourceIndex] + TEXTURE_FILES[definition.icon];
      icon.onerror = function () {
        iconSourceIndex += 1;
        if (iconSourceIndex < TEXTURE_BASES.length) {
          icon.src = TEXTURE_BASES[iconSourceIndex] + TEXTURE_FILES[definition.icon];
        } else {
          icon.onerror = null;
          icon.src = createFallbackCanvas(definition.icon).toDataURL();
        }
      };

      const label = document.createElement("span");
      label.textContent = definition.name;

      item.appendChild(icon);
      item.appendChild(label);
      item.addEventListener("click", function () {
        player.hotbar[selectedHotbarIndex] = type;
        playSound("click");
        rebuildHotbarUi();
        renderInventory();
        scheduleSave();
        showToast(definition.name + " 已装入快捷栏 " + (selectedHotbarIndex + 1));
      });

      inventoryGrid.appendChild(item);
    });

    inventoryHotbar.innerHTML = "";
    player.hotbar.forEach(function (type, index) {
      const slot = createHotbarSlot(type, index, true);
      if (index === selectedHotbarIndex) slot.classList.add("selected");
      inventoryHotbar.appendChild(slot);
    });

    updateAppleHud();
  }

  function openInventory() {
    if (!worldActive || uiMode === "death") return;
    setUiMode("inventory");
    renderInventory();
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function closeInventoryAndResume() {
    setUiMode("game");
    requestGamePointerLock();
  }

  // =========================
  // 12. UI 模式与菜单
  // =========================
  function setUiMode(mode) {
    uiMode = mode;
    menuScreen.hidden = true;
    inventoryScreen.hidden = true;
    deathScreen.hidden = true;
    menuMain.hidden = true;
    menuSaves.hidden = true;
    menuPause.hidden = true;

    if (mode === "menu") {
      menuScreen.hidden = false;
      menuMain.hidden = false;
      survivalHud.hidden = true;
      document.body.classList.remove("playing");
    } else if (mode === "slots") {
      menuScreen.hidden = false;
      menuSaves.hidden = false;
      renderSaveSlots();
      survivalHud.hidden = true;
      document.body.classList.remove("playing");
    } else if (mode === "pause") {
      menuScreen.hidden = false;
      menuPause.hidden = false;
      survivalHud.hidden = !worldActive;
      document.body.classList.remove("playing");
    } else if (mode === "inventory") {
      inventoryScreen.hidden = false;
      survivalHud.hidden = false;
      document.body.classList.remove("playing");
    } else if (mode === "death") {
      deathScreen.hidden = false;
      survivalHud.hidden = false;
      document.body.classList.remove("playing");
    } else if (mode === "game") {
      survivalHud.hidden = false;
      document.body.classList.add("playing");
    }
  }

  function requestGamePointerLock() {
    try {
      const request = canvas.requestPointerLock();
      if (request && request.catch) {
        request.catch(function () {
          showToast("无法锁定鼠标，请再次点击进入");
        });
      }
    } catch (error) {
      showToast("当前浏览器不支持鼠标锁定，请使用 Chrome / Edge");
    }
  }

  function clearMovementKeys() {
    Object.keys(keys).forEach(function (key) {
      keys[key] = false;
    });
    player.sneaking = false;
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    toastElement.textContent = message;
    toastElement.classList.add("visible");
    toastTimer = window.setTimeout(function () {
      toastElement.classList.remove("visible");
    }, 1800);
  }

  function bindEvents() {
    showSavesButton.addEventListener("click", function () {
      playSound("click");
      setUiMode("slots");
    });

    backMenuButton.addEventListener("click", function () {
      playSound("click");
      setUiMode("menu");
    });

    resumeButton.addEventListener("click", function () {
      playSound("click");
      setUiMode("game");
      requestGamePointerLock();
    });

    saveExitButton.addEventListener("click", function () {
      playSound("click");
      saveGame();
      worldActive = false;
      activeSlotIndex = -1;
      rebuildAllChunks();
      setUiMode("menu");
      showToast("已保存并返回主菜单");
    });

    closeInventoryButton.addEventListener("click", function () {
      playSound("click");
      closeInventoryAndResume();
    });

    eatButton.addEventListener("click", function () {
      eatApple();
    });

    respawnButton.addEventListener("click", function () {
      playSound("click");
      respawnFromDeath();
    });

    document.addEventListener("pointerlockchange", function () {
      pointerLocked = document.pointerLockElement === canvas;
      clearMovementKeys();

      if (pointerLocked && uiMode === "game") {
        document.body.classList.add("playing");
        menuScreen.hidden = true;
        return;
      }

      // 解锁后：游戏中 -> 暂停菜单；背包/死亡界面保持自身显示。
      if (!pointerLocked) {
        if (uiMode === "game") {
          setUiMode("pause");
          saveGame();
        }
      }
    });

    document.addEventListener("pointerlockerror", function () {
      showToast("鼠标锁定失败，请检查浏览器权限后重试");
    });

    document.addEventListener("mousemove", function (event) {
      if (!pointerLocked || uiMode !== "game") return;
      player.yaw -= event.movementX * 0.0022;
      player.pitch -= event.movementY * 0.0022;
      player.pitch = THREE.MathUtils.clamp(player.pitch, -Math.PI / 2 + 0.01, Math.PI / 2 - 0.01);
    });

    document.addEventListener("keydown", function (event) {
      keys[event.code] = true;

      if (event.code === "KeyE" && !event.repeat) {
        event.preventDefault();
        if (uiMode === "inventory") {
          closeInventoryAndResume();
        } else if (uiMode === "game") {
          openInventory();
        }
      }

      if (event.code === "KeyF" && !event.repeat && uiMode === "game") {
        event.preventDefault();
        eatApple();
      }

      if (event.code === "Space") {
        event.preventDefault();
        if (pointerLocked && uiMode === "game" && player.onGround && !event.repeat) {
          player.verticalVelocity = 8.4;
          player.onGround = false;
          player.maxFallY = Math.max(player.maxFallY, player.position.y);
          player.hunger = Math.max(0, player.hunger - 0.06);
          playSound("jump");
        }
      }

      if (/^Digit[1-9]$/.test(event.code) && uiMode === "game") {
        selectHotbar(Number(event.code.slice(5)) - 1);
      }
    });

    document.addEventListener("keyup", function (event) {
      keys[event.code] = false;
    });

    document.addEventListener("mousedown", function (event) {
      if (!pointerLocked || uiMode !== "game") return;
      event.preventDefault();
      if (event.button === 0) breakTargetBlock();
      if (event.button === 2) placeSelectedBlock();
    });

    document.addEventListener("contextmenu", function (event) {
      event.preventDefault();
    });

    document.addEventListener("wheel", function (event) {
      if (!pointerLocked || uiMode !== "game") return;
      event.preventDefault();
      selectHotbar(selectedHotbarIndex + (event.deltaY > 0 ? 1 : -1));
    }, { passive: false });

    window.addEventListener("blur", clearMovementKeys);
    window.addEventListener("resize", resizeRenderer);

    canvas.addEventListener("webglcontextlost", function (event) {
      event.preventDefault();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      loadingStatus.textContent = "图形上下文暂时丢失，正在等待浏览器恢复…";
    });

    // 进入游戏后点击画面锁定鼠标；避免在菜单点击时因指针锁定流程卡死 UI。
    canvas.addEventListener("mousedown", function () {
      if (worldActive && uiMode === "game" && !pointerLocked) {
        requestGamePointerLock();
      }
    });

    canvas.addEventListener("webglcontextrestored", function () {
      rebuildAllChunks();
      loadingStatus.textContent = "图形资源已恢复。";
    });
  }

  function resizeRenderer() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  }

  // =========================
  // 13. 昼夜氛围
  // =========================
  function lerpColor(a, b, t) {
    const color = new THREE.Color(a);
    color.lerp(new THREE.Color(b), t);
    return color;
  }

  function updateDayNight(deltaTime) {
    dayTime = (dayTime + deltaTime / DAY_LENGTH_MS) % 1;
    // dayTime: 0 正午 -> 0.5 午夜
    const daylight = 0.5 + 0.5 * Math.cos(dayTime * Math.PI * 2);
    const skyColor = lerpColor(0x0d1526, 0x9cc5d8, daylight);
    scene.background.copy(skyColor);
    if (scene.fog) scene.fog.color.copy(skyColor);

    if (hemisphereLight) {
      hemisphereLight.intensity = 0.28 + daylight * 0.72;
      hemisphereLight.color.set(daylight > 0.45 ? 0xe5f3ff : 0x8aa4d8);
    }
    if (sunLight) {
      sunLight.intensity = 0.18 + daylight * 0.62;
    }
  }

  // =========================
  // 14. 初始化与主循环
  // =========================
  function initialize() {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setClearColor(0x9cc5d8);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9cc5d8);
    scene.fog = new THREE.Fog(0x9cc5d8, 38, 88);

    camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 120);
    hemisphereLight = new THREE.HemisphereLight(0xe5f3ff, 0x586143, 0.9);
    scene.add(hemisphereLight);
    sunLight = new THREE.DirectionalLight(0xfff2d3, 0.72);
    sunLight.position.set(35, 55, 22);
    scene.add(sunLight);

    const outlineGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.008, 1.008, 1.008));
    selectionBox = new THREE.LineSegments(outlineGeometry, new THREE.LineBasicMaterial({ color: 0x172014, transparent: true, opacity: 0.88 }));
    selectionBox.visible = false;
    scene.add(selectionBox);
    initializeParticleSystem();

    resizeRenderer();
    loadTextures();
    rebuildHotbarUi();
    updateSurvivalHud();
    updateAppleHud();
    bindEvents();
    setUiMode("menu");

    worldReady = true;
    requestAnimationFrame(animate);
  }

  function animate(now) {
    requestAnimationFrame(animate);
    try {
      const deltaTimeMs = Math.min(now - lastFrameTime, 50);
      const deltaTime = deltaTimeMs / 1000;
      lastFrameTime = now;

      if (worldActive) {
        updateDayNight(deltaTime);
        if (pointerLocked && uiMode === "game") {
          updatePlayer(deltaTime);
        }
        updateCamera();
        ensureChunksAroundPlayer(false);
        updateParticles(deltaTime);
        updateSelection();

        if (now - lastAutoSaveTime >= AUTOSAVE_INTERVAL_MS) {
          lastAutoSaveTime = now;
          saveGame();
        }
      }

      renderer.render(scene, camera);

      fpsFrames += 1;
      if (now - fpsStartTime >= 500) {
        currentFps = Math.round(fpsFrames * 1000 / (now - fpsStartTime));
        fpsFrames = 0;
        fpsStartTime = now;
      }

      if (worldActive) {
        statsElement.textContent = "X " + player.position.x.toFixed(1) + "  Y " + player.position.y.toFixed(1) + "  Z " + player.position.z.toFixed(1) +
          "  ·  " + currentFps + " FPS  ·  区块 " + chunkMeshes.size + "  ·  编辑 " + worldEdits.size;
      } else {
        statsElement.textContent = "选择存档后开始游戏 · " + currentFps + " FPS";
      }
    } catch (error) {
      statsElement.textContent = "运行错误：" + error.message;
      console.error("animate 错误：", error);
    }
  }

  window.addEventListener("beforeunload", function () {
    if (worldReady && worldActive) saveGame();
    chunkMeshes.forEach(function (mesh) {
      mesh.geometry.dispose();
    });
    Object.keys(materials).forEach(function (key) {
      materials[key].dispose();
    });
    Object.keys(textures).forEach(function (key) {
      textures[key].dispose();
    });
    Object.keys(itemTextures).forEach(function (key) {
      itemTextures[key].dispose();
    });
    if (particleGeometry) particleGeometry.dispose();
    if (particleMaterial) particleMaterial.dispose();
    if (particleTexture) particleTexture.dispose();
    if (renderer) renderer.dispose();
  });

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden" && worldReady && worldActive) saveGame();
  });

  try {
    initialize();
  } catch (error) {
    console.error("游戏初始化失败：", error);
    showSavesButton.disabled = true;
    loadingStatus.textContent = "初始化失败：" + error.message + "。请确认浏览器已启用 WebGL。";
  }
})();

/*
运行方法：
1. 将 index.html、style.css、game.js 放在同一目录，保持文件名不变。
2. 保持网络连接，双击 index.html，用最新版 Chrome / Edge 打开。
3. 点击“开始游戏”→ 选择/创建存档（每个存档为独立随机种子世界，创建后种子锁定）。
4. WASD 移动，鼠标环顾，空格跳跃，Shift 疾跑，Ctrl 潜行，E 背包，F 吃苹果，Esc 暂停。

已实现：
- 主界面 3 个存档槽：新建 / 进入 / 删除，种子随机且不可更改。
- 无限区块地形、第一人称、挖掘放置、粒子、昼夜氛围、简易音效。
- 23 种可放置方块 + 基岩；背包（E）可改装 9 格快捷栏。
- 血量 / 饥饿值：摔落与虚空伤害、饥饿消耗、吃苹果、饥饿充足缓慢回血、死亡重生。
- LocalStorage 自动保存（编辑、位置、背包、生存状态、时间）。

可扩展：合成与工具耐久、水体、更多生物、联机、导出/导入存档。
*/
