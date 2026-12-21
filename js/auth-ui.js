// GymFlow 2.0 — Password display controls
(() => {
    "use strict";

    document.querySelectorAll('input[type="password"]').forEach(input => {
        if (input.closest(".password-wrap")) return;

        const wrapper = document.createElement("div");
        wrapper.className = "password-wrap";
        input.parentNode.insertBefore(wrapper, input);
        wrapper.append(input);

        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "password-toggle";
        toggle.textContent = "顯示";
        toggle.setAttribute("aria-controls", input.id);

        const label = input.labels?.[0]?.textContent.trim() || "密碼";
        toggle.setAttribute("aria-label", "顯示" + label);

        toggle.addEventListener("click", () => {
            const visible = input.type === "password";
            input.type = visible ? "text" : "password";
            toggle.textContent = visible ? "隱藏" : "顯示";
            toggle.setAttribute(
                "aria-label",
                (visible ? "隱藏" : "顯示") + label
            );
        });

        wrapper.append(toggle);
    });
})();
