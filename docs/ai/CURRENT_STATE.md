# Trạng thái tại mốc bàn giao

Ngày đối chiếu workspace 28/12/2026. Git ở `main`, chưa có commit và sau kiểm tra index không có file staged. Các file dự án hiện là untracked, gồm công việc đã có trước lần bàn giao. Không dùng trạng thái Git này để suy ra trạng thái nghiệm thu. [Tiến độ](../../PROGRESS.md) · [Roadmap](../../ROADMAP.md)

| Hạng mục | Trạng thái và bằng chứng |
| --- | --- |
| JF.0 | **CONDITIONALLY ACCEPTED**. Spike Flowable độc lập, dùng dữ liệu tổng hợp. Discovery thật **NOT RUN**. |
| JF.0b | **OWNER ACCEPTED** 24/12/2026, gồm bốn quy tắc thiết kế. Spike phê duyệt nâng cao, 20/20 test case PASS ba lượt trên PostgreSQL 17.5. [Báo cáo](../../spikes/jf0b-approval/REPORT.md) |
| JF.1a, JF.1b, JF.1 tổng thể | **OWNER ACCEPTED** theo xác nhận khi owner mở JF.2, được ghi trong PROGRESS và ROADMAP. |
| JF.2 | **OWNER ACCEPTED** 24/12/2026, gồm các giá trị visual. Shell, `/`, `/dev/ui` development, token và shared UI có trong source. Đã rà soát giao diện ngày 24/12/2026, thêm `Timeline`, `DetailList`, `DateInput` (dd/mm/yyyy, owner duyệt) và mục Màn hình mẫu trong Showcase. [Kết quả](../../PROGRESS.md#2026-12-24--rà-soát-giao-diện-jf2). Interaction nghiệp vụ và nhãn theo vai trò vẫn **PROPOSED**. |
| JF.3a | **OWNER ACCEPTED** 24/12/2026, gồm các mục ACCESS. Đăng nhập, Workspace, lời mời, membership, vai trò, audit và màn hình tương ứng. [Kết quả](../../PROGRESS.md#2026-12-24--jf3a) |
| JF.3b | **OWNER ACCEPTED** 25/12/2026, gồm các mục ORGANIZATION. Phòng ban, chức vụ, quan hệ quản lý theo ngày, ủy quyền và màn hình tương ứng. [Kết quả](../../PROGRESS.md#2026-12-24--jf3b) |
| JF.4, phần tối thiểu của JF.6 và JF.7 | **OWNER ACCEPTED** 25/12/2026, gồm các mục RUNTIME. Gửi và duyệt đơn nghỉ phép, AP-01 đến AP-05. [Kết quả](../../PROGRESS.md#2026-12-25--jf4) |
| JF.5a | **OWNER ACCEPTED** 25/12/2026, gồm các mục DAILY. Bản nháp, duyệt thay, đổi người duyệt, thông báo. [Kết quả](../../PROGRESS.md#2026-12-25--jf5a) |
| JF.5b | **OWNER ACCEPTED** 25/12/2026, gồm các mục FORMS. Loại đơn, form và tuyến duyệt cấu hình, đơn làm thêm giờ. [Kết quả](../../PROGRESS.md#2026-12-25--jf5b) |
| JF.5c | **OWNER ACCEPTED** 25/12/2026, gồm các mục STEPS. Duyệt song song, trả về cấp đã duyệt. [Kết quả](../../PROGRESS.md#2026-12-25--jf5c) |
| JF.7 | **OWNER ACCEPTED** 25/12/2026, gồm các mục LEAVE. Chính sách nghỉ, số ngày phép, nghỉ theo giờ, hủy đơn đã duyệt. [Kết quả](../../PROGRESS.md#2026-12-25--jf7) |
| JF.7a | **OWNER ACCEPTED** 25/12/2026, gồm các mục LEAVE-RULES. Chỉ quản trị đổi cài đặt, năm bổ sung về nghỉ phép và mẫu công tác. [Kết quả](../../PROGRESS.md#2026-12-25--jf7a) |
| JF.R phần chung | **IMPLEMENTED / READY FOR OWNER REVIEW**. Tách quyền database, lệnh nâng cấp, sao lưu, diễn tập khôi phục, giới hạn đăng nhập. [Kết quả](../../PROGRESS.md#2026-12-25--jfr-phần-chung) |
| JF.R phần triển khai | **BLOCKED**. Chờ owner và IT chọn nơi triển khai. |
| JF.10a | **IMPLEMENTED / READY FOR OWNER REVIEW**. Kiểm theo quyền thay cho tên vai trò, V10, hành vi không đổi. [Kết quả](../../PROGRESS.md#2026-12-28--jf10a) |
| JF.10b | **IMPLEMENTED / READY FOR OWNER REVIEW**. Phạm vi dữ liệu, V11, vai trò Trưởng phòng, Đơn của phòng tôi. Q3 làm theo đề xuất, chờ xác nhận. [Kết quả](../../PROGRESS.md#2026-12-28--jf10b) |
| JF.12a và chạy thử | **IMPLEMENTED / READY FOR OWNER REVIEW**. Sơ đồ tuyến duyệt, rẽ nhánh, nhóm người duyệt, chạy thử. Q1 làm theo đề xuất, chờ xác nhận. [Kết quả](../../PROGRESS.md#2026-12-28--jf12a) |
| JF.12c | **IMPLEMENTED / READY FOR OWNER REVIEW**. Thời hạn, nhắc việc, chuyển cấp, người được báo, V12, bộ quét chạy nền. [Kết quả](../../PROGRESS.md#2026-12-28--jf12c) |
| JF.12d, JF.12e | **IMPLEMENTED / READY FOR OWNER REVIEW**. Bảng nhiều dòng, nhóm nghiệp vụ, 17 mẫu, ô hiện theo điều kiện, tên bước, V13. [Kết quả](../../PROGRESS.md#2026-12-28--jf12d-và-jf12e) |
| JF.13 phần 0 và A | **IMPLEMENTED / READY FOR OWNER REVIEW**. Hỏi trước khi rời trang, trang soạn bốn tab có xem trước, tự lưu, tóm tắt thay đổi, danh sách loại đơn. Không migration. [Kết quả](../../PROGRESS.md#2026-12-28--jf13-phần-0-và-a) |
| JF.13 phần B, C, D, E | **APPROVED, NOT STARTED**. Mở từng phần khi owner nhắn "nghiệm thu, làm tiếp". [Kế hoạch](../plans/jf13-trai-nghiem-quan-tri.md) |
| JF.10c, JF.11, phần còn lại của JF.12 | **PROPOSED**, chưa có mã. [Kế hoạch](../plans/jf10-jf12.md) · [Định hướng nền tảng](../plans/platform-direction.md) |
| JF.F | **NOT STARTED**. [Roadmap](../../ROADMAP.md#thứ-tự-triển-khai) |
| JF.8–JF.9 | **DEFERRED — AFTER MVP**. |

## Đã đối chiếu trong phiên bàn giao

Mục này mô tả source trước JF.3a. Phần định danh và quyền hiện hành nằm trong [ARCHITECTURE](../../ARCHITECTURE.md#định-danh-và-quyền-jf3a).

- Backend có allowlist GET/HEAD cho status và hai health probe, OpenAPI local theo cấu hình, deny-by-default và `TenantContext` làm kiểu dữ liệu. Bảng module trong ARCHITECTURE là thiết kế tương lai. Workspace, đăng nhập, phân quyền nghiệp vụ và luồng JinZai chưa có trong source ứng dụng. [Cấu hình HTTP](../../apps/backend/src/main/java/vn/jinflow/backend/infrastructure/http/SecurityConfiguration.java)
- Flyway source có `V1__restrict_public_schema.sql` thu hồi quyền schema khỏi PUBLIC. `V9000__transaction_probe.sql` là fixture test. JF.2 ghi nhận fingerprint Flyway không đổi qua lần kiểm thử khôi phục. Trạng thái database sống tại mốc bàn giao **NOT VERIFIED**. [V1](../../apps/backend/src/main/resources/db/migration/V1__restrict_public_schema.sql) · [Fixture](../../apps/backend/src/test/resources/db/test/V9000__transaction_probe.sql)
- Tài liệu từng gọi component `PageSection`, source export `Section`. Đã đồng bộ tên trong tài liệu. Các heading bàn giao JF.0/JF.1a trong nhật ký mô tả thời điểm cũ. Dùng mốc mới hơn và ROADMAP để xác định trạng thái hiện tại. Chưa xác nhận lỗi runtime mới trong phiên này. [Layout source](../../apps/frontend/src/components/layout/page.tsx)

## Bằng chứng và phần còn mở

- **JF.13 phần 0 và A, 28/12/2026:** 156 Vitest, lint, typecheck, format, build PASS. `verify` PASS trên bản sao source. Đã kiểm trên Edge với backend và database tạm. Cột mới ở trang Loại đơn hiện "–" cho tới khi backend của owner được build và khởi động lại.
- **Native trên máy công ty, 28/12/2026:** hạ tầng dùng `D:\Vibe_coding\JinFlow-Local`. `D:\JinFlow-Local` là bản cũ, không dùng. Database ứng dụng ở V9 và sẽ lên V13 ở lần `start` kế tiếp. Toàn bộ test PASS với JF.12e trên bản sao database. [Kết quả](../../PROGRESS.md#2026-12-28--jf12d-và-jf12e)
- **Native trên máy công ty, 25/12/2026:** `verify` PASS với JF.5c, `start` PASS với JF.5c trên bản sao, cổng giao diện 5174 và backend 8081. Owner đã chạy bản JF.7, database ứng dụng ở V8 và sẽ lên V9 sau `build` và `start` kế tiếp. Bản khôi phục của nó đã nâng lên V9 thành công. `verify` trọn gói với JF.7, JF.7a và JF.R chưa chạy vì stack của owner đang mở. Luồng duyệt đơn đã chạy trong Edge với database tạm. [Kết quả](../../PROGRESS.md#2026-12-25--kiểm-chứng-native-jf3b-trên-máy-công-ty)
- **Lịch sử 24/12/2026:** `verify` qua 19 Vitest, 4 unit và 6 integration backend, format, lint, typecheck và build. Edge qua sáu viewport, các kiểm tra bàn phím và khôi phục backend/database. Production preview chuyển `/dev/ui` về `/`. [Bằng chứng JF.2](../evidence/jf2/verification.md) · [Bằng chứng JF.1b](../jf1b-evidence.md)
- **Phiên tài liệu:** kiểm tra source và Git. Kiểm 125 liên kết nội bộ trong 10 tài liệu, gồm kiểm tra anchor và quét mẫu credential phổ biến, kết quả **PASS**. Build, test suite, browser và DB **NOT RUN**. Production deployment **NOT VERIFIED**. Docker dev **PASS** trên máy cá nhân sau phiên đó, CI runner **NOT RUN**. Máy Windows công ty giới hạn Docker/Administrator và phần mềm cấp hệ thống.
- **OPEN:** nghiệm thu JF.R phần chung cùng mục OPERATIONS trong [DECISIONS](DECISIONS.md), nơi triển khai, discovery với 3–5 người dùng ([bộ phỏng vấn](../discovery/jf5b-interview.md) đã soạn, chưa có buổi nào), screen reader thật, RLS, CI provider và hạ tầng production. Điều kiện Pilot và policy nghỉ phép còn chờ người có thẩm quyền xác nhận. [Privacy](../PRIVACY.md) · [Chỉ mục quyết định](DECISIONS.md)
- **Phạm vi sản phẩm 24/12/2026:** danh mục phê duyệt AP-01 đến AP-16, sáu quyết định OPEN-01, 02, 08–11 và thứ tự phase ngày đó đã được owner duyệt. Bản chỉnh thứ tự được duyệt ngày 25/12/2026. AP-01 đến AP-05 có từ JF.4, AP-06, AP-10 và AP-12 có từ JF.5a. AP-07, AP-08 và AP-13 có từ JF.5b, AP-09 và AP-11 có từ JF.5c. [Requirements](../../REQUIREMENTS.md#danh-mục-năng-lực-phê-duyệt--approved) · [Roadmap](../../ROADMAP.md#thứ-tự-triển-khai)
- **Hai máy phát triển, theo owner 24/12/2026:** máy công ty không được cài Docker, không có quyền Administrator và có `JinFlow-Local`. Máy cá nhân có đủ quyền, được dùng Docker nhưng chưa có `JinFlow-Local`. Spike JF.0b chạy trên máy cá nhân. Xác định đang ở máy nào trước khi chạy ứng dụng, và chuẩn bị `JINFLOW_LOCAL_HOME` theo README nếu thiếu. Đường chạy bắt buộc phải hoạt động trên máy công ty, Docker chỉ dùng để kiểm tra bổ sung trên máy cá nhân. Dữ liệu và credential local thuộc riêng từng máy. Trên máy cá nhân, ứng dụng đã chạy bằng Docker. Đường chạy native và `verify` ở đó còn **NOT RUN**. [Kết quả](../../PROGRESS.md#2026-12-24--docker-dev-trên-máy-cá-nhân)
- Dữ kiện nghiệm thu dựa trên workspace và xác nhận trong phiên mở JF.2 hiện có. Các hội thoại owner ngoài hồ sơ này chưa được xác minh một cách độc lập.
