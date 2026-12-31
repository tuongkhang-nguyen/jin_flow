# Bằng chứng kiểm chứng JF.2

Thực hiện ngày 24/12/2026 trên Windows native với Edge 159.0.4402.72 hiện có, Node 24.22.0, npm 11.19.1, Vitest 5.1.2, Vite 8.4.5, Java 21 và PostgreSQL 17.12 portable. Dùng dữ liệu tổng hợp trong Showcase và cluster test riêng cho Maven. Ảnh chụp là kết quả chạy thật.

## Ảnh chụp

| Màn hình | Thiết lập | Ảnh |
| --- | --- | --- |
| Application Shell desktop | 1.440 px, sidebar có nhóm, trạng thái UP | [Desktop](desktop.png) |
| Application Shell mobile | 360 px, điều hướng dưới, nút kiểm tra lại không bị che | [Mobile](mobile.png) |
| Showcase | Tiếng Việt, palette, chữ, spacing và nút | [Showcase](showcase.png) |
| Form | Lỗi cạnh trường và phản hồi khi submit | [Form](form-validation.png) |
| Bảng comfortable | Dữ liệu tổng hợp, trạng thái và hàng mặc định | [Comfortable](table-comfortable.png) |
| Bảng compact | Cùng dữ liệu với mật độ cao hơn | [Compact](table-compact.png) |
| Tải, trống và lỗi | Skeleton, thông báo và nút thử lại | [Phản hồi](loading-empty-error.png) |

## Kết quả

| Kiểm tra | Kết quả | Chi tiết |
| --- | --- | --- |
| Edge desktop, tablet và mobile | PASS | 360, 390, 768, 1.024, 1.280, 1.440 px. Cả `/` và `/dev/ui` không cuộn ngang toàn trang. Bảng cuộn trong vùng riêng. Phần điều hướng đúng active state và có nhãn. |
| Accessibility bằng browser automation | PASS | Tab, Shift+Tab, Enter, Space, Escape, phím mũi tên, skip link, focus hiện rõ và trả lại sau dialog. Kiểm nhãn form/lỗi, tooltip khi hover và Escape, target mobile ≥44 px, reduced motion, cỡ chữ 200% và CSS zoom 200%. Mười cặp màu chữ có tỷ lệ thấp nhất 4,76:1. |
| Native Windows | PASS | `node scripts/jinflow.mjs build`, `start`, `verify` và `stop` từ terminal. Maven 4 unit + 6 integration, 0 failure/error/skip. Vitest 19/19, typecheck, lint, format và Vite build đều qua. |
| Trạng thái và khôi phục | PASS | Full-stack UP. Khi Java dừng, proxy 502 và UI báo mất kết nối. Khi PostgreSQL dừng, readiness 503 `DOWN`, liveness 200 và UI báo chưa sẵn sàng. Cả hai lần thử lại sau khi dịch vụ khởi động đều về UP. Fingerprint Flyway giữ nguyên. |
| Security và production | PASS | Ba endpoint kỹ thuật trả 200 và correlation ID khi hệ thống sẵn sàng. Các route ngoài allowlist được kiểm trả 403 từ backend và không đi qua proxy. Production preview chuyển `/dev/ui` về `/`; một chunk JS không có route, nhãn Showcase hoặc chuỗi demo đã kiểm. |
| Compose tĩnh | PASS | Dockerfile dùng output của Vite, Nginx fallback SPA và giữ ba proxy route, Compose publish frontend trên loopback. |
| Dependency | PASS | Lockfile giữ SHA256 `8CE04A56D791B0DC044CB020E4D4BCA0C3B39DD597EC7943F2FD4CCB50424FFA`. npm audit ghi 0 advisory khớp. MIT notice vẫn có trong quy trình đóng gói frontend. |
| Kiểm tra bổ sung | NOT RUN | Người dùng thật, screen reader thật, zoom bằng menu Edge, Docker build/runtime, CI runner. |

Các kiểm tra browser dùng Edge thật với Playwright hiện có. Kiểm tra trực quan đối chiếu ảnh desktop, mobile và Showcase. Phạm vi accessibility là các hành vi và cặp màu ghi ở trên, hướng tới WCAG 2.2 AA.

Log cục bộ ở `D:/JinFlow-Local/logs` gồm `jf2-build.log`, `jf2-verify.log`, `jf2-browser.log`, `jf2-preview.log` và `jf2-npm-audit.json`. Maven ghi báo cáo trong `apps/backend/target/surefire-reports` và `apps/backend/target/failsafe-reports`. [Checklist JF.2](../../../PROGRESS.md#checklist-jf2) · [Hướng dẫn owner](../../../README.md#checklist-nghiệm-thu-trên-trình-duyệt)
