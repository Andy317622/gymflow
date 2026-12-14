
// ========================================
// GymFlow 本機資料儲存管理
// ========================================

const GymStorage = {

    // 儲存資料
    save(key, data) {
        try {
            localStorage.setItem(
                "gymflow_" + key,
                JSON.stringify(data)
            );

            return true;

        } catch (error) {
            console.error("資料儲存失敗：", error);
            return false;
        }
    },

    // 讀取資料
    load(key, defaultValue = null) {
        try {
            const data = localStorage.getItem(
                "gymflow_" + key
            );

            return data !== null
                ? JSON.parse(data)
                : defaultValue;

        } catch (error) {
            console.error("資料讀取失敗：", error);
            return defaultValue;
        }
    },

    // 刪除指定資料
    remove(key) {
        localStorage.removeItem("gymflow_" + key);
    }

};
