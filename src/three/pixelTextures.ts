import * as THREE from 'three';
import { ITEMS_BY_ID } from '../data/itemsCatalog';

type PixelGrid = string[];
type Palette = Record<string, string>;

export interface SpriteDefinition {
  grid: PixelGrid;
  palette: Palette;
}

function hash2d(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function createCanvas(size = 16): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function fillPixel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, 1, 1);
}

function pick(palette: string[], r: number): string {
  return palette[Math.min(palette.length - 1, Math.floor(r * palette.length))];
}

const DIRT_COLORS = ['#7a5436', '#6b472d', '#865e3d', '#5c3b24', '#724d31'];
const GRASS_TOP_COLORS = ['#5d9c32', '#6ab03a', '#4e8829', '#77bd43', '#55922e'];
const STONE_COLORS = ['#7e7e7e', '#8b8b8b', '#707070', '#969696', '#676767'];
const PLANK_COLORS = ['#b58b52', '#a57c45', '#c2985d', '#966e3a'];

function drawDirt(ctx: CanvasRenderingContext2D, seed = 11): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      fillPixel(ctx, x, y, pick(DIRT_COLORS, hash2d(x, y, seed)));
    }
  }
}

function drawGrassTop(ctx: CanvasRenderingContext2D): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      fillPixel(ctx, x, y, pick(GRASS_TOP_COLORS, hash2d(x, y, 22)));
    }
  }
}

function drawGrassSide(ctx: CanvasRenderingContext2D): void {
  drawDirt(ctx, 19);
  for (let x = 0; x < 16; x++) {
    const depth = 3 + Math.floor(hash2d(x, 0, 31) * 3);
    for (let y = 0; y < depth; y++) {
      fillPixel(ctx, x, y, pick(GRASS_TOP_COLORS, hash2d(x, y, 41)));
    }
  }
}

function drawStone(ctx: CanvasRenderingContext2D, seed = 55): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const n = hash2d(Math.floor(x / 2), y, seed) * 0.55 + hash2d(x, y, seed + 3) * 0.45;
      fillPixel(ctx, x, y, pick(STONE_COLORS, n));
    }
  }
}

function drawCobblestone(ctx: CanvasRenderingContext2D): void {
  drawStone(ctx, 71);
  ctx.fillStyle = '#505050';
  for (let y = 0; y < 16; y += 4) {
    ctx.fillRect(0, y, 16, 1);
    const offset = (y / 4) % 2 === 0 ? 0 : 4;
    for (let x = offset; x < 16; x += 8) {
      ctx.fillRect(x, y, 1, 4);
    }
  }
  ctx.fillStyle = '#a4a4a4';
  for (let y = 1; y < 16; y += 4) {
    ctx.fillRect(1, y, 5, 1);
    ctx.fillRect(9, y, 5, 1);
  }
}

function drawOakPlanks(ctx: CanvasRenderingContext2D): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (y % 4 === 0) {
        fillPixel(ctx, x, y, '#6e4e26');
      } else if ((y < 4 && x === 7) || (y >= 4 && y < 8 && x === 14) || (y >= 8 && y < 12 && x === 3) || (y >= 12 && x === 10)) {
        fillPixel(ctx, x, y, '#6e4e26');
      } else {
        fillPixel(ctx, x, y, pick(PLANK_COLORS, hash2d(x, Math.floor(y / 2), 99)));
      }
    }
  }
}

function drawOakLogSide(ctx: CanvasRenderingContext2D): void {
  const bark = ['#5b4328', '#4c371f', '#6b5031', '#3f2d18'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const streak = hash2d(x, Math.floor(y / 3), 120);
      fillPixel(ctx, x, y, pick(bark, streak));
    }
  }
}

function drawOakLogTop(ctx: CanvasRenderingContext2D): void {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const border = x === 0 || x === 15 || y === 0 || y === 15;
      if (border) {
        fillPixel(ctx, x, y, '#4e3820');
      } else {
        const dx = Math.abs(x - 7.5);
        const dy = Math.abs(y - 7.5);
        const dist = Math.max(dx, dy);
        fillPixel(ctx, x, y, Math.floor(dist) % 2 === 0 ? '#c49d64' : '#a8804a');
      }
    }
  }
}

