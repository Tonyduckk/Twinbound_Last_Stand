const Music = (function() {
    const tracks = {
        room: ["sound/Room1.mp3", "sound/Room2.mp3"],
        battle: ["sound/Battle_1.mp3", "sound/Battle_2.mp3"],
        boss: ["sound/Boss.mp3"],
        defeat: ["sound/Defeat.mp3"],
        victory: ["sound/Victory.mp3"]
    };
    const preferenceKey = "twinbound:music-muted";
    const audio = new Audio();
    audio.preload = "none";
    audio.volume = 0.03;

    let muted = sessionStorage.getItem(preferenceKey) === "true";
    let interacted = false;
    let mode;
    let index = 0;

    function resume() {
        if (!muted && interacted && audio.paused && !audio.ended) audio.play().catch(() => {});
    }

    function selectTrack() {
        audio.pause();
        audio.src = tracks[mode][index];
        audio.loop = mode === "boss";
        resume();
    }

    function play(name) {
        if (name === mode) return;
        mode = name;
        index = 0;
        selectTrack();
    }

    audio.addEventListener("ended", () => {
        if (tracks[mode].length < 2) return;
        index = (index + 1) % tracks[mode].length;
        selectTrack();
    });

    function init(button) {
        button.setAttribute("aria-pressed", String(muted));
        button.addEventListener("click", () => {
            muted = !muted;
            sessionStorage.setItem(preferenceKey, String(muted));
            button.setAttribute("aria-pressed", String(muted));
            if (muted) audio.pause();
            else resume();
        });

        const handleInteraction = () => {
            interacted = true;
            resume();
        };
        document.addEventListener("click", handleInteraction);
        document.addEventListener("keydown", handleInteraction);
        play("room");
    }

    return { init, play };
})();
