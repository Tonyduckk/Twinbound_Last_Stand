const EncounterSprites = function(ctx) {
    const witch = Monster(ctx, 0, 0, "witch");
    const boss = Boss(ctx);
    const projectiles = BossSkillset(ctx);
    const zoneSprites = new Map();
    const zoneTypes = [
        { key: "lightningZones", image: "images/magic_circle.png", width: 96, height: 64, groundOffset: 16, baseRadius: 45 },
        { key: "waterZones", image: "images/water_zone.png", width: 108, height: 128, groundOffset: 42, baseRadius: 50 }
    ];

    function draw(state, now) {
        ctx.save();
        if (state.bossLanding) {
            const { x, y, radius } = state.bossLanding;
            ctx.save();
            ctx.strokeStyle = "#ff6767";
            ctx.fillStyle = "#b921292b";
            ctx.lineWidth = 4;
            ctx.setLineDash([12, 8]);
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }
        const activeZones = new Set();
        for (const { key, ...art } of zoneTypes) {
            for (const zone of state[key] ?? []) {
                activeZones.add(zone.id);
                if (!zoneSprites.has(zone.id)) {
                    zoneSprites.set(zone.id, MagicCircle(ctx, art));
                }
                zoneSprites.get(zone.id).draw(zone, now);
            }
        }
        for (const id of zoneSprites.keys()) {
            if (!activeZones.has(id)) zoneSprites.delete(id);
        }

        ctx.fillStyle = "white";
        ctx.font = "12px Arial";
        for (const enemy of state.witches ?? []) {
            witch.setXY(enemy.x, enemy.y);
            witch.update(now);
            witch.draw();
            ctx.fillText("HP: " + Math.ceil(enemy.hps), enemy.x - 20, enemy.y - 25);
        }
        for (const golem of state.boss_golem ?? []) {
            boss.draw(golem, now);
        }
        projectiles.draw(state.laserballProjectiles ?? [], state.armProjectiles ?? [], now);
        ctx.restore();
    }

    function reset() {
        zoneSprites.clear();
        boss.reset();
    }

    return { draw, reset };
};
