const GameRoom = (function() {
    const guide = document.querySelector("#how-to-play-dialog");
    let guideSeen = true;

    function openGuide() {
        if (!guide.open) guide.showModal();
    }

    function showMatchRoom(user) {
        $("#game-room-user-avatar").html(Avatar.getCode(user.avatar));
        $("#game-room-user-name").text(user.name);
        $("#game-room-start-page, #game-room-signin-page, #game-room-register-page").hide();
        $("#game-room-content-page").show();
        MatchRoom.connect();
        guideSeen = user.guideSeen === true;
        if (!guideSeen) openGuide();
    }

    function showSignedOut() {
        guideSeen = true;
        guide.close();
        TabSession.clear();
        MatchRoom.disconnect();
        $("#game-room-user-avatar, #game-room-user-name").empty();
        $("#game-room-content-page, #game-room-signin-page, #game-room-register-page").hide();
        $("#game-room-start-page").show();
    }

    function openSignin(message = "") {
        $("#game-room-start-page").hide();
        $("#game-room-signin-page").show();
        $("#signin-form").get(0).reset();
        $("#signin-message").text(message);
    }

    function sessionEnded() {
        showSignedOut();
        openSignin("Your session ended. Please sign in again.");
    }

    const init = function() {
        // Populate the avatar selection
        Avatar.populate($("#register-avatar"));

        $("#how-to-play-button").on("click", openGuide);
        guide.addEventListener("close", async () => {
            const scope = TabSession.getScope();
            if (guideSeen || !scope) return;
            guideSeen = true;
            try {
                const response = await TabSession.request("/guide/seen", { method: "POST" });
                if (!response.ok) throw new Error("Unable to save the guide preference.");
            } catch {
                if (TabSession.getScope() !== scope) return;
                guideSeen = false;
                $("#room-message").text("Could not save your How to Play preference.");
            }
        });

        $("#start-signin-button").on("click", () => openSignin());

        $("#start-register-button").on("click", function() {
            // Show the register page
            $("#game-room-start-page").hide();
            $("#game-room-register-page").show();
            $("#register-form").get(0).reset();
            $("#register-message").text("");
        });

        $(".back-button").on("click", function() {
            // Show the start page
            $("#game-room-start-page").show();
            $("#game-room-signin-page").hide();
            $("#game-room-register-page").hide();
        });

        $("#register-button").on("click", function(e) {
            // Do not submit the form
            e.preventDefault();

            //
            // A. Preparing the user data
            //

            // Get the input fields
            const username = $("#register-username").val().trim();
            const avatar   = $("#register-avatar").val();
            const name     = $("#register-name").val().trim();
            const password = $("#register-password").val().trim();
            const confirmPassword = $("#register-confirm").val().trim();

            // Password and confirmation does not match
            if (password != confirmPassword) {
                $("#register-message").text("Passwords do not match.");
                return;
            }
            
            // Create the JSON data
            const json = JSON.stringify({ username, avatar, name, password });

            //
            // B. Sending the AJAX request to the server
            //

            // Send a register request
            fetch("/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: json
            })
                .then((res) => res.json())
                .then((json) => {
                    console.log("Endpoint '/register' -", json); // FOR MARKING - DON'T DELETE

                    //
                    // F. Processing any error returned by the server
                    //
                    if (json.error) {
                        $("#register-message").text(json.error);
                        return;
                    }

                    //
                    // J. Handling the success response from the server
                    //
                    $("#register-form").get(0).reset();
                    $("#register-message").text("Your account has been successfully registered.");
                })
                .catch((err) => {
                    $("#register-message").text(err);
                });
        });

        $("#signin-form").on("submit", function(e) {
            // Do not submit the form
            e.preventDefault();

            const button = $("#signin-button");
            if (button.prop("disabled")) return;
            button.prop("disabled", true);

            // Get the input fields
            const username = $("#signin-username").val().trim();
            const password = $("#signin-password").val().trim();

            //
            // A. Preparing the user data
            //

            // Create the JSON data
            const json = JSON.stringify({ username, password });

            //
            // B. Sending the AJAX request to the server
            //
            
            // Send a signin request
            fetch("/signin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: json
            })
                .then((res) => res.json())
                .then((json) => {
                    console.log("Endpoint '/signin' -", { user: json.user, error: json.error });

                    //
                    // F. Processing any error returned by the server
                    //
                    if (json.error) {
                        $("#signin-message").text(json.error);
                        return;
                    }

                    //
                    // H. Handling the success response from the server
                    //

                    TabSession.setScope(json.sessionScope);
                    showMatchRoom(json.user);
                })
                .catch((err) => {
                    $("#signin-message").text(err);
                })
                .finally(() => button.prop("disabled", false));
        });

        // Click event for the signout button
        $("#signout-button").on("click", function(e) {
            // Do not submit the form
            e.preventDefault();

            // Send a signout request
            TabSession.request("/signout")
                .then((res) => res.json())
                .then((json) => {
                    console.log("Endpoint '/signout' -", json); // FOR MARKING - DON'T DELETE

                    if (json.error) {
                        console.log(json.error);
                        return;
                    }

                    showSignedOut();
                })
                .catch((err) => {
                    console.log(err);
                });
        });
    }

    const validate = function() {
        const scope = TabSession.getScope();
        if (!scope) return;

        TabSession.request("/validate")
            .then((res) => res.json())
            .then((json) => {
                if (TabSession.getScope() !== scope) return;
                console.log("Endpoint '/validate' -", json);

                if (json.error) {
                    sessionEnded();
                    return;
                }

                showMatchRoom(json.user);
            })
            .catch((err) => {
                console.log(err);
            });
    }

    return { init, validate, sessionEnded };
})();
