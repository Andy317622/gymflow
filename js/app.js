
// ========================================
// GymFlow 系統初始化
// ========================================

document.addEventListener("DOMContentLoaded", () => {

    console.log("GymFlow System Starting...");

    // 側邊導航欄
    const navLinks = document.querySelectorAll(
        ".nav-link"
    );

    navLinks.forEach(link => {

        link.addEventListener("click", () => {

            navLinks.forEach(item => {
                item.classList.remove("active");
            });

            link.classList.add("active");

        });

    });

    // 初始化器材管理系統
    initEquipment();

    // 初始化智慧預約排程
    initReservation();

    // 首頁：查看空閒器材
    document.getElementById("view-available")
        .addEventListener("click", () => {

            document.getElementById(
                "status-filter"
            ).value = "available";

            document.getElementById(
                "category-filter"
            ).value = "all";

            document.getElementById(
                "equipment-search"
            ).value = "";

            renderEquipment();

            navLinks.forEach(item => {

                item.classList.toggle(
                    "active",
                    item.getAttribute("href") === "#equipment"
                );

            });

        });

    console.log("GymFlow System Ready");

});
