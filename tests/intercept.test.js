import test from "node:test";
import assert from "node:assert/strict";
import { findInterceptors } from "../scripts/foundry/intercept.js";

function actor(id, { alliance = "party", slugs = [], hp = 20, conditions = [], effects = [] } = {}) {
  return {
    id,
    uuid: `Actor.${id}`,
    name: id,
    alliance,
    items: slugs.map((slug) => ({ slug })),
    itemTypes: { effect: effects },
    attributes: { hp: { value: hp } },
    hasCondition: (slug) => conditions.includes(slug),
    isAllyOf(other) { return other.alliance === this.alliance; },
    testUserPermission: () => true,
  };
}

function sceneWith(entries) {
  const scene = { id: "scene", grid: { size: 100, distance: 5, type: 1 }, tokens: [] };
  for (const [index, entry] of entries.entries()) {
    scene.tokens.push({ id: `t${index}`, uuid: `Scene.scene.Token.t${index}`, parent: scene, actor: entry.actor, x: entry.col * 100, y: entry.row * 100, width: 1, height: 1 });
  }
  return scene;
}

function withGame(callback) {
  const previous = globalThis.game;
  const gm = { id: "gm", isGM: true, active: true };
  globalThis.game = { user: gm, users: Object.assign([gm], { activeGM: gm }), combat: null, settings: { get: () => { throw new Error("unregistered"); } } };
  try { return callback(); } finally { globalThis.game = previous; }
}

const slash = (total) => ({ total, instances: [{ type: "slashing", total, materials: new Set() }] });

test("a guardian within 10 feet of a damaged ally is offered Intercept Attack", () => withGame(() => {
  const ally = actor("ally");
  const guardian = actor("guardian", { slugs: ["intercept-attack"] });
  const scene = sceneWith([{ actor: ally, col: 5, row: 5 }, { actor: guardian, col: 3, row: 5 }]);
  const candidates = findInterceptors({ ally, allyToken: scene.tokens[0], damage: slash(10), attacker: null });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].guardian, guardian);
  assert.equal(candidates[0].distance, 10);
}));

test("guardians too far away, unconscious, or hostile are skipped", () => withGame(() => {
  const ally = actor("ally");
  const far = actor("far", { slugs: ["intercept-attack"] });
  const asleep = actor("asleep", { slugs: ["intercept-attack"], conditions: ["unconscious"] });
  const foe = actor("foe", { slugs: ["intercept-attack"], alliance: "opposition" });
  const scene = sceneWith([
    { actor: ally, col: 5, row: 5 }, { actor: far, col: 2, row: 5 }, { actor: asleep, col: 6, row: 5 }, { actor: foe, col: 4, row: 5 },
  ]);
  assert.equal(findInterceptors({ ally, allyToken: scene.tokens[0], damage: slash(10) }).length, 0);
}));

test("damage from the guardian's taunted enemy extends the reach to 15 feet", () => withGame(() => {
  const ally = actor("ally");
  const guardian = actor("guardian", { slugs: ["intercept-attack"] });
  const enemy = actor("enemy", {
    alliance: "opposition",
    effects: [{ slug: "effect-taunt", system: { context: { origin: { actor: "Actor.guardian" } } } }],
  });
  const scene = sceneWith([{ actor: ally, col: 5, row: 5 }, { actor: guardian, col: 2, row: 5 }]);
  assert.equal(findInterceptors({ ally, allyToken: scene.tokens[0], damage: slash(8) }).length, 0);
  const candidates = findInterceptors({ ally, allyToken: scene.tokens[0], damage: slash(8), attacker: enemy });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].sourceTaunted, true);
}));

test("fire damage needs Energy Interceptor", () => withGame(() => {
  const fire = { total: 6, instances: [{ type: "fire", total: 6, materials: new Set() }] };
  const ally = actor("ally");
  const plain = actor("plain", { slugs: ["intercept-attack"] });
  const energetic = actor("energetic", { slugs: ["intercept-attack", "energy-interceptor"] });
  const scene = sceneWith([{ actor: ally, col: 5, row: 5 }, { actor: plain, col: 4, row: 5 }, { actor: energetic, col: 6, row: 5 }]);
  const candidates = findInterceptors({ ally, allyToken: scene.tokens[0], damage: fire });
  assert.deepEqual(candidates.map((candidate) => candidate.guardian.id), ["energetic"]);
}));

test("Shield Block with Intercept Attack needs a second reaction", async () => {
  const { shieldBlockOption, shieldBlockApplies } = await import("../scripts/domain/intercept.js");
  assert.deepEqual(shieldBlockOption({ shieldReady: false, reactionsLeft: 2 }), { show: false, available: false, reason: null });
  assert.equal(shieldBlockOption({ shieldReady: true, reactionsLeft: 2 }).available, true);
  assert.equal(shieldBlockOption({ shieldReady: true, reactionsLeft: Infinity }).available, true);
  const single = shieldBlockOption({ shieldReady: true, reactionsLeft: 1 });
  assert.equal(single.show, true);
  assert.equal(single.available, false);
  assert.match(single.reason, /second reaction/);
  // Quick Shield Block's reaction pays for the Shield Block next to a single Intercept Attack reaction.
  assert.equal(shieldBlockOption({ shieldReady: true, reactionsLeft: 1, shieldBlockReactions: 1 }).available, true);
  assert.equal(shieldBlockApplies({ requested: true, spent: 1 }), false);
  assert.equal(shieldBlockApplies({ requested: true, spent: 2 }), true);
  assert.equal(shieldBlockApplies({ requested: true, spent: 1, forced: true }), true);
  assert.equal(shieldBlockApplies({ requested: false, spent: 2 }), false);
});
