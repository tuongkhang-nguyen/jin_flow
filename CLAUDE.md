# JinFlow · Hướng dẫn cho Claude Code

JinFlow là nền tảng workflow doanh nghiệp cho nhân viên văn phòng, quản lý, HR và quản trị viên. JinZai là module đầu tiên. Kiến trúc là Modular Monolith trong monorepo với REST/OpenAPI, Flowable OSS nhúng và PostgreSQL chung database/schema, phân lập qua `tenant_id`. Backend dùng Java 21, Spring Boot, Maven Wrapper, Spring Security, JDBC và Flyway. Frontend dùng React, TypeScript, Vite, npm, Tailwind CSS, shadcn/ui và Lucide.

## Đọc theo thứ tự

1. Đọc [AGENTS.md](AGENTS.md) để áp dụng quy tắc bắt buộc về scope, Git, nền tảng Windows, bảo mật, quyền sử dụng tài liệu và UI.
2. Đọc [CURRENT_STATE.md](docs/ai/CURRENT_STATE.md) và [HANDOVER.md](docs/ai/HANDOVER.md) trước mỗi nhiệm vụ phát triển. Xác định phase, chỉ dẫn mới nhất của owner và tiêu chí nghiệm thu.
3. Tìm [bản đồ source](docs/ai/PROJECT_CONTEXT.md) và [chỉ mục quyết định](docs/ai/DECISIONS.md). Đọc [requirement](REQUIREMENTS.md), [kiến trúc](ARCHITECTURE.md), [Design System](DESIGN_SYSTEM.md) hoặc [ADR](docs/adr/0001-shared-tenant-storage.md) theo phạm vi.
4. Kiểm tra `git status --short --branch` và source, cấu hình, test liên quan trước khi sửa. Nếu phiên trước bị gián đoạn, đối chiếu checkpoint với working tree.

## Phát triển trên Windows

Máy công ty dùng Windows native, toolchain portable, PostgreSQL riêng cho app/test và credential theo process. Tôn trọng giới hạn Administrator, Docker, WSL, Hyper-V và chính sách công ty. Dùng [README](README.md) để chuẩn bị `JINFLOW_LOCAL_HOME` và chạy `node scripts/jinflow.mjs check`, `build`, `start` và `verify` từ repo. Nhập `stop` trong terminal chạy stack để dừng. Với kiểm tra frontend có sẵn dependency, xem `npm.cmd test` và các lệnh lint/typecheck/format trong [manifest](apps/frontend/package.json).

## Phạm vi và bàn giao

- Owner duyệt requirement, quyết định quan trọng, thay đổi scope, mở và nghiệm thu từng phase. Dùng [ROADMAP.md](ROADMAP.md) và [PROGRESS.md](PROGRESS.md) để đối chiếu gate và bằng chứng. Chờ chỉ dẫn trước khi bắt đầu phase tiếp theo.
- Giữ security deny-by-default, quyền tenant kiểm tra tại backend, dữ liệu tối thiểu và audit đặc quyền. Tuân thủ quy tắc bảo vệ dữ liệu, secrets và tài liệu tham chiếu trong [AGENTS.md](AGENTS.md) và [privacy checklist](docs/PRIVACY.md).
- Sau một phiên có thay đổi đáng kể, ghi checkpoint, bằng chứng thực chạy và phần còn mở theo [quy trình chung](docs/ai/WORKING_RULES.md). Cập nhật trạng thái và hướng dẫn bàn giao để agent khác tiếp tục từ workspace.
