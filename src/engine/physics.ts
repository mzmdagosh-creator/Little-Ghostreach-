import { AABBBox } from '../types/game';

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
  immovable?: boolean;
}

// Strict Entity vs. Entity impassable collision resolution
// Pushes overlapping player/monster and monster/monster pairs cleanly apart along their collision normal
export function resolveEntityVsEntityCollision(
  a: CircleCollider,
  b: CircleCollider
): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distSq = dx * dx + dz * dz;
  const minDist = a.radius + b.radius;

  if (distSq >= minDist * minDist) {
    return false;
  }

  const dist = Math.sqrt(distSq);
  // Prevent NaN if exact same coordinate
  const nx = dist > 0.0001 ? dx / dist : 1;
  const nz = dist > 0.0001 ? dz / dist : 0;
  const overlap = minDist - dist;

  if (a.immovable && !b.immovable) {
    b.x += nx * overlap;
    b.z += nz * overlap;
  } else if (b.immovable && !a.immovable) {
    a.x -= nx * overlap;
    a.z -= nz * overlap;
  } else if (!a.immovable && !b.immovable) {
    const half = overlap * 0.5;
    a.x -= nx * half;
    a.z -= nz * half;
    b.x += nx * half;
    b.z += nz * half;
  }

  return true;
}

// Smooth wall-sliding clamping against solid AABB boxes (walls, pillars, fences, cottages, closed doors)
export function resolveCircleVsAABB(entity: CircleCollider, box: AABBBox): boolean {
  const closestX = Math.max(box.minX, Math.min(entity.x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(entity.z, box.maxZ));

  const dx = entity.x - closestX;
  const dz = entity.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= entity.radius * entity.radius) {
    return false;
  }

  const dist = Math.sqrt(distSq);

  if (dist > 0.0001) {
    const overlap = entity.radius - dist;
    entity.x += (dx / dist) * overlap;
    entity.z += (dz / dist) * overlap;
  } else {
    // Center is inside AABB — push out along shallowest penetration axis
    const leftPen = Math.abs(entity.x - box.minX);
    const rightPen = Math.abs(box.maxX - entity.x);
    const topPen = Math.abs(entity.z - box.minZ);
    const bottomPen = Math.abs(box.maxZ - entity.z);
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

    if (minPen === leftPen) entity.x = box.minX - entity.radius;
    else if (minPen === rightPen) entity.x = box.maxX + entity.radius;
    else if (minPen === topPen) entity.z = box.minZ - entity.radius;
    else entity.z = box.maxZ + entity.radius;
  }

  return true;
}

// Run a full multi-pass collision solver across all entities and environment AABB boxes
export function runCollisionResolutionPass(
  player: CircleCollider,
  enemies: CircleCollider[],
  npcs: CircleCollider[],
  aabbs: AABBBox[],
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
) {
  // Run 2 iterations for rock-solid zero-clipping stability even when cornered by multiple boars
  for (let iter = 0; iter < 2; iter++) {
    // 1. Player vs NPCs (NPCs are immovable)
    for (let i = 0; i < npcs.length; i++) {
      resolveEntityVsEntityCollision(player, npcs[i]);
    }

    // 2. Player vs Enemies
    for (let i = 0; i < enemies.length; i++) {
      resolveEntityVsEntityCollision(player, enemies[i]);
    }

    // 3. Enemy vs Enemy & Enemy vs NPC
    for (let i = 0; i < enemies.length; i++) {
      for (let j = i + 1; j < enemies.length; j++) {
        resolveEntityVsEntityCollision(enemies[i], enemies[j]);
      }
      for (let k = 0; k < npcs.length; k++) {
        resolveEntityVsEntityCollision(enemies[i], npcs[k]);
      }
    }

    // 4. All dynamic entities vs environment AABBs
    for (let b = 0; b < aabbs.length; b++) {
      resolveCircleVsAABB(player, aabbs[b]);
      for (let i = 0; i < enemies.length; i++) {
        resolveCircleVsAABB(enemies[i], aabbs[b]);
      }
    }

    // 5. Hard arena outer boundary clamp
    player.x = Math.max(bounds.minX + player.radius, Math.min(bounds.maxX - player.radius, player.x));
    player.z = Math.max(bounds.minZ + player.radius, Math.min(bounds.maxZ - player.radius, player.z));

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      e.x = Math.max(bounds.minX + e.radius, Math.min(bounds.maxX - e.radius, e.x));
      e.z = Math.max(bounds.minZ + e.radius, Math.min(bounds.maxZ - e.radius, e.z));
    }
  }
}
