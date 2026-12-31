# Roadmap và chất lượng

Owner đã nghiệm thu JF.0 có điều kiện, JF.1, JF.0b và JF.2. Ngày 24/12/2026 owner duyệt thứ tự triển khai mới, mở JF.3 và chia thành JF.3a, JF.3b. Ngày 25/12/2026 owner nghiệm thu JF.3b và mở JF.4. Cùng ngày, owner duyệt [thứ tự đã chỉnh](#thứ-tự-triển-khai), nghiệm thu JF.4, mở JF.5a, sau đó nghiệm thu JF.5a và mở JF.5b, rồi nghiệm thu JF.5b, mở JF.5c, nghiệm thu JF.5c và mở JF.7. Sau khi xem JF.7, owner yêu cầu chỉ quản trị được đổi cài đặt và duyệt phần bổ sung JF.7a. Owner nghiệm thu cả hai, mở JF.R và chọn làm phần chung trước khi chốt nơi triển khai. Owner trả lời các câu hỏi thiết kế form và dời phỏng vấn người dùng tới trước Pilot.

| Phase | Trạng thái | Phụ thuộc và đầu ra để owner review |
| --- | --- | --- |
| JF.0 Discovery & Technical Spike | CONDITIONALLY ACCEPTED | Discovery, MVP baseline, Spike, kiến trúc và privacy. [Các mục tiếp tục theo dõi](PROGRESS.md). |
| JF.0b Advanced Approval Spike | OWNER ACCEPTED | Duyệt song song, trả bước, rút đơn, đổi người duyệt và tranh chấp. [Báo cáo](spikes/jf0b-approval/REPORT.md). |
| JF.1a Backend & Infrastructure Foundation | OWNER ACCEPTED | Backend, PostgreSQL portable, Flyway, Flowable, transaction, security và TenantContext. |
| JF.1b Frontend & Developer Experience | OWNER ACCEPTED | Frontend trạng thái, full-stack native, Compose dev kiểm tra tĩnh và verifier độc lập. |
| JF.2 Design System & Application Shell | OWNER ACCEPTED | Shell, i18n, responsive, Shared UI và accessibility. [Bằng chứng và điều kiện nghiệm thu](PROGRESS.md#2026-12-24--jf2). |
| JF.3a Tenant & Identity | OWNER ACCEPTED | Đăng nhập, Workspace, lời mời, membership, vai trò, audit và regression chéo tenant. [Bằng chứng](PROGRESS.md#2026-12-24--jf3a). |
| JF.3b Organization | OWNER ACCEPTED | Phòng ban, chức vụ, quan hệ quản lý theo thời gian và nền dữ liệu ủy quyền. [Bằng chứng](PROGRESS.md#2026-12-24--jf3b). |
| JF.4 Workflow Runtime | OWNER ACCEPTED | [Bằng chứng](PROGRESS.md#2026-12-25--jf4). Sau JF.3 và JF.0b. Đợt 1, AP-01 đến AP-05, chạy trọn vẹn cùng phần tối thiểu của JF.6 và JF.7. Adapter, versioning, task lifecycle, authorization, rollback, stale/idempotency và concurrency. |
| JF.5a Vận hành đơn hằng ngày | OWNER ACCEPTED | [Bằng chứng](PROGRESS.md#2026-12-25--jf5a). AP-06, AP-10, AP-12 và thông báo nội bộ. |
| JF.5b Form và tuyến duyệt cấu hình | OWNER ACCEPTED | [Bằng chứng](PROGRESS.md#2026-12-25--jf5b). AP-07, AP-08, AP-13 và đơn làm thêm giờ. |
| JF.5c Kiểu duyệt nâng cao | OWNER ACCEPTED | [Bằng chứng](PROGRESS.md#2026-12-25--jf5c). AP-09 và AP-11. |
| JF.6 Enterprise Workspace | MERGED | Việc cần xử lý, chi tiết, tiến trình và mobile đã làm trong JF.4, thông báo nội bộ trong JF.5a. |
| JF.7 JinZai Leave Management | OWNER ACCEPTED | [Bằng chứng](PROGRESS.md#2026-12-25--jf7). Gồm [JF.7a](PROGRESS.md#2026-12-25--jf7a). Chính sách do owner chọn. Chưa đối chiếu ví dụ tính của Nhân sự. |
| JF.R Production Readiness | IN PROGRESS | [Phần chung](PROGRESS.md#2026-12-25--jfr-phần-chung) READY FOR OWNER REVIEW. Phần còn lại BLOCKED vì chưa chọn nơi triển khai. [Phạm vi](#phạm-vi-jfr). |
| JF.10a Vai trò và quyền, hành vi không đổi | READY FOR OWNER REVIEW | Owner mở ngày 28/12/2026. [Kết quả](PROGRESS.md#2026-12-28--jf10a). |
| JF.10b Phạm vi dữ liệu và Đơn của phòng tôi | READY FOR OWNER REVIEW | Owner mở ngày 28/12/2026, làm theo đề xuất Q3. [Kết quả](PROGRESS.md#2026-12-28--jf10b). |
| JF.12a Rẽ nhánh, nhóm người duyệt, sơ đồ và chạy thử | READY FOR OWNER REVIEW | Owner yêu cầu hoàn thiện workflow ngày 28/12/2026, nên làm trước JF.10c và JF.11. Theo đề xuất Q1. [Kết quả](PROGRESS.md#2026-12-28--jf12a). |
| JF.12c Thời hạn, nhắc việc, chuyển cấp và người được báo | READY FOR OWNER REVIEW | Owner yêu cầu tiếp tục hoàn thiện workflow ngày 28/12/2026. [Kết quả](PROGRESS.md#2026-12-28--jf12c). |
| JF.12d Bảng nhiều dòng, JF.12e Nhóm nghiệp vụ, mẫu, ô theo điều kiện và tên bước | READY FOR OWNER REVIEW | Owner yêu cầu tiếp tục và định hướng thành nền tảng cho mọi nghiệp vụ, 28/12/2026. [Kết quả](PROGRESS.md#2026-12-28--jf12d-và-jf12e). [Định hướng và phần tiếp theo](docs/plans/platform-direction.md) còn PROPOSED. |
| JF.13 Trải nghiệm cho quản trị nghiệp vụ | IN PROGRESS | Owner duyệt [kế hoạch](docs/plans/jf13-trai-nghiem-quan-tri.md) và mở ngày 28/12/2026. Phần 0 và A READY FOR OWNER REVIEW, [kết quả](PROGRESS.md#2026-12-28--jf13-phần-0-và-a). Phần B, C, D, E NOT STARTED, làm lần lượt sau mỗi lần nghiệm thu. |
| JF.10c Phân quyền, JF.11 Dữ liệu lớn, phần còn lại của JF.12 | PROPOSED | Owner nêu ba điểm chưa đạt ngày 25/12/2026 và yêu cầu lưu [kế hoạch](docs/plans/jf10-jf12.md). Đề xuất làm trước JF.F, theo thứ tự này. Chờ owner chốt Q1–Q4 và mở phase. |
| JF.F MVP Verification & Pilot | NOT STARTED | Sau JF.7 và JF.R. Xác thực người dùng, security/privacy, restore và điều kiện Pilot. |
| JF.8 No-code Builder | DEFERRED — AFTER MVP | Builder, publish, versioning và UX validation. |
| JF.9 Advanced Integration & AI | DEFERRED — AFTER MVP | Contracts, human approval, tính năng tắt được, giới hạn dữ liệu và audit. |

## Thứ tự triển khai

**APPROVED 25/12/2026.** Bảng này chỉnh thứ tự owner đã duyệt ngày 24/12/2026. Các điểm khác nằm ở [phần dưới](#thay-đổi-so-với-bản-duyệt-24122026). Phạm vi MVP giữ nguyên, gồm AP-01 đến AP-13. Mỗi phase vẫn cần owner mở và nghiệm thu. Mã AP và OPEN nằm trong [REQUIREMENTS.md](REQUIREMENTS.md#danh-mục-năng-lực-phê-duyệt--approved).

| Thứ tự | Phase | Đầu ra | Phụ thuộc | Điều kiện hoàn thành |
| --- | --- | --- | --- | --- |
| 1 | JF.4 | Đơn nghỉ phép chạy trọn vẹn, AP-01 đến AP-05 | Đã triển khai | Owner nghiệm thu 25/12/2026, gồm mục RUNTIME trong [DECISIONS](docs/ai/DECISIONS.md) |
| 2 | JF.5a Vận hành đơn hằng ngày | Lưu nháp (AP-06), duyệt thay theo ủy quyền (AP-10), quản trị đổi người duyệt (AP-12), thông báo nội bộ | JF.4 | Owner nghiệm thu 25/12/2026, gồm mục DAILY. Thu hồi ủy quyền mất quyền ngay. Audit ghi cả người thao tác và người được đại diện. Đổi người duyệt đua với quyết định chỉ có một thao tác thành công |
| 3 | Discovery | Phỏng vấn 3–5 người, đối chiếu danh mục AP và cách gọi tên | Trước JF.F. Owner chấp nhận ngày 25/12/2026 việc thiết kế form khi chưa có phỏng vấn | Có biên bản được đồng ý |
| 4 | JF.5b Form và tuyến duyệt cấu hình | AP-07, AP-08, AP-13 và loại đơn thứ hai | JF.5a | Publish và ghim phiên bản PASS. Loại đơn thứ hai chạy mà không sửa mã lõi |
| 5 | JF.5c Kiểu duyệt nâng cao | Spike ngắn sinh BPMN từ mẫu, sau đó duyệt song song (AP-09), trả về bước đã qua (AP-11) | JF.5b | Các tình huống của [Spike JF.0b](spikes/jf0b-approval/REPORT.md) PASS với quy trình sinh từ mẫu. Bản triển khai dùng một quy trình chung thay vì sinh BPMN, owner duyệt 25/12/2026, xem mục STEPS trong [DECISIONS](docs/ai/DECISIONS.md) |
| 6 | JF.7 Chính sách nghỉ phép | Loại nghỉ, nghỉ theo giờ, ngày làm việc, số dư và hủy đơn đã duyệt. JF.7a thêm quyền cài đặt chỉ cho quản trị, cấp duyệt theo số ngày, phép theo ngày vào làm và thâm niên, quy định theo ngày áp dụng, phép còn lại khi nghỉ việc, mẫu đơn công tác. Owner chọn không cần Nhân sự xác nhận | JF.5b, OPEN-07, OPEN-04 nếu phải tính số ngày | Kết quả khớp ví dụ tính do Nhân sự cung cấp |
| 7 | JF.R Sẵn sàng vận hành | Các mục trong [phần dưới](#phạm-vi-jfr) | Nơi triển khai đã chọn | Triển khai, nâng cấp và khôi phục PASS trên môi trường Pilot |
| 8 | JF.F Pilot | Người dùng thật chạy thử | JF.5c, JF.7, JF.R, pháp chế xác nhận | Đạt gate privacy, security và restore |
| 9 | JF.8, JF.9 | Đợt 3 (AP-14 đến AP-16), Builder, tích hợp và AI, xếp theo kết quả Pilot | Sau Pilot | Owner mở phase |

Loại đơn thứ hai là đăng ký làm thêm giờ, owner chọn ngày 25/12/2026. Điều kiện của đơn này theo số giờ. Điều kiện theo số tiền, số ngày và giá trị được chọn có trong công cụ cấu hình cho loại đơn khác. Spike sinh BPMN chuyển sang JF.5c vì tuyến tuần tự có điều kiện chạy được bằng quy trình chung sẵn có, còn duyệt song song và trả bước thì không.

### Phạm vi JF.R

| Mục | Trạng thái |
| --- | --- |
| Tách tài khoản database nâng cấp, chạy thật và sao lưu | Xong, chờ review |
| Lệnh nâng cấp riêng cho bảng ứng dụng và Flowable | Xong, chờ review |
| Lệnh sao lưu giữ 14 bản, diễn tập khôi phục có đo thời gian | Xong, chờ review. Lịch chạy và bản sao thứ hai chờ nơi triển khai |
| Giới hạn đăng nhập sai theo địa chỉ mạng, header bảo mật của máy chủ web | Xong, chờ review. nginx chưa chạy thử với cấu hình mới |
| Gửi lời mời và đặt lại mật khẩu | Owner chọn giữ sao chép thủ công cho Pilot |
| RLS | Đề xuất để sau Pilot, chờ owner |
| Nơi triển khai, HTTPS, chạy như dịch vụ, giám sát, CI provider và quy trình phát hành | BLOCKED, chờ owner và IT |
| Giấy phép khi phân phối cho bên khác, gồm Flowable | Chưa làm |
| Kiểm tra screen reader và tải theo quy mô Pilot | Chưa làm |
| Nhiều node và kho phiên dùng chung | Không cần cho Pilot một máy chủ |

### Việc cần khởi động sớm

Các việc này phụ thuộc người ngoài đội phát triển và không cần chờ phase.

| Việc | Người quyết định | Cần trước |
| --- | --- | --- |
| Commit đầu tiên và nơi lưu mã nguồn từ xa. Repo chưa có commit và remote. Ngày 25/12/2026 owner chọn chưa commit | Owner | JF.5a |
| Mời 3–5 người phỏng vấn | Owner | JF.F |
| Chính sách nghỉ tối thiểu, OPEN-07 và OPEN-04 | Nhân sự, owner | JF.7 |
| Nơi triển khai và CI provider | Owner, IT | JF.R |
| Xác nhận về dữ liệu cá nhân theo [PRIVACY](docs/PRIVACY.md) | Pháp chế | JF.F |

### Thay đổi so với bản duyệt 24/12/2026

| Bản duyệt 24/12/2026 | Bản hiện hành | Lý do |
| --- | --- | --- |
| JF.5 gồm toàn bộ AP-06 đến AP-13 và phần còn lại của JF.4, JF.6 | Chia thành JF.5a, JF.5b, JF.5c | Tám năng lực là quá lớn cho một lần nghiệm thu. JF.5a dùng được ngay với đơn nghỉ phép và không phụ thuộc form cấu hình |
| Loại đơn thứ hai nằm ở JF.7 | Chuyển vào JF.5b | Đây là bằng chứng trực tiếp cho AP-13. JF.7 còn phải chờ chính sách nghỉ |
| JF.6 là phase riêng, làm rải theo JF.4 và JF.5 | Gộp phần còn lại vào JF.5a | Chỉ còn thông báo nội bộ. Việc cần xử lý, chi tiết và tiến trình đã có ở JF.4 |
| Discovery đứng thứ hai, trước JF.0b | Đặt làm điều kiện trước JF.5b, sau đó owner dời tới trước Pilot | Chưa thực hiện và đã bị vượt qua. Form là nơi phản hồi người dùng ảnh hưởng nhiều nhất |
| Không phase nào nhận việc chuẩn bị production | Thêm JF.R trước Pilot | Các mục này đang OPEN nhưng chưa có chỗ thực hiện |

**Đánh đổi:** có thêm lượt nghiệm thu, và form cấu hình đến muộn hơn một phase. Đổi lại, mỗi lượt nhỏ hơn và việc duyệt thay, đơn kẹt được giải quyết sớm.

## Quality gates

Mỗi phase xác định requirement và acceptance criteria đã được duyệt. Chạy test tương xứng, ưu tiên security, tenant isolation, quyền hồ sơ, privacy, transaction, integrity, state transition, concurrency và regression. Với source code, xác thực build và typecheck theo stack. Chạy CI khi pipeline có sẵn. Ghi bằng chứng, tài liệu, lỗi và hạn chế, sau đó chờ owner review. JF.0 kiểm tra Spike và tài liệu, CI production là NOT RUN.
