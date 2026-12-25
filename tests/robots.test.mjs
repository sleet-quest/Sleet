// The three robots behind the page, checked without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { KEEPER, keeperStill, PLAIN } from '../lib/stage/keeper.js';
import { block, flatten, limb } from '../lib/stage/rig.js';
import { SLEEPER, sleeperStill, SNOWFIELD } from '../lib/stage/sleeper.js';
import { volume } from '../lib/stage/solid.js';
import { VALLEY, WALKER, walkerStill } from '../lib/stage/walker.js';

const names = (node) => [node.name, ...(node.kids ?? []).flatMap(names)].filter(Boolean);
const paint = () => '#ffffff';

test('the parts are closed and face outward', () => {
  assert.ok(volume(block([1, 2, 1], paint)) > 0);
  for (const b of [[1, 0, 0], [0, -1, 0], [0.3, 0.8, -0.5]]) assert.ok(volume(limb([0, 0, 0], b, 0.2, paint)) > 0);
});

test('every joint that moves has a name, and each name once', () => {
  const need = [
    [WALKER, ['chest', 'head', 'eyes', 'grille', 'leftArm', 'rightElbow', 'leftHand', 'rightLeg', 'leftKnee']],
    [KEEPER, ['reach', 'fore', 'palm', 'head', 'slit', 'core']],
    [SLEEPER, ['head', 'eyes', 'hat', 'vent']],
  ];
  for (const [tree, list] of need) {
    const all = names(tree);
    assert.equal(new Set(all).size, all.length);
    for (const name of list) assert.ok(all.includes(name), name);
  }
});

test('each scene stays light', () => {
  for (const [tree, ground] of [[WALKER, VALLEY], [KEEPER, PLAIN], [SLEEPER, SNOWFIELD]]) {
    const n = flatten(tree).faces.length + ground.length;
    assert.ok(n > 1500 && n < 20_000, String(n));
  }
});

test('the still pictures hold no broken numbers and exist in public/', () => {
  for (const draw of [walkerStill, keeperStill, sleeperStill]) for (const [w, h] of [[1600, 900], [390, 700]]) {
    for (const { d, fill, stroke } of draw(w, h)) assert.doesNotMatch(`${d}${fill}${stroke}`, /NaN|Infinity/);
  }
  for (const name of ['walker', 'keeper', 'sleeper']) assert.ok(fs.existsSync(new URL(`../public/robot-${name}.webp`, import.meta.url)));
});