function drawCraftingTop(ctx: CanvasRenderingContext2D): void {
  drawOakPlanks(ctx);
  ctx.fillStyle = '#51371a';
  ctx.fillRect(1, 1, 14, 14);
  ctx.fillStyle = '#c89b5d';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillRect(2 + c * 4, 2 + r * 4, 3, 3);
    }
  }
}

function drawCraftingSide(ctx: CanvasRenderingContext2D): void {
  drawOakPlanks(ctx);
  ctx.fillStyle = '#4f3518';
  ctx.fillRect(0, 0, 16, 3);
  ctx.fillStyle = '#757575';
  ctx.fillRect(3, 5, 3, 6);
  ctx.fillStyle = '#a0a0a0';
  ctx.fillRect(3, 5, 2, 4);
  ctx.fillStyle = '#51371a';
  ctx.fillRect(9, 6, 4, 5);
}

function drawChestFace(ctx: CanvasRenderingContext2D, isFront: boolean): void {
  ctx.fillStyle = '#9b6b33';
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = '#533516';
  ctx.fillRect(0, 0, 16, 1);
  ctx.fillRect(0, 15, 16, 1);
  ctx.fillRect(0, 0, 1, 16);
  ctx.fillRect(15, 0, 1, 16);
  ctx.fillStyle = '#3b240d';
  ctx.fillRect(0, 5, 16, 1);
  ctx.fillStyle = '#b48041';
  for (let y = 2; y < 14; y += 3) {
    ctx.fillRect(2, y, 12, 1);
  }
  if (isFront) {
    ctx.fillStyle = '#d7dbe0';
    ctx.fillRect(6, 4, 4, 4);
    ctx.fillStyle = '#6c727a';
    ctx.fillRect(7, 5, 2, 2);
  }
}

function drawGlass(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgba(170, 232, 245, 0.28)';
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = '#b8f0fa';
  ctx.fillRect(0, 0, 16, 1);
  ctx.fillRect(0, 15, 16, 1);
  ctx.fillRect(0, 0, 1, 16);
  ctx.fillRect(15, 0, 1, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(3, 3, 2, 1);
  ctx.fillRect(4, 2, 2, 1);
  ctx.fillRect(10, 11, 2, 1);
  ctx.fillRect(11, 10, 2, 1);
}

function drawTntSide(ctx: CanvasRenderingContext2D): void {
  for (let x = 0; x < 16; x++) {
    ctx.fillStyle = x % 2 === 0 ? '#c93326' : '#a6261b';
    ctx.fillRect(x, 0, 1, 16);
  }
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 5, 16, 6);
  ctx.fillStyle = '#1d1d1d';
  ctx.fillRect(2, 6, 3, 1);
  ctx.fillRect(3, 6, 1, 4);
  ctx.fillRect(6, 6, 1, 4);
  ctx.fillRect(7, 7, 1, 1);
  ctx.fillRect(8, 8, 1, 1);
  ctx.fillRect(9, 6, 1, 4);
  ctx.fillRect(11, 6, 3, 1);
  ctx.fillRect(12, 6, 1, 4);
}

