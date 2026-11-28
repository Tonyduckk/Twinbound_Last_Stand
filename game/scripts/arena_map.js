// The main canvas and minimap use the same world coordinates from game_start.
const ArenaMap = function(ctx, minimap) {
    const overview = minimap.getContext("2d");
    const background = new Image();
    background.src = "images/background.png";

    // All art is anchored at its ground footprint, including the tall sprites.
    const art = {
        pond: {
            file: "pond.png", width: 226, height: 138, bottom: 31, color: "#68c7ef"
        },
        rock: {
            file: "rock-svgrepo-com.svg", width: 76, height: 76, bottom: 38, color: "#a5a097"
        },
        mud: {
            file: "mudpit.png", width: 188, height: 64, bottom: 32,
            source: [80, 640, 1880, 640], color: "#9b683e"
        },
        cactus: {
            file: "—Pngtree—vibrant green columnar cactus with_23261062.png",
            width: 44, height: 113, bottom: 14, source: [1408, 224, 1440, 3712], color: "#2f5c3a"
        },
        station: {
            file: "—Pngtree—retro gaming level up_23563910.png",
            width: 62, height: 75, bottom: 31, source: [992, 752, 3008, 3648], color: "#d2a9ff"
        },
        chest: {
            file: "treasure.png", width: 78, height: 75, bottom: 24,
            source: [0, 40, 197, 190], color: "#ff9c54"
        }
    };

    for (const sprite of Object.values(art)) {
        sprite.image = new Image();
        sprite.image.src = "images/" + sprite.file;
    }

    let world;
    let terrain;

    function setLayout(nextWorld, nextTerrain) {
        world = nextWorld;
        terrain = nextTerrain;
    }

    function removeCollectedStations(remainingIds) {
        const remaining = new Set(remainingIds);
        terrain = terrain.filter((feature) => feature.type !== "station" || remaining.has(feature.id));
    }

    function drawGround(context, width, height) {
        if (background.naturalWidth) {
            // Only the grass is walkable in the overhead arena.
            const grassTop = Math.floor(background.naturalHeight * 0.39);
            context.drawImage(background, 0, grassTop, background.naturalWidth,
                background.naturalHeight - grassTop, 0, 0, width, height);
        } else {
            context.fillStyle = "#38652e";
            context.fillRect(0, 0, width, height);
        }
    }

    function drawFeature(context, x, y, radiusX, radiusY, color) {
        context.fillStyle = color;
        context.beginPath();
        context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
        context.fill();
    }

    function drawChestRing(feature, progress) {
        const start = -Math.PI / 2;
        ctx.save();
        ctx.strokeStyle = "#483412b0";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.ellipse(feature.x, feature.y, feature.radiusX, feature.radiusY, 0, start, start + Math.PI * 2);
        ctx.stroke();

        if (progress > 0) {
            ctx.strokeStyle = "#ffe184";
            ctx.lineWidth = 4;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.ellipse(feature.x, feature.y, feature.radiusX, feature.radiusY, 0, start, start + Math.PI * 2 * progress);
            ctx.stroke();
        }
        ctx.restore();
    }

    function draw(cameraX, cameraY, chests = {}) {
        drawGround(ctx, world.width, world.height);

        for (const feature of terrain) {
            const chest = chests[feature.id];
            if (chest?.opened) continue;
            if (chest) drawChestRing(feature, chest.progress);
            const { image, width: artWidth, height: artHeight, bottom, source, color } = art[feature.type];
            const { scale = 1 } = feature;
            const width = artWidth * scale;
            const height = artHeight * scale;
            const left = feature.x - width / 2;
            const top = feature.y + bottom * scale - height;
            if (left + width < cameraX || left > cameraX + ctx.canvas.width ||
                top + height < cameraY || top > cameraY + ctx.canvas.height) continue;

            if (!image.naturalWidth) {
                drawFeature(ctx, feature.x, feature.y, Math.min(feature.radiusX, width / 2),
                    Math.min(feature.radiusY, height / 2), color);
            } else if (source) {
                ctx.drawImage(image, ...source, left, top, width, height);
            } else {
                ctx.drawImage(image, left, top, width, height);
            }
        }
    }

    function drawMinimap(players, colors, chests = {}, boss) {
        const { width, height } = minimap;
        const scaleX = width / world.width;
        const scaleY = height / world.height;
        drawGround(overview, width, height);
        overview.fillStyle = "rgba(12, 29, 26, .38)";
        overview.fillRect(0, 0, width, height);

        function drawMarker(x, y, radius, color) {
            const borderRadius = radius + 1;
            const centerX = Math.max(borderRadius, Math.min(width - borderRadius, x));
            const centerY = Math.max(borderRadius, Math.min(height - borderRadius, y));
            drawFeature(overview, centerX, centerY, borderRadius, borderRadius, "#121e1b");
            drawFeature(overview, centerX, centerY, radius, radius, color);
        }

        for (const feature of terrain) {
            const { id, x, y, radiusX, radiusY, type } = feature;
            if (chests[id]?.opened) continue;
            if (type === "station" || type === "chest") {
                drawMarker(x * scaleX, y * scaleY, 3.5, art[type].color);
            } else {
                drawFeature(overview, x * scaleX, y * scaleY, radiusX * scaleX, radiusY * scaleY, art[type].color);
            }
        }

        if (boss) {
            const x = boss.x * scaleX;
            const y = boss.y * scaleY;
            overview.strokeStyle = "#ff6767";
            overview.lineWidth = 2;
            overview.beginPath();
            overview.ellipse(x, y, boss.radius * scaleX, boss.radius * scaleY, 0, 0, Math.PI * 2);
            overview.stroke();
            drawMarker(x, y, 3, "#ff6767");
        }

        const playerDots = players.map(({ x, y, hp }, index) => ({
            x: x * scaleX, y: y * scaleY, color: colors[index], hp
        }));
        const [first, second] = playerDots;
        if (second) {
            const dx = second.x - first.x;
            const dy = second.y - first.y;
            const distance = Math.hypot(dx, dy);
            const minimumSpacing = 8.5;
            // Keep both markers visible when the players are close together.
            if (distance < minimumSpacing) {
                const angle = Math.atan2(dy, dx);
                const offset = (minimumSpacing - distance) / 2;
                first.x -= Math.cos(angle) * offset;
                first.y -= Math.sin(angle) * offset;
                second.x += Math.cos(angle) * offset;
                second.y += Math.sin(angle) * offset;
            }
        }
        for (const { x, y, color, hp } of playerDots) {
            overview.globalAlpha = hp > 0 ? 1 : 0.5;
            drawMarker(x, y, 3.75, color);
        }
        overview.globalAlpha = 1;
    }

    return { setLayout, removeCollectedStations, draw, drawMinimap };
};
