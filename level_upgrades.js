const COMMON_UPGRADES = [
    { title: "Attack", detail: "+1 base damage", stat: "attackBonus", amount: 1, limit: 3 },
    { title: "Attack Rate", detail: "+20% base attack rate", stat: "attackFrequency", amount: 0.2 },
    { title: "Move Speed", detail: "+15% base move speed", stat: "moveSpeedMultiplier", amount: 0.15 }
];

const SPECIAL_UPGRADES = [
    { title: "Max Health", detail: "+1 max HP and heal 1", stat: "maxHp", amount: 1, limit: 3 },
    { title: "Auto Attack", detail: "+25% base auto damage", stat: "autoAttackMultiplier", amount: 0.25, limit: 3 },
    { title: "Skill Level", detail: "+1 skill level", stat: "skillLevel", amount: 1, limit: 3 }
];

const LASER_UPGRADE = {
    title: "Auto Attack", detail: "+1 laser in a random direction", stat: "laserAngles", limit: 3
};

function takeRandom(options) {
    const index = Math.floor(Math.random() * options.length);
    return options.splice(index, 1)[0];
}

function rollUpgradeOptions(counts, character) {
    const available = ({ stat, limit = Infinity }) => (counts[stat] || 0) < limit;
    const common = COMMON_UPGRADES.filter(available);
    const special = SPECIAL_UPGRADES.map((upgrade) =>
        character === "laser" && upgrade.stat === "autoAttackMultiplier" ? LASER_UPGRADE : upgrade
    ).filter(available);
    const options = [takeRandom(common), takeRandom(common)];
    // The nine level-ups from Lv. 1 to Lv. 10 fit the nine special selections.
    options.splice(Math.floor(Math.random() * 3), 0, takeRandom(special));
    return options;
}

module.exports = rollUpgradeOptions;
