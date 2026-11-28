const Boss = function(ctx) {
    const tile = { x: 0, width: 100, height: 100 };
    const sequences = {
        idle: { ...tile, y: 0, count: 4, timing: 250, loop: true },
        laserball: { ...tile, y: 100, count: 8, timing: 100, loop: false },
        arm: { ...tile, y: 200, count: 9, timing: 100, loop: false },
        waterzone: { ...tile, y: 500, count: 7, timing: 100, loop: false }
    };
    const sprite = Sprite(ctx, 0, 0)
        .setShadowScale({ x: 0.75, y: 0.2 })
        .useSheet("images/boss_golem.png");
    let lastAttack;
    let lastCastId;

    function draw(golem, now) {
        if (golem.attack !== lastAttack || golem.castId !== lastCastId) {
            sprite.setSequence(sequences[golem.attack] ?? sequences.idle);
            lastAttack = golem.attack;
            lastCastId = golem.castId;
        }

        ctx.save();
        ctx.translate(golem.x, golem.y);
        ctx.scale(golem.facingLeft ? -1 : 1, 1);
        sprite.setScale(golem.scale).update(now).draw();
        ctx.restore();
    }

    function reset() {
        lastAttack = undefined;
        lastCastId = undefined;
    }

    return { draw, reset };
};