function drawTntTop(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#8b241b';
  ctx.fillRect(0, 0, 16, 16);
  for (let y = 1; y < 15; y += 3) {
    for (let x = 1; x < 15; x += 3) {
      ctx.fillStyle = '#d33a2c';
      ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = '#f2e8cf';
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawOre(ctx: CanvasRenderingContext2D, colors: string[], seed: number): void {
  drawStone(ctx, seed);
  const spots: Array<[number, number]> = [
    [3, 3],
    [4, 4],
    [10, 2],
    [11, 3],
    [6, 8],
    [7, 9],
    [2, 11],
    [3, 12],
    [11, 10],
    [12, 11],
  ];
  spots.forEach(([x, y], i) => {
    fillPixel(ctx, x, y, colors[i % colors.length]);
    fillPixel(ctx, x + 1, y, colors[(i + 1) % colors.length]);
  });
}

export const ITEM_SPRITES: Record<string, SpriteDefinition> = {
  diamond: {
    grid: [
      '................',
      '......oooo......',
      '....oobbbboo....',
      '...obllllllbo...',
      '..obllwwwwllbo..',
      '..obllwbbwllbo..',
      '..obllllllllbo..',
      '...obllllllbo...',
      '....obbllbbo....',
      '.....obbbbo.....',
      '......obbo......',
      '.......oo.......',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#164c56',
      b: '#2cc7db',
      l: '#7ef3ff',
      w: '#e8ffff',
    },
  },
  emerald: {
    grid: [
      '................',
      '.....oooooo.....',
      '....ogllllgo....',
      '...ogllwwllgo...',
      '...oglgggglgo...',
      '...oglgggglgo...',
      '...oggggggggo...',
      '...ogggddgggo...',
      '....ogddddgo....',
      '.....ogddgo.....',
      '......oooo......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#0c4b23',
      g: '#1cb752',
      l: '#75ff9d',
      w: '#dbffe7',
      d: '#108439',
    },
  },
  iron_ingot: {
    grid: [
      '................',
      '................',
      '.......ooooo....',
      '.....oolllllo...',
      '....olllwwwllo..',
      '...olllllggggo..',
      '..olllggggdddo..',
      '..ogggggddddd...',
      '..ogggddddddo...',
      '...oddddddoo....',
      '....oooooo......',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#424242',
      l: '#e4e4e4',
      w: '#ffffff',
      g: '#b5b5b5',
      d: '#808080',
    },
  },
  redstone: {
    grid: [
      '................',
      '................',
      '......oo........',
      '.....orbo.......',
      '....orrrro..oo..',
      '..ooorbrrroorro.',
      '.orrrbrrrrorrbo.',
      '.orrbrrrrrrrrro.',
      '..oorrrrrrrrrbo.',
      '...oorrrbrrroo..',
      '....oorrrroo....',
      '......oooo......',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#590808',
      r: '#d91616',
      b: '#ff6666',
    },
  },
  diamond_sword: {
    grid: [
      '.............oo.',
      '............obbo',
      '...........obwbo',
      '..........obwbo.',
      '.........obwbo..',
      '........obwbo...',
      '.......obwbo....',
      '......obwbo.....',
      '...ooobwbo......',
      '...obddbo.......',
      '....obbo........',
      '...osobo........',
      '..osoooboo......',
      '.oso............',
      '.oo.............',
      '................',
    ],
    palette: {
      o: '#163f47',
      b: '#2ec6d6',
      w: '#9ef8ff',
      d: '#187d8b',
      s: '#7b532b',
    },
  },
  diamond_pickaxe: {
    grid: [
      '................',
      '......oooooo....',
      '....oobbbwbbo...',
      '...obbwbbbbbbo..',
      '..obbo....obbo..',
      '..obo....osbo...',
      '........oso.....',
      '.......oso......',
      '......oso.......',
      '.....oso........',
      '....oso.........',
      '...oso..........',
      '..oso...........',
      '.oso............',
      '.oo.............',
      '................',
    ],
    palette: {
      o: '#183f47',
      b: '#30cbe0',
      w: '#aaf8ff',
      s: '#7d542c',
    },
  },
  torch: {
    grid: [
      '................',
      '.......yy.......',
      '......yffy......',
      '......foof......',
      '.......oo.......',
      '.......ss.......',
      '.......ss.......',
      '.......sd.......',
      '.......ss.......',
      '.......sd.......',
      '.......ss.......',
      '.......sd.......',
      '.......ss.......',
      '.......dd.......',
      '................',
      '................',
    ],
    palette: {
      y: '#fff47d',
      f: '#ff951c',
      o: '#332211',
      s: '#8f6033',
      d: '#634121',
    },
  },
  apple: {
    grid: [
      '................',
      '........ss......',
      '.......ssgg.....',
      '....oo.s.oo.....',
      '...orrorrrro....',
      '..orwwrrrrrro...',
      '..orwrrrrrrdo...',
      '..orrrrrrrrdo...',
      '..orrrrrrrddo...',
      '...orrrrrddo....',
      '....oorrddo.....',
      '.....ooooo......',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      s: '#6a4220',
      g: '#50a635',
      o: '#4d0b0b',
      r: '#df2323',
      w: '#ff8f8f',
      d: '#9f1212',
    },
  },
  golden_apple: {
    grid: [
      '................',
      '........ss......',
      '.......ssgg.....',
      '....oo.s.oo.....',
      '...oyyoyyyyo....',
      '..oywwyyyyyyo...',
      '..oywyyyyyydo...',
      '..oyyyyyyyydo...',
      '..oyyyyyyyddo...',
      '...oyyyyyddo....',
      '....ooyyddo.....',
      '.....ooooo......',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      s: '#6a4220',
      g: '#50a635',
      o: '#6f4c00',
      y: '#ffd528',
      w: '#fff9b8',
      d: '#d49400',
    },
  },
  bread: {
    grid: [
      '................',
      '................',
      '.....oooooo.....',
      '...oolllllloo...',
      '..ollwwwwllllo..',
      '..olllgggggggo..',
      '..oggggggddddo..',
      '..ogggddddddo...',
      '...oodddddoo....',
      '.....oooooo.....',
      '................',
      '................',
      '................',
      '................',
      '................',
      '................',
    ],
    palette: {
      o: '#5c3814',
      l: '#e0a958',
      w: '#f3cb85',
      g: '#c78938',
      d: '#9e6523',
    },
  },
};

function drawSpriteToCanvas(sprite: SpriteDefinition): HTMLCanvasElement {
  const canvas = createCanvas(16);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  for (let y = 0; y < 16; y++) {
    const row = sprite.grid[y] ?? '';
    for (let x = 0; x < 16; x++) {
      const ch = row[x];
      if (ch && ch !== '.' && sprite.palette[ch]) {
        fillPixel(ctx, x, y, sprite.palette[ch]);
      }
    }
  }
  return canvas;
}

function makeCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  return tex;
}

function buildBlockFaceCanvases(
  itemId: string
): { top: HTMLCanvasElement; side: HTMLCanvasElement; bottom: HTMLCanvasElement; front?: HTMLCanvasElement } {
  const top = createCanvas(16);
  const side = createCanvas(16);
  const bottom = createCanvas(16);
  const topCtx = top.getContext('2d')!;
  const sideCtx = side.getContext('2d')!;
  const bottomCtx = bottom.getContext('2d')!;

  switch (itemId) {
    case 'grass_block': {
      drawGrassTop(topCtx);
      drawGrassSide(sideCtx);
      drawDirt(bottomCtx, 13);
      return { top, side, bottom };
    }
    case 'dirt': {
      drawDirt(topCtx, 11);
      drawDirt(sideCtx, 14);
      drawDirt(bottomCtx, 17);
      return { top, side, bottom };
    }
    case 'stone': {
      drawStone(topCtx, 51);
      drawStone(sideCtx, 55);
      drawStone(bottomCtx, 59);
      return { top, side, bottom };
    }
    case 'cobblestone': {
      drawCobblestone(topCtx);
      drawCobblestone(sideCtx);
      drawCobblestone(bottomCtx);
      return { top, side, bottom };
    }
    case 'oak_log': {
      drawOakLogTop(topCtx);
      drawOakLogSide(sideCtx);
      drawOakLogTop(bottomCtx);
      return { top, side, bottom };
    }
    case 'oak_planks': {
      drawOakPlanks(topCtx);
      drawOakPlanks(sideCtx);
      drawOakPlanks(bottomCtx);
      return { top, side, bottom };
    }
    case 'crafting_table': {
      drawCraftingTop(topCtx);
      drawCraftingSide(sideCtx);
      drawOakPlanks(bottomCtx);
      return { top, side, bottom };
    }
    case 'chest': {
      const front = createCanvas(16);
      drawChestFace(topCtx, false);
      drawChestFace(sideCtx, false);
      drawChestFace(bottomCtx, false);
      drawChestFace(front.getContext('2d')!, true);
      return { top, side, bottom, front };
    }
    case 'glass': {
      drawGlass(topCtx);
      drawGlass(sideCtx);
      drawGlass(bottomCtx);
      return { top, side, bottom };
    }
    case 'tnt': {
      drawTntTop(topCtx);
      drawTntSide(sideCtx);
      drawTntTop(bottomCtx);
      return { top, side, bottom };
    }
    case 'diamond_ore': {
      drawOre(topCtx, ['#3ee5f7', '#9dfaff', '#1baac2'], 81);
      drawOre(sideCtx, ['#3ee5f7', '#9dfaff', '#1baac2'], 85);
      drawOre(bottomCtx, ['#3ee5f7', '#9dfaff', '#1baac2'], 89);
      return { top, side, bottom };
    }
    case 'gold_ore': {
      drawOre(topCtx, ['#ffd838', '#fff494', '#c98e12'], 91);
      drawOre(sideCtx, ['#ffd838', '#fff494', '#c98e12'], 95);
      drawOre(bottomCtx, ['#ffd838', '#fff494', '#c98e12'], 99);
      return { top, side, bottom };
    }
    default: {
      drawStone(topCtx, 101);
      drawStone(sideCtx, 102);
      drawStone(bottomCtx, 103);
      return { top, side, bottom };
    }
  }
}

const iconCache = new Map<string, string>();
const blockMaterialsCache = new Map<string, THREE.MeshStandardMaterial[]>();

function renderIsometricBlockIcon(
  top: HTMLCanvasElement,
  left: HTMLCanvasElement,
  right: HTMLCanvasElement,
  transparentGlass = false
): string {
  const out = document.createElement('canvas');
  out.width = 48;
  out.height = 48;
  const ctx = out.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = false;

  const cx = 24;
  const cy = 24;
  const w = 16;
  const h = 9;

  ctx.save();
  ctx.setTransform(1, 0.52, -1, 0.52, cx, cy - 16);
  ctx.drawImage(top, 0, 0, w, w);
  ctx.restore();

  ctx.save();
  ctx.setTransform(1, 0.52, 0, 1.15, cx - w, cy - 16 + h * 0.9);
  ctx.drawImage(left, 0, 0, w, w);
  if (!transparentGlass) {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, 0, w, w);
  }
  ctx.restore();

  ctx.save();
  ctx.setTransform(1, -0.52, 0, 1.15, cx, cy - 16 + h * 1.82);
  ctx.drawImage(right, 0, 0, w, w);
  if (!transparentGlass) {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(0, 0, w, w);
  }
  ctx.restore();

  return out.toDataURL();
}

export function getItemIconDataUrl(itemId: string): string {
  const cached = iconCache.get(itemId);
  if (cached) return cached;

  const def = ITEMS_BY_ID[itemId];
  let url = '';

  if (ITEM_SPRITES[itemId]) {
    const spriteCanvas = drawSpriteToCanvas(ITEM_SPRITES[itemId]);
    const out = document.createElement('canvas');
    out.width = 48;
    out.height = 48;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(spriteCanvas, 4, 4, 40, 40);
      url = out.toDataURL();
    }
  } else if (def && (def.shape === 'block' || def.shape === 'chest')) {
    const faces = buildBlockFaceCanvases(itemId);
    url = renderIsometricBlockIcon(
      faces.top,
      faces.front ?? faces.side,
      faces.side,
      itemId === 'glass'
    );
  }

  iconCache.set(itemId, url);
  return url;
}

export function getBlockMaterials(itemId: string): THREE.MeshStandardMaterial[] {
  const cached = blockMaterialsCache.get(itemId);
  if (cached) return cached;

  const faces = buildBlockFaceCanvases(itemId);
  const topTex = makeCanvasTexture(faces.top);
  const sideTex = makeCanvasTexture(faces.side);
  const bottomTex = makeCanvasTexture(faces.bottom);
  const frontTex = faces.front ? makeCanvasTexture(faces.front) : sideTex;

  const isGlass = itemId === 'glass';
  const makeMat = (map: THREE.Texture) =>
    new THREE.MeshStandardMaterial({
      map,
      transparent: isGlass,
      opacity: isGlass ? 0.72 : 1,
      roughness: isGlass ? 0.2 : 0.85,
      metalness: itemId.includes('ore') ? 0.15 : 0.04,
    });

  const materials = [
    makeMat(sideTex),
    makeMat(sideTex),
    makeMat(topTex),
    makeMat(bottomTex),
    makeMat(frontTex),
    makeMat(sideTex),
  ];

  blockMaterialsCache.set(itemId, materials);
  return materials;
}
