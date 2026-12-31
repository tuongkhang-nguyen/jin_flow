# Quy tắc làm việc với JinFlow

## Bắt đầu phiên làm việc

1. Đọc [trạng thái hiện tại](docs/ai/CURRENT_STATE.md) và [bàn giao](docs/ai/HANDOVER.md) để xác định việc đã được owner giao và điểm chờ nghiệm thu.
2. Dùng [bản đồ dự án](docs/ai/PROJECT_CONTEXT.md) và [chỉ mục quyết định](docs/ai/DECISIONS.md) để tìm tài liệu gốc. Kiểm tra Git và mã nguồn liên quan trước khi sửa.
3. Theo [quy trình cộng tác](docs/ai/WORKING_RULES.md) khi lưu checkpoint, ghi kết quả mới và kết thúc phiên. Các quy tắc JinFlow bên dưới dùng chung cho mọi agent, gồm Claude Code.

- Owner phê duyệt requirement, stack, thay đổi phạm vi, quyết định sản phẩm và nghiệm thu từng phase. Giữ trạng thái APPROVED, PROPOSED, OPEN hoặc DEFERRED. Nêu phương án, đánh đổi và đề xuất khi cần một quyết định. Tiếp tục các đầu việc độc lập.
- Kiểm tra workspace, hướng dẫn và trạng thái Git trước khi sửa. Bảo toàn tài liệu và thay đổi của owner. JF.0 được nghiệm thu có điều kiện. Owner đã nghiệm thu JF.1, JF.0b, JF.2, JF.3a, JF.3b, JF.4, JF.5a, JF.5b, JF.5c, JF.7 và JF.7a. JF.R đang làm, phần triển khai chờ owner chọn nơi chạy. JF.10a, JF.10b, JF.12a, JF.12c, JF.12d, JF.12e, JF.13 phần 0 và A đã triển khai, chờ owner nghiệm thu. JF.13 phần B đến E chỉ làm sau khi owner nghiệm thu phần trước. JF.F chỉ bắt đầu khi owner mở.
- Frontend dùng npm và `package-lock.json`. Giữ TypeScript strict, chia theo feature, tiếng Việt mặc định. Vite bind loopback, bật strictPort và chỉ proxy ba endpoint kỹ thuật cùng danh sách API ứng dụng đã khai báo, giữ `vite.config.ts` và `nginx.conf` khớp nhau. Dùng readiness để xác định khả năng phục vụ. Phân biệt phản hồi readiness hợp lệ, lỗi kết nối và payload không hợp lệ.
- Tái sử dụng DPAPI theo Windows user đã tạo. Cấp credential theo process cho Java hoặc công cụ database cần dùng. Dùng `pg_ctl` với đúng data directory và xác nhận process trước khi dừng. Docker dev có dữ liệu riêng. Phân biệt kiểm tra tĩnh, build/runtime Docker và chạy trên CI runner. CI provider chờ owner chọn.
- Hỗ trợ máy Windows công ty không có Administrator, Docker, WSL hoặc Hyper-V. Ưu tiên công cụ sẵn có, bản portable được phép, Maven Wrapper và cấu hình theo process. Giữ nguyên Windows Service, Registry, Group Policy, Firewall, antivirus, execution policy và kiểm tra chứng chỉ.
- Giữ binaries, dữ liệu PostgreSQL và logs ở thư mục ổn định ngoài repository và thư mục build. Database ứng dụng/test dùng cluster và role riêng, SCRAM và loopback. Kiểm tra port và dữ liệu trước khi khởi tạo. Chỉ dừng các process đã định danh thuộc JinFlow, giữ database hiện có và dùng biến môi trường cho cấu hình kết nối.
- Nghiên cứu độc lập từ tiêu chuẩn, tài liệu chính thức, mã nguồn mở phù hợp giấy phép và dữ liệu do người dùng đồng ý cung cấp. Bỏ qua mọi tài nguyên độc quyền dùng làm tham chiếu, bao gồm `reference/imart.zip` và mọi bản sao, ghi chú hoặc phân tích dẫn xuất. Ngoại lệ do owner chỉ dẫn ngày 28/12/2026: được đọc phần workflow trong `D:\imart.zip` để hiểu khái niệm, không sao chép mã, giao diện, tài liệu hoặc dữ liệu vào JinFlow. Ghi nguồn, ngày kiểm tra, giấy phép trực tiếp và bắc cầu. Bảo toàn LICENSE, NOTICE và attribution khi phân phối. Chuyển vấn đề quyền sử dụng chưa rõ cho owner.
- Thiết kế tenant isolation từ đầu. Xác thực membership, quyền chức năng và quyền trên hồ sơ ở backend đối với list, detail, action, history, file và job. Phân biệt quyền Platform Super Admin và Tenant Admin. Ghi audit thao tác đặc quyền và giảm thiểu dữ liệu trong log. Dùng dữ liệu giả lập trong Spike và test.
- Giữ API, module ownership, transaction và trạng thái theo kiến trúc đã duyệt. Luồng xử lý cốt lõi phải độc lập với AI. Tuân thủ Shared Design System, ưu tiên tiếng Việt, accessibility và mobile cho thao tác chính.
- Kiểm tra tương xứng thay đổi, ưu tiên authorization, cross-tenant, dữ liệu cá nhân, transaction, concurrency và regression. Ghi test thực chạy, phiên bản, kết quả và giới hạn. Dùng PASS, FAIL, BLOCKED, NOT VERIFIED hoặc NOT RUN theo bằng chứng. Chỉ ghi kết quả CI khi đã chạy pipeline. Cập nhật [PROGRESS.md](PROGRESS.md) và chờ owner nghiệm thu theo [ROADMAP.md](ROADMAP.md).
- Chỉ phỏng vấn hoặc quan sát người dùng khi owner và người tham gia đồng ý. Ghi bằng chứng thật trước khi dùng USER-VALIDATED.

