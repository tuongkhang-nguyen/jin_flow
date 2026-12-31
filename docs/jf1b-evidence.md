# Bằng chứng JF.1b

Ngày 23–24/12/2026, Windows 11 x64, tài khoản không có Administrator. Node 24.22.0, npm 11.19.1, Corretto 21.0.13.1, Maven 3.9.16, PostgreSQL 17.12 và Edge 159.0.4402.72. Evidence thô nằm tại `$env:JINFLOW_LOCAL_HOME/logs`. Bản tóm tắt này không chứa credentials hay dữ liệu nghiệp vụ.

| Kiểm tra | Kết quả quan sát |
| --- | --- |
| `node scripts/jinflow.mjs verify` | Maven Surefire 4 và Failsafe 6, 0 failure/error/skip, BUILD SUCCESS. npm ci, format, lint, Vitest 13, typecheck và production build thành công. Log `jf1b-verify.log`. |
| Cleanup receipt | Hai lượt backend regression giữ số receipt cũ ở 2 trước và 2 sau. Test xác nhận ID do lượt chạy tạo đã được xóa. |
| Edge native | Trang thật nhận ba endpoint kỹ thuật HTTP 200 và hiển thị sẵn sàng. Tab focus vào nút, viewport 360 px không cuộn ngang. Các đường dẫn ngoài allowlist không chuyển tới backend. |
| Backend dừng và hồi phục | Proxy HTTP 502, Edge hiển thị mất kết nối. PostgreSQL vẫn chạy. Khởi động lại backend và bấm thử lại, Edge hiển thị sẵn sàng. |
| PostgreSQL dừng và hồi phục | Readiness 503 với `status=DOWN`, liveness 200, Edge hiển thị chưa sẵn sàng. Khởi động lại PostgreSQL và bấm thử lại, Edge hiển thị sẵn sàng. Flyway fingerprint không đổi, không có browser exception. |
| Supervisor native và strictPort | `start` khởi động cả stack, nhập `stop` làm `pg_ctl` dừng đúng cluster. Với mật khẩu giả, app khởi động lỗi, script trả mã khác 0 và không còn listener JinFlow. Listener thử ở 5173 khiến Vite từ chối khởi động. |
| Docker và CI | Compose đạt schema chính thức JSON Schema 2020-12. Kiểm tĩnh mạng, loopback, volume, healthcheck, image digest, non-root, Docker build context và đúng ba route Nginx. Bash kiểm cú pháp init script. Docker build/runtime và CI runner **NOT RUN**. |
| Security và license | `npm audit --json` trả 0 kết quả khớp. Lockfile có 274 entry với metadata giấy phép. Backend dependency graph không đổi. |

Browser evidence trong `jf1b-browser-smoke.log`, `jf1b-ready.png` và `jf1b-mobile.png`. Báo cáo Maven tại `apps/backend/target/surefire-reports` và `apps/backend/target/failsafe-reports`. Tái lập bằng [lệnh và checklist Windows](../README.md).
