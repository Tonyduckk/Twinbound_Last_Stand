const Collection = function(ctx, type) {
    const tile = { x: 0, width: 32, height: 32, timing: 100, loop: true };
    const sequences = {
        gem: { ...tile, y: 192, count: 8 },
        heal: { ...tile, y: 32, count: 6 },
        respawn: { ...tile, y: 128, count: 7 }
    };
    return Sprite(ctx, 0, 0)
        .setSequence(sequences[type])
        .setShadowScale({ x: 0.75, y: 0.2 })
        .useSheet("images/collection.png");
};
