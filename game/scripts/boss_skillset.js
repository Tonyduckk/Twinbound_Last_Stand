const BossSkillset = function(ctx) {
    const laserball = Sprite(ctx, 0, 0)
        .setSequence({ x: 352, y: 32, width: 32, height: 32, count: 4, timing: 100, loop: true })
        .setShadow(false)
        .useSheet("images/skill32x32.png");
    // The artwork sits to the right of the center of each 100 px frame.
    const arm = Sprite(ctx, -25, 14)
        .setSequence({ x: 0, y: 100, width: 100, height: 100, count: 3, timing: 80, loop: true })
        .setShadow(false)
        .useSheet("images/boss_arm.png");

    function draw(laserballs, arms, now) {
        laserball.update(now);
        for (const projectile of laserballs) {
            laserball.setScale(projectile.scale).setXY(projectile.x, projectile.y).draw();
        }

        arm.update(now);
        for (const projectile of arms) {
            ctx.save();
            ctx.translate(projectile.x, projectile.y);
            ctx.rotate(Math.atan2(projectile.dy, projectile.dx));
            ctx.scale(projectile.scale, projectile.scale);
            arm.draw();
            ctx.restore();
        }
    }

    return { draw };
};
