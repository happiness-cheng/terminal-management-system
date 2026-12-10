# frontend/ —— 前端（原版界面）

静态文件由 Spring Boot 从 `backend/src/main/resources/static` 提供，本地开发时后端
8080 端口直接访问（打开 http://localhost:8080）。

不要再用 localStorage 当数据库：数据层是 `js/api.js`（`FerryStore`），用同步
XMLHttpRequest 调后端 `/api`，token 放 `X-Token` 请求头；界面与样式是原版
`index.html` / `css/style.css` / `js/app.js`，未做改动（除 `app.js` 里选座步
先调 `holdSeats` 预锁座位这一处最小适配）。
