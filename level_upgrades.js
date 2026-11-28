const COMMON_UPGRADES = [
    { title: "Attack", detail: "+1 base damage", stat: "attackBonus", amount: 1, limit: 3 },
    { title: "Attack Rate", detail: "+20% base attack rate", stat: "attackFrequency", amount: 0.2 },
    { title: "Move Speed", detail: "+15% base move speed", stat: "moveSpeedMultiplier", amount: 0.15 }
];

const SPECIAL_UPGRADES = [
    { title: "Max Health", detail: "+1 max HP and heal 1", stat: "maxHp", amount: 1, limit: 5 },
    { title: "Auto Attack", stat: "autoAttackLevel", amount: 1, limit: 4 }
];

const AUTO_ATTACK_DETAILS = {
    melee: "Wider strikes and more damage",
    cone: "+1 fireball and more damage",
    laser: "+1 beam in a new direction and more damage"
};

function takeRandom(options) {
    const index = Math.floor(Math.random() * options.length);
    return options.splice(index, 1)[0];
}

function rollUpgradeOptions(counts, character) {
    const available = ({ stat, limit = Infinity }) => (counts[stat] || 0) < limit;
    const common = COMMON_UPGRADES.filter(available);
    const special = SPECIAL_UPGRADES.filter(available);
    const options = [takeRandom(common), takeRandom(common)];
    // The nine level-ups from Lv. 1 to Lv. 10 fit the nine special selections.
    const upgrade = takeRandom(special);
    const detail = upgrade.stat === "autoAttackLevel" ? AUTO_ATTACK_DETAILS[character] : upgrade.detail;
    options.splice(Math.floor(Math.random() * 3), 0, { ...upgrade, detail });
    return options;
}

module.exports = rollUpgradeOptions;
