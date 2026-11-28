const MagicCircle = function(ctx, { image, width, height, groundOffset, baseRadius }) {
    const tile = { x: 0, width, height, count: 8, timing: 100 };
    const sequences = {
        warning: { ...tile, y: 0, loop: true },
        attack: { ...tile, y: height, loop: false }
    };
    const sprite = Sprite(ctx, 0, 0).setShadow(false).useSheet(image);
    let phase;

    function draw(zone, now) {
        if (zone.phase !== phase) {
            sprite.setSequence(sequences[zone.phase]);
            phase = zone.phase;
        }
        ctx.strokeStyle = phase === "warning" ? "rgba(255, 221, 120, 0.85)" : "rgba(195, 232, 255, 0.75)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
        ctx.stroke();
        const scale = zone.radius / baseRadius;
        sprite.setScale(scale).setXY(zone.x, zone.y - groundOffset * scale).update(now).draw();
    }

    return { draw };
};
