const BOSS_WINDOW_SECONDS = 60;
const BOSS_WARNING_SECONDS = 5;
const BOSS_ATTACK_INTERVAL = 2000;
const BOSS_SCALE = 6;
const BOSS_MAX_HP = 500;
const BOSS_RANGE_MULTIPLIER = 1.5;
const ZONE_ANIMATION_MS = 800;
const BOSS_ATTACKS = [
    { name: "waterzone", animationMs: 700 },
    { name: "laserball", animationMs: 800 },
    { name: "arm", animationMs: 900 }
];

function createBossEncounter(players, { world, moveEntity, damagePlayer, isKnockedBack = () => false }) {
    const landing = { x: world.width / 2, y: world.height / 2, radius: 40 * BOSS_SCALE };
    const witches = [];
    const golems = [];
    let bossSpawned = false;
    let nextZoneId = 1;
    let lightningZones = [];
    let waterZones = [];
    let laserballProjectiles = [];
    let armProjectiles = [];

    function nearestPlayer(enemy) {
        let target;
        let distance = Infinity;
        for (const player of players) {
            if (player.hp === 0) continue;
            const current = Math.hypot(player.x - enemy.x, player.y - enemy.y);
            if (current < distance) {
                target = player;
                distance = current;
            }
        }
        return target;
    }

    function approach(enemy, target, elapsedSeconds, stopDistance, radius) {
        const dx = target.x - enemy.x;
        const dy = target.y - enemy.y;
        const distance = Math.hypot(dx, dy);
        if (distance <= stopDistance) return;
        const step = Math.min(enemy.speed * elapsedSeconds, distance - stopDistance);
        moveEntity(enemy, dx * step / distance, dy * step / distance, radius);
    }

    function makeZone(target, now, radius, warningMs) {
        return {
            id: nextZoneId++, x: target.x, y: target.y, radius,
            animationAt: now + warningMs,
            resolvesAt: now + warningMs + ZONE_ANIMATION_MS
        };
    }

    function updateZones(zones, now) {
        return zones.filter((zone) => {
            if (now < zone.resolvesAt) return true;
            for (const player of players) {
                if (Math.hypot(player.x - zone.x, player.y - zone.y) < zone.radius) damagePlayer(player, now);
            }
            return false;
        });
    }

    function makeProjectile(enemy, angle) {
        return { x: enemy.x, y: enemy.y, dx: Math.cos(angle), dy: Math.sin(angle), distance: 0, scale: BOSS_RANGE_MULTIPLIER };
    }

    function updateProjectiles(projectiles, now, step, baseRange, baseRadius) {
        const range = baseRange * BOSS_RANGE_MULTIPLIER;
        const radius = baseRadius * BOSS_RANGE_MULTIPLIER;
        return projectiles.filter((projectile) => {
            const travel = Math.min(step, range - projectile.distance);
            projectile.x += projectile.dx * travel;
            projectile.y += projectile.dy * travel;
            projectile.distance += travel;
            const target = players.find((player) => player.hp > 0 &&
                Math.hypot(player.x - projectile.x, player.y - projectile.y) < radius);
            if (target) {
                damagePlayer(target, now);
                return false;
            }
            return projectile.distance < range;
        });
    }

    function castBossAttack(golem, target, now) {
        const { name, animationMs } = BOSS_ATTACKS[Math.floor(Math.random() * BOSS_ATTACKS.length)];
        golem.attack = name;
        golem.castId++;
        golem.attackUntil = now + animationMs;
        golem.nextAttackAt = now + BOSS_ATTACK_INTERVAL;
        golem.facingLeft = target.x < golem.x;
        golem.aimAngle = Math.atan2(target.y - golem.y, target.x - golem.x);
        if (name === "waterzone") {
            waterZones.push(makeZone(target, now, 50 * BOSS_RANGE_MULTIPLIER, 2000));
        }
    }

    function finishBossCast(golem) {
        if (golem.attack === "laserball") {
            for (let index = 0; index < 8; index++) {
                laserballProjectiles.push(makeProjectile(golem, index * Math.PI / 4));
            }
        } else if (golem.attack === "arm") {
            armProjectiles.push(makeProjectile(golem, golem.aimAngle));
        }
        golem.attack = "idle";
    }

    function update(now, timeLeft, elapsedSeconds) {
        if (!bossSpawned && timeLeft <= BOSS_WINDOW_SECONDS && players.some((player) => player.hp > 0)) {
            const golem = {
                ...landing, scale: BOSS_SCALE, hps: BOSS_MAX_HP, maxHp: BOSS_MAX_HP, attack: "idle", castId: 0,
                attackUntil: 0, nextAttackAt: now + BOSS_ATTACK_INTERVAL, facingLeft: false
            };
            golems.push(golem);
            bossSpawned = true;
        }

        for (const witch of witches) {
            if (isKnockedBack(witch)) continue;
            const target = nearestPlayer(witch);
            if (!target) continue;
            approach(witch, target, elapsedSeconds, 200, 12);
            if (now - witch.lastAttack < 9000) continue;
            witch.lastAttack = now;
            lightningZones.push(makeZone(target, now, 45, 2400));
        }

        for (const golem of golems) {
            if (golem.attack !== "idle" && now >= golem.attackUntil) finishBossCast(golem);
            const target = nearestPlayer(golem);
            if (target && now >= golem.nextAttackAt) castBossAttack(golem, target, now);
        }

        lightningZones = updateZones(lightningZones, now);
        waterZones = updateZones(waterZones, now);
        laserballProjectiles = updateProjectiles(laserballProjectiles, now, 4, 220, 18);
        armProjectiles = updateProjectiles(armProjectiles, now, 5, 300, 22);
    }

    function snapshot(now, timeLeft) {
        const visibleZone = ({ id, x, y, radius, animationAt }) => ({
            id, x, y, radius, phase: now >= animationAt ? "attack" : "warning"
        });
        const seconds = timeLeft - BOSS_WINDOW_SECONDS;
        const bossLanding = !bossSpawned && seconds > 0 && seconds <= BOSS_WARNING_SECONDS ? {
            ...landing, seconds
        } : null;
        return {
            bossLanding, witches, boss_golem: golems, lightningZones: lightningZones.map(visibleZone),
            waterZones: waterZones.map(visibleZone), laserballProjectiles, armProjectiles
        };
    }

    function isDefeated() {
        return bossSpawned && golems.length === 0;
    }

    return { witches, golems, update, snapshot, isDefeated };
}

module.exports = createBossEncounter;
