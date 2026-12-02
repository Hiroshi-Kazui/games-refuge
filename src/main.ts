import { parseBlessingFromSearch } from './core/blessing';
import { GameEngine } from './engine/gameEngine';
import { loadGameAssets } from './engine/renderer';

async function bootstrap(): Promise<void> {
  const webglCanvas = document.getElementById('game-canvas');
  const fxCanvas = document.getElementById('fx-canvas');
  if (!(webglCanvas instanceof HTMLCanvasElement) || !(fxCanvas instanceof HTMLCanvasElement)) {
    throw new Error('Missing #game-canvas or #fx-canvas element');
  }

  const blessing = parseBlessingFromSearch(window.location.search);
  const assets = await loadGameAssets();
  const engine = new GameEngine(webglCanvas, fxCanvas, assets, blessing);
  engine.start();
}

void bootstrap();
