// Project glue: keep the original Lab 3 game independent of Lab 5 authentication.
$(function() {
    TabSession.request("/validate")
        .then((res) => res.json())
        .then((json) => {
            if (json.error) {
                TabSession.clear();
                window.top.location.replace("/");
                return;
            }
            $("#project-user-name").text(json.user.name);
        })
        .catch(() => $("#project-message").text("Unable to validate your session. Please reload."));

    $("#restart-button").on("click", function() {
        window.location.reload();
    });

    $("#project-signout-button").on("click", function() {
        TabSession.request("/signout")
            .then((res) => res.json())
            .then((json) => {
                if (json.error) {
                    $("#project-message").text(json.error);
                    return;
                }
                TabSession.clear();
                window.top.location.replace("/");
            })
            .catch(() => $("#project-message").text("Unable to sign out. Please try again."));
    });
});
