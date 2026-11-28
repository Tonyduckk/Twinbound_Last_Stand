// Positions and ground footprints shared by collision detection and both game views.
const WORLD = { width: 2562, height: 1440 };

const features = {
    pond: {
        radiusX: 104, radiusY: 29,
        positions: [[356, 297], [1510, 610], [2110, 365], [1930, 1100]]
    },
    rock: {
        radiusX: 31, radiusY: 31,
        positions: [
            [220, 170], [620, 570], [340, 970], [800, 1070], [1145, 560],
            [1490, 835], [1800, 270], [2250, 630], [2360, 1010], [1280, 1220]
        ]
    },
    mud: {
        radiusX: 86, radiusY: 26, scale: 2,
        positions: [[690, 350], [1260, 890], [1690, 415], [2260, 1210]]
    },
    cactus: {
        radiusX: 18, radiusY: 14,
        positions: [
            [270, 470], [520, 790], [830, 220], [960, 720],
            [1070, 1220], [1440, 720], [1860, 690], [2090, 980]
        ]
    },
    station: {
        radiusX: 26, radiusY: 23,
        positions: [[455, 1180], [1135, 720], [1700, 1050], [2290, 215]]
    },
    chest: {
        radiusX: 84, radiusY: 84,
        positions: [[1045, 648], [1735, 930]]
    }
};

const TERRAIN = Object.entries(features).flatMap(([type, { radiusX, radiusY, positions, scale = 1 }]) =>
    positions.map(([x, y], index) => ({
        id: type + "-" + index, type, x, y, scale, radiusX: radiusX * scale, radiusY: radiusY * scale
    }))
);

module.exports = { WORLD, TERRAIN };
