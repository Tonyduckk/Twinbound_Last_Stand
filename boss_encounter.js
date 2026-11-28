const BOSS_WINDOW_SECONDS = 60;
const BOSS_ATTACK_INTERVAL = 2000;
const BOSS_ATTACKS = [
    { name: "waterzone", animationMs: 700 },
    { name: "laserball", animationMs: 800 },
    { name: "arm", animationMs: 900 }
];

function createBossEncounter(players, { randomizePosition, moveEntity, damagePlayer }) {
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

    function makeZone(target, now, radius) {
        return {
            id: nextZoneId++, x: target.x, y: target.y, radius,
            createdAt: now, phase: "warning", hitPlayers: new Set()
        };
    }

    function updateZones(zones, now, warningMs) {
        return zones.filter((zone) => {
            const age = now - zone.createdAt;
            if (age < warningMs) return true;
            if (age >= warningMs + 800) return false;

            zone.phase = "attack";
            for (const player of players) {
                if (player.hp === 0 || zone.hitPlayers.has(player)) continue;
                if (Math.hypot(player.x - zone.x, player.y - zone.y) >= zone.radius) continue;
                zone.hitPlayers.add(player);
                damagePlayer(player);
            }
            return true;
        });
    }

    function makeProjectile(enemy, angle) {
        return { x: enemy.x, y: enemy.y, dx: Math.cos(angle), dy: Math.sin(angle), distance: 0 };
    }

    function updateProjectiles(projectiles, step, range, radius) {
        return projectiles.filter((projectile) => {
            projectile.x += projectile.dx * step;
            projectile.y += projectile.dy * step;
            projectile.distance += step;
            const target = players.find((player) => player.hp > 0 &&
                Math.hypot(player.x - projectile.x, player.y - projectile.y) < radius);
            if (target) {
                damagePlayer(target);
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

        if (name === "waterzone") {
            waterZones.push(makeZone(target, now, 50));
        } else if (name === "laserball") {
            for (let index = 0; index < 8; index++) {
                laserballProjectiles.push(makeProjectile(golem, index * Math.PI / 4));
            }
        } else {
            armProjectiles.push(makeProjectile(golem, Math.atan2(target.y - golem.y, target.x - golem.x)));
        }
    }

    function update(now, timeLeft, elapsedSeconds) {
        if (!bossSpawned && timeLeft <= BOSS_WINDOW_SECONDS && players.some((player) => player.hp > 0)) {
            const golem = {
                type: "golem", x: 0, y: 0, hps: 300, speed: 80, attack: "idle", castId: 0,
                attackUntil: 0, nextAttackAt: now + BOSS_ATTACK_INTERVAL, facingLeft: false
            };
            randomizePosition(golem, 40);
            golems.push(golem);
            bossSpawned = true;
        }

        for (const witch of witches) {
            const target = nearestPlayer(witch);
            if (!target) continue;
            approach(witch, target, elapsedSeconds, 200, 12);
            if (now - witch.lastAttack < 9000) continue;
            witch.lastAttack = now;
            lightningZones.push(makeZone(target, now, 45));
        }

        for (const golem of golems) {
            const target = nearestPlayer(golem);
            if (!target) continue;
            approach(golem, target, elapsedSeconds, 120, 40);
            if (now >= golem.nextAttackAt) castBossAttack(golem, target, now);
            else if (now >= golem.attackUntil) golem.attack = "idle";
        }

        lightningZones = updateZones(lightningZones, now, 2400);
        waterZones = updateZones(waterZones, now, 2000);
        laserballProjectiles = updateProjectiles(laserballProjectiles, 4, 220, 18);
        armProjectiles = updateProjectiles(armProjectiles, 5, 300, 22);
    }

    function snapshot() {
        const visibleZone = ({ id, x, y, radius, phase }) => ({ id, x, y, radius, phase });
        return {
            witches, boss_golem: golems, lightningZones: lightningZones.map(visibleZone),
            waterZones: waterZones.map(visibleZone), laserballProjectiles, armProjectiles
        };
    }

    function isDefeated() {
        return bossSpawned && golems.length === 0;
    }

    return { witches, golems, update, snapshot, isDefeated };
}

module.exports = createBossEncounter;
