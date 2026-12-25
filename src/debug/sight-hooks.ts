// Debug hooks for the words and circles on the picture (window.__lw):
// sight(): what Bolt's sight frames now; sightState(): why a thing has no circle; headWords(): where the words above his head stand; bolt: his box on the screen.
// boltOut(): how far (px) the drawn Bolt reaches out of those boxes, and how tall he is drawn (m).
// words(): what 「ミラのことば」 lists, newest first. lampAt() / lastHint(): what the work lamp and the last hint point at; lampLight(): how
// bright the lamp's light is. lookAz(): the azimuth the view is turned to (degrees).
import { sightMarks, sightState } from '../ui/sight';
import { headWords } from '../ui/overhead';
import * as THREE from 'three';
import { B, bolt } from '../actors/bolt';
import { gapTo } from '../ui/sight-rules';
import { boltBox, boltBoxes, project, tipBox } from '../ui/view';
import { words } from '../ui/words';
import { lampAt, lastHintAt } from '../puzzles/last-hint';
import { LAMP } from '../world/lamp';
import { cam } from '../camera/state';
import { addHooks } from './hooks';

function boltOut(): { px: number; tall: number } {
  const out = { px: 0, tall: 0 }, p = new THREE.Vector3();
  bolt.group.updateWorldMatrix(true, true);
  bolt.group.traverseVisible((o) => {
    const m = o as THREE.Mesh, mat = m.material as THREE.Material | undefined;
    if (!m.isMesh || !mat || mat.blending === THREE.AdditiveBlending) return; // lights and glows are no part of his body
    const n = m.geometry.getAttribute('position').count;
    for (let i = 0; i < n; i += 3) {
      m.localToWorld(m.getVertexPosition(i, p));
      out.tall = Math.max(out.tall, p.y - B.pos.y);
      const q = project(p);
      out.px = Math.max(out.px, Math.min(...boltBoxes.map((b) => gapTo(q.x, q.y, b))));
    }
  });
  return out;
}

addHooks({
  sight: sightMarks,
  sightState,
  headWords: () => ({ box: headWords.box, bolt: { ...boltBox }, tip: { ...tipBox } }),
  boltOut,
  words,
  lampAt,
  lampLight: () => LAMP.spot.intensity,
  lastHint: lastHintAt,
  lookAz: () => (((-cam.yaw * 180) / Math.PI) % 360 + 360) % 360,
});