## Giai đoạn phác thảo

Owner mở giai đoạn này ngày 28/12/2026. Mục này đứng trên các quy tắc khác cho tới khi owner nói "chốt giao diện". JF.13 phần B đến E tạm hoãn.

- Chỉ làm giao diện với dữ liệu giả ở `/dev/ui/phac-thao`, mã trong `apps/frontend/src/features/sketch`, chỉ có trong development. Không API, backend, database, migration, phân quyền.
- Không viết test, không chạy bộ test, không `verify`. Mỗi đợt chỉ chạy typecheck và build một lần ở cuối.
- Chỉ đọc AGENTS.md, DESIGN_SYSTEM.md, `docs/plans/jf13-mockup.html`, `docs/plans/jf13-a2-mockup.html` và component cần dùng. Không đọc PROGRESS, ARCHITECTURE, REQUIREMENTS, ROADMAP.
- Cuối đợt ghi tối đa 5 dòng vào HANDOVER.md. Làm xong một đợt thì dừng chờ owner góp ý.
- Mã đơn giản, chấp nhận lặp. Không lớp trừu tượng, không tối ưu, không xử lý trường hợp hiếm.
- Quản trị không thấy nội dung đơn của người khác, kể cả lý do và ý kiến. Thông tin chưa có dữ liệu thì vẫn vẽ và ghi vào `CAN-THEM-BACKEND.md` cạnh mã phác thảo.
- Không dependency mới, không commit, không sửa màn hình đang chạy thật, không dừng stack owner đang mở.

## Quy tắc giao diện

- Dùng token ngữ nghĩa trong [Design System](DESIGN_SYSTEM.md) cho màu, chữ, khoảng cách, đường viền, bo góc, độ sâu và focus. Mở rộng token khi có nhu cầu dùng chung. Giữ một bộ typography, màu trạng thái và variant nhất quán.
- Dùng lại thành phần trong `components/ui` và `components/layout` trước khi tạo mới. Giữ primitive độc lập với feature, dùng lại API/variant và bổ sung ví dụ trong Showcase khi mở rộng. Dùng Lucide và tên truy cập rõ cho nút chỉ có biểu tượng. Hiển thị trạng thái bằng chữ kèm màu.
- Dùng Application Shell chung và cùng cấu hình điều hướng cho desktop/mobile. Chỉ đưa route hoạt động vào navigation. Trao đổi với owner trước khi đổi cấu trúc Shell, điều hướng chính hoặc quyết định visual đã chốt. Mỗi trang có một hành động chính và cùng nền tảng tiêu đề, toolbar và bố cục. Chưa phát triển dashboard hoặc route nghiệp vụ ngoài phase.
- Kiểm tra responsive 360–1440 px, wrap chữ, cuộn bảng có phạm vi, thao tác chạm ưu tiên 44 px trên mobile, bàn phím, focus rõ, nhãn form, thông báo lỗi, độ tương phản và reduced motion. Desktop ưu tiên công việc mật độ cao cho HR/Admin, mobile ưu tiên thao tác chính của nhân viên và quản lý.
- Dùng message keys, tiếng Việt trước, định dạng theo locale, và ghi rõ timezone khi tính năng có ngày giờ. Chuẩn bị nhãn dài và giao diện tăng cỡ chữ ngay khi thêm thành phần.
- Dữ liệu tổng hợp chỉ dùng trong test, wireframe và Showcase development. Không thêm mock nghiệp vụ, quyền, Workspace hoặc trang sản phẩm để lấp navigation. Production bundle tách Showcase và dữ liệu minh họa.
