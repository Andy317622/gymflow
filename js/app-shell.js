
// ========================================
// GymFlow 2.0 - Application Navigation
// ========================================

(() => {
    "use strict";

    const main = document.querySelector("main");
    const nav = document.querySelector("nav");
    const role = document.body.dataset.role;

    if (!main || !nav) return;

    document.body.classList.add("app-shell");

    // ========================================
    // 會員與管理者可使用的頁面
    // ========================================

    const pages = role === "admin"
        ? [
            "home",
            "analytics",
            "iot",
            "equipment",
            "qr-panel"
        ]
        : [
            "home",
            "assistant",
            "equipment",
            "gym-map",
            "scan",
            "mine",
            "records"
        ];

    // ========================================
    // 取得目前頁面
    // ========================================

    function getCurrentPage() {

        const hash = window.location.hash.slice(1);

        if (
            pages.includes(hash) &&
            document.getElementById(hash)
        ) {
            return hash;
        }

        return "home";
    }

    // ========================================
    // 更新頁面顯示
    // ========================================

    function renderPage(scrollToTop = true) {

        const currentPage = getCurrentPage();

        const sections = Array.from(main.children)
            .filter(element =>
                element.tagName === "SECTION" &&
                pages.includes(element.id)
            );

        sections.forEach(section => {

            let visible = section.id === currentPage;

            // 會員首頁額外顯示個人預約

            if (
                role === "member" &&
                currentPage === "home" &&
                section.id === "mine"
            ) {
                visible = true;
            }

            // 管理者首頁額外顯示營運數據

            if (
                role === "admin" &&
                currentPage === "home" &&
                section.id === "analytics"
            ) {
                visible = true;
            }

            section.hidden = !visible;
        });

        // 即時統計只在首頁顯示

        const stats = document.getElementById("stats");

        if (stats) {
            stats.hidden = currentPage !== "home";
        }

        // 更新導覽列選取狀態

        nav.querySelectorAll('a[href^="#"]')
            .forEach(link => {

                const target = link.getAttribute("href")
                    .slice(1);

                if (target === currentPage) {

                    link.setAttribute(
                        "aria-current",
                        "page"
                    );

                } else {

                    link.removeAttribute("aria-current");

                }
            });

        if (scrollToTop) {

            window.scrollTo({
                top: 0,
                behavior: "instant"
            });
        }
    }

    // ========================================
    // 處理導覽點擊
    // ========================================

    nav.addEventListener("click", event => {

        const link = event.target.closest('a[href^="#"]');

        if (!link) return;

        const target = link.getAttribute("href").slice(1);

        if (!pages.includes(target)) return;

        if (!document.getElementById(target)) return;

        event.preventDefault();

        if (window.location.hash !== `#${target}`) {

            window.history.pushState(
                null,
                "",
                `#${target}`
            );
        }

        renderPage();
    });

    // 支援返回鍵及既有掃碼跳轉

    window.addEventListener("hashchange", () => {
        renderPage();
    });

    window.addEventListener("popstate", () => {
        renderPage();
    });

    // 支援動態新增的個人訓練紀錄頁面

    const observer = new MutationObserver(() => {
        renderPage(false);
    });

    observer.observe(main, {
        childList: true
    });

    observer.observe(nav, {
        childList: true
    });

    // 初始化

    renderPage(false);

    console.log("[GymFlow 2.0] Navigation ready");

})();
