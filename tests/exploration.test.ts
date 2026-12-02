import { describe, expect, it } from 'vitest';
import {
  applyScriptureGuidanceHint,
  checkBiblicalLandmarks,
  checkClueDiscovery,
  createExplorationState,
  resolveBlockCollision,
} from '../src/core/exploration';

describe('open-world exploration, clues & biblical landmarks', () => {
  it('places shelter in a quadrant away from origin and leaves spawn area clear of blocks', () => {
    const state = createExplorationState(() => 0.1);
    const distFromOrigin = Math.hypot(state.shelterPos.x, state.shelterPos.y);
    expect(distFromOrigin).toBeGreaterThan(100);
    expect(state.clues.length).toBe(6);

    const resolvedSpawn = resolveBlockCollision(0, 0, 1.2, state.blocks);
    expect(resolvedSpawn.x).toBe(0);
    expect(resolvedSpawn.y).toBe(0);
  });

  it('progressively reveals sector, beacon, light trail, and exact shelter as clues are found', () => {
    const state = createExplorationState(() => 0.0);
    const first = state.clues[0]!;
    const found1 = checkClueDiscovery(state, first.x, first.z);
    expect(found1?.id).toBe(first.id);
    expect(state.discoveredCount).toBe(1);
    expect(state.sectorRevealed).toBe(true);
    expect(state.exactShelterRevealed).toBe(false);

    const lamp = state.clues.find((c) => c.kind === 'scripture_lamp')!;
    const foundLamp = checkClueDiscovery(state, lamp.x, lamp.z);
    expect(foundLamp?.scriptureRef).toBe('詩編 119:105');
    expect(state.lightTrailTimer).toBeGreaterThan(0);
    expect(state.beaconRevealed).toBe(true);

    const third = state.clues[2]!;
    checkClueDiscovery(state, third.x, third.z);
    expect(state.discoveredCount).toBe(3);
    expect(state.exactShelterRevealed).toBe(true);
  });

  it('triggers Matthew 7:13-14 wide road trap and narrow gate blessing accurately', () => {
    const state = createExplorationState(() => 0.0);
    const wideEv = checkBiblicalLandmarks(state, state.wideRoadGate.x, state.wideRoadGate.z, 0, -10, 0.1);
    expect(wideEv?.kind).toBe('wide_road_trap');
    expect(wideEv?.scriptureRef).toBe('マタイ 7:13');

    const narrowEv = checkBiblicalLandmarks(state, state.narrowRoadGate.x, state.narrowRoadGate.z, 0, -10, 0.1);
    expect(narrowEv?.kind).toBe('narrow_road_blessing');
    expect(narrowEv?.scriptureRef).toBe('マタイ 7:14');
    expect(state.narrowRoadGraceTimer).toBeGreaterThan(15);
    expect(state.lightTrailTimer).toBeGreaterThan(15);
  });

  it('triggers sand house collapse, faith shield pickup, rest oasis, and Lot wife retreat warning', () => {
    const state = createExplorationState(() => 0.0);
    const sandEv = checkBiblicalLandmarks(state, state.sandShelter.x, state.sandShelter.z, 0, 0, 0.1);
    expect(sandEv?.kind).toBe('sand_house_collapse');
    expect(state.sandShelter.collapsed).toBe(true);

    const shield = state.faithShields[0]!;
    const shieldEv = checkBiblicalLandmarks(state, shield.x, shield.z, 0, 0, 0.1);
    expect(shieldEv?.kind).toBe('faith_shield');
    expect(shieldEv?.scriptureRef).toBe('エフェソス 6:16');

    const oasisEv = checkBiblicalLandmarks(state, state.restOasis.x, state.restOasis.z, 0, 0, 0.1);
    expect(oasisEv?.kind).toBe('rest_oasis');

    state.exactShelterRevealed = true;
    const awayVx = -state.shelterPos.x;
    const awayVz = -state.shelterPos.y;
    let lotEv = null;
    for (let i = 0; i < 40; i++) {
      lotEv = checkBiblicalLandmarks(state, 0, 0, awayVx, awayVz, 0.1);
      if (lotEv) break;
    }
    expect(lotEv?.kind).toBe('lot_wife_warning');
    expect(lotEv?.scriptureRef).toBe('ルカ 17:32');
  });

  it('grants directional light-trail or beacon hints when guidance scriptures are cast', () => {
    const state = createExplorationState(() => 0.3);
    const msg1 = applyScriptureGuidanceHint(state, 'ps119_105');
    expect(msg1).toContain(state.shelterQuadrantJa);
    expect(state.lightTrailTimer).toBeGreaterThan(0);

    const msg2 = applyScriptureGuidanceHint(state, 'pr18_10');
    expect(msg2).toContain('光の柱');
    expect(state.beaconRevealed).toBe(true);
  });

  it('pushes actors cleanly outside city building blocks', () => {
    const state = createExplorationState(() => 0.0);
    const block = state.blocks[0]!;
    const insideX = (block.minX + block.maxX) / 2;
    const insideZ = (block.minZ + block.maxZ) / 2;
    const pushed = resolveBlockCollision(insideX, insideZ, 1.5, [block]);
    const stillInside =
      pushed.x > block.minX && pushed.x < block.maxX && pushed.y > block.minZ && pushed.y < block.maxZ;
    expect(stillInside).toBe(false);
  });
});
