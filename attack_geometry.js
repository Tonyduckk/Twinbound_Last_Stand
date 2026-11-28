const LASER_LENGTH = 256;
const LASER_RADIUS = 28;
const FULL_TURN = 2 * Math.PI;

function circleRadius(skillLevel) {
    return 75 + (skillLevel - 1) * 25;
}

function addLaserDirection(angles) {
    if (angles.length === 0) {
        angles.push(Math.random() * FULL_TURN);
        return;
    }
    const remaining = Array.from({ length: 7 }, (_, index) =>
        (angles[0] + (index + 1) * FULL_TURN / 8) % FULL_TURN
    ).filter((angle) => !angles.includes(angle));
    if (remaining.length) angles.push(remaining[Math.floor(Math.random() * remaining.length)]);
}

function laserHitTest(origin, angle) {
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    return (enemy) => {
        const x = enemy.x - origin.x;
        const y = enemy.y - origin.y;
        const distance = Math.max(0, Math.min(LASER_LENGTH, x * dx + y * dy));
        return Math.hypot(x - distance * dx, y - distance * dy) < LASER_RADIUS;
    };
}

module.exports = { circleRadius, addLaserDirection, laserHitTest };
