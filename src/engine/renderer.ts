export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface AssetStore {
  sprites: Map<string, HTMLImageElement>;
}

const CUTIN_SPRITE_PATHS = [
  './assets/demons/fear.png',
  './assets/demons/temptation.png',
  './assets/demons/deception.png',
  './assets/demons/despair.png',
  './assets/demons/wrath.png',
  './assets/demons/boss.png',
] as const;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function loadGameAssets(): Promise<AssetStore> {
  const sprites = new Map<string, HTMLImageElement>();
  const results = await Promise.all(
    CUTIN_SPRITE_PATHS.map(async (path) => ({ path, img: await loadImage(path) })),
  );

  for (const { path, img } of results) {
    if (img) {
      sprites.set(path, img);
    }
  }

  return { sprites };
}
