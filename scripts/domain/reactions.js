// A reaction pool: `general` reactions work for anything, `guardian` reactions
// only for reactions from guardian feats or class features (Ever Ready, Reaction Time).
// Ever Ready doesn't add a reaction: it guarantees the guardian has one when rolling initiative,
// usable only for guardian reactions. Only Reaction Time adds a second one.
// `boundless` (Boundless Reprisals) is a guardian-only reaction that exists only during an enemy's turn;
// it is present on the pool only for guardians with the feat.
// `shieldBlock` (Quick Shield Block) is an extra reaction gained at each turn start, usable only to
// Shield Block; it too is present only for guardians with the feat.

/** Quick Shield Block's slot: on the pool only with the feat, filled at turn starts. */
function withShieldBlock(pool, { quickShieldBlock = false } = {}, count = 0) {
  return quickShieldBlock ? { ...pool, shieldBlock: count } : pool;
}

export function initiativePool({ everReady = false, reactionTime = false, quickShieldBlock = false } = {}) {
  // Without Ever Ready the guardian has its normal reaction (the GM decides about reactions before the first turn).
  // Ever Ready's reaction, plus Reaction Time's extra one when rolling initiative; both guardian-only.
  const pool = everReady ? { general: 0, guardian: 1 + (reactionTime ? 1 : 0) } : { general: 1, guardian: 0 };
  // Quick Shield Block's reaction only arrives at the start of the guardian's turns.
  return withShieldBlock(pool, { quickShieldBlock }, 0);
}

/** The most reactions a guardian can hold at once, at initiative or at a turn start. */
export function maxReactionPool(traits = {}) {
  const atInitiative = initiativePool(traits);
  const atTurn = turnStartPool(traits);
  const max = {
    general: Math.max(atInitiative.general, atTurn.general),
    guardian: Math.max(atInitiative.guardian, atTurn.guardian),
  };
  if (atTurn.shieldBlock !== undefined) max.shieldBlock = atTurn.shieldBlock;
  return max;
}

/** Keep a pool within 0 and the most the guardian can hold at once (see maxReactionPool). */
export function clampPool(pool, max) {
  const limit = (value, top) => Math.min(Math.max(0, Math.floor(Number(value) || 0)), top);
  const clamped = { general: limit(pool?.general, max.general), guardian: limit(pool?.guardian, max.guardian) };
  if (max.boundless !== undefined) clamped.boundless = limit(pool?.boundless, max.boundless);
  if (max.shieldBlock !== undefined) clamped.shieldBlock = limit(pool?.shieldBlock, max.shieldBlock);
  return clamped;
}

export function turnStartPool({ reactionTime = false, quickShieldBlock = false } = {}) {
  return withShieldBlock({ general: 1, guardian: reactionTime ? 1 : 0 }, { quickShieldBlock }, 1);
}

/**
 * The most reactions the guardian can hold right now: its initiative pool before its first turn
 * (Ever Ready's reaction), its turn-start pool after it; Boundless Reprisals' only during an enemy's turn.
 */
export function currentLimit(traits = {}, { beforeFirstTurn = false, enemyTurn = false } = {}) {
  const limit = beforeFirstTurn ? initiativePool(traits) : turnStartPool(traits);
  return traits.boundless ? { ...limit, boundless: enemyTurn ? 1 : 0 } : limit;
}

/**
 * Give back `count` spent reactions, in the reverse of the order they are spent (general, then
 * guardian-only, then Boundless Reprisals, then Quick Shield Block), never past `limit`.
 */
export function restoreReactions(pool, limit, count = 1) {
  const next = { ...pool };
  for (let index = 0; index < count; index++) {
    const kind = ["general", "guardian", "boundless", "shieldBlock"].find((key) => limit[key] !== undefined && (next[key] ?? 0) < limit[key]);
    if (!kind) break;
    next[kind] = (next[kind] ?? 0) + 1;
  }
  return next;
}

/** Boundless Reprisals: the extra reaction is there for exactly the turns of the guardian's enemies. */
export function withBoundless(pool, enemyTurn) {
  return { ...pool, boundless: enemyTurn ? 1 : 0 };
}

/** Reactions left for a use; Quick Shield Block's counts only when the use is a Shield Block (`shieldBlock`). */
export function availableReactions(pool, { guardianReaction = true, shieldBlock = false } = {}) {
  if (!pool) return Infinity;
  const restricted = guardianReaction ? Math.max(0, pool.guardian ?? 0) + Math.max(0, pool.boundless ?? 0) : 0;
  const blocking = shieldBlock ? Math.max(0, pool.shieldBlock ?? 0) : 0;
  return Math.max(0, pool.general ?? 0) + restricted + blocking;
}

/**
 * Spend one reaction. Guardian reactions use the one that expires soonest first: Boundless Reprisals
 * (this turn only), then guardian-only, then the general reaction. A Shield Block (`shieldBlock`) uses
 * Quick Shield Block's reaction before any other. Returns null when none are left.
 */
export function consumeReaction(pool, { guardianReaction = true, shieldBlock = false } = {}) {
  if (!pool) return null;
  if (shieldBlock && (pool.shieldBlock ?? 0) > 0) return { ...pool, shieldBlock: pool.shieldBlock - 1 };
  if (guardianReaction && (pool.boundless ?? 0) > 0) return { ...pool, boundless: pool.boundless - 1 };
  if (guardianReaction && (pool.guardian ?? 0) > 0) return { ...pool, guardian: pool.guardian - 1 };
  if ((pool.general ?? 0) > 0) return { ...pool, general: pool.general - 1 };
  return null;
}

export function describePool(pool) {
  if (!pool) return "untracked";
  const parts = [`${pool.general ?? 0} reaction${pool.general === 1 ? "" : "s"}`];
  if (pool.guardian) parts.push(`${pool.guardian} guardian-only`);
  if (pool.boundless) parts.push("1 Boundless Reprisals (this turn)");
  if (pool.shieldBlock) parts.push("1 Shield Block only");
  return parts.join(" + ");
}
