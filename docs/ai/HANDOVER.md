# Bàn giao cho agent tiếp theo

## Checkpoint

**Mới nhất, 28/12/2026, giai đoạn phác thảo:** đọc [mục Giai đoạn phác thảo](../../AGENTS.md#giai-đoạn-phác-thảo) trước. JF.13 phần B đến E tạm hoãn.
Bản phác thảo ở `/dev/ui/phac-thao`, mã trong `apps/frontend/src/features/sketch` và `features/type-trial`. Tờ đơn trên màn hình ở `Paper.tsx`, ô ký ở `signing.tsx`; thay đổi khi thử nằm trong bộ nhớ (`context.ts`, `store.ts`); trọn luồng ở `/tron-luong` (`Journey.tsx`).
29/12/2026, tuyến duyệt (`flow.ts`, hàm `settle` và `run`): bước duyệt có `always` không bị bỏ qua, trùng người thì chuyển lên cấp trên và ghi lý do; mục Cần làm ở `Inbox.tsx`, `work.tsx`; kiểm tra ngày nghỉ ở `workdays.ts`.
29/12/2026, bản in: khối nội dung ở `PrintSheet.tsx`, chia tờ A4 ở `pages.tsx`, tệp mẫu ở `attachments.tsx`, chọn nội dung in ở `PaperDialog.tsx`. Khi in dùng một bản riêng `data-printout`, không in hộp thoại.
29/12/2026, sửa đợt 1 sau nghiệm thu: bốn điểm "Phải có" và mục A đến H đã xong, sáu mục kiểm lại trên Edge đều đạt, typecheck sạch. [Báo cáo](../plans/danh-gia-dot-1.md).
Tuyến duyệt dùng `backup` thay cho chuyển cấp trên ở bước xử lý (`flow.ts`); tình trạng đơn và bản ký ở `status.ts`, `signed.tsx`; duyệt, trả lại, gửi lại ở `act.ts`; so hai lượt gửi ở `edits.tsx`; hóa đơn trùng và đơn mua ở `sheet.ts`.
29/12/2026, làm lại "Ai duyệt": điều kiện nằm trên bước (`when`), xét bằng `needs`, tìm đơn bị sót bằng `missed` (`sketch/flow.ts`); rẽ nhánh vẫn dùng được, nằm ở Nâng cao.
Màn hình ở `type-trial/`: `FlowList.tsx` (danh sách, mặc định), `WhoSearch.tsx` (ô tìm người), `WhenEditor.tsx` (điều kiện), sơ đồ trong `ApprovalStep.tsx`. Đơn nghỉ phép gom ba hàng ở `period.tsx`, `Paper.tsx`. Lượt trước: `choiceOf`, `notPays`, `seesLeft`, `only`.
30/12/2026, lượt chốt đợt 1: giới hạn của ô (`limitIssue` trong `sheet.ts`, soạn ở `type-trial/Limits.tsx`), vượt ngân sách (`overBudget`, `Rule.over`), mức ủy quyền (`Stand.limit`), đặt xe và phòng (`booking.ts`, `slot.tsx`). Các ô khác mẫu gốc nằm ở `fieldsOf` (`documents.ts`).
Tám mục kiểm lại trên Edge đều đạt, typecheck sạch. Owner đã chốt đợt 1.
30/12/2026, đợt 2 (Vận hành đơn, Thành viên, Loại đơn) đã xong, bấm thử trên Edge ở 1366x768 và 390 px, typecheck sạch.
Trang ở `Ops.tsx`, `Members.tsx`, `Revoke.tsx`, `Departments.tsx`, `TypesPage.tsx`, `Catalog.tsx`; danh sách dùng chung `table.tsx`, quy tắc đổi người `stuck.ts`, đơn của người khác `elsewhere.ts`.
Người, loại đơn, danh mục là mảng sửa tại chỗ rồi gọi `touch()`. Thiếu gì ở backend xem mục Đợt 2 của `sketch/CAN-THEM-BACKEND.md`.
30/12/2026, sửa đợt 2 và vẽ đợt 3 đã xong, bấm thử trên Edge ở 1366x768 và 390 px, typecheck sạch. **Hết giai đoạn vẽ, chờ owner góp ý, chưa làm backend.**
Trang ở `Team.tsx`, `ForInfo.tsx`, `Policy.tsx`, `JournalPage.tsx`, `NoticePage.tsx`, `SignIn.tsx`, `titles.tsx`; dữ liệu ở `journal.ts`, `notices.ts`, `leavePolicy.ts`, `workdays.ts` (lịch có phiên bản, đơn giữ bản lúc gửi).
Ô "Xem với vai" đổi người đang xem (`setMe`), menu và quyền mở trang theo người đó. Thiếu gì ở backend xem mục Đợt 3 của `sketch/CAN-THEM-BACKEND.md`.
30/12/2026, **Lượt 1 sau rà soát nghiệp vụ đã xong** (A1–A8, B1–B6, C1, C2, C5, C6), bấm thử trên Edge, typecheck sạch. Lượt 2 xem dưới.
Vai trò và chặn tự sửa ở `people.ts` (`Duty`, `selfBlock`, `policyBlock`), xác nhận đường duyệt ở `typebook.ts` và `confirm.tsx`, quyền đọc đơn ở `store.ts` (`canRead`), sự cố ở `flow.ts` và `act.ts` (`reopen`).
30/12/2026, **Lượt 2 đã xong** (quyết toán tạm ứng, xác nhận nhận hàng, tra cứu đơn chi tiền, bảng nghỉ và làm thêm), bấm thử trên Edge, typecheck sạch. Chờ owner góp ý. Lượt 3 (email, quyền thật ở máy chủ) chưa mở.
Trang ở `Spend.tsx`, `Timesheet.tsx`; xuất Excel ở `excel.ts`, `ExportDialog.tsx`; quyết toán ở `documents.ts` (`settle`), `sheet.ts` (`advances`), `status.ts` (`debtOf`); nhận hàng ở `flow.ts` (`goods`), `data.ts` (`receive`).

**Trước đó trong ngày:** owner duyệt [kế hoạch JF.13](../plans/jf13-trai-nghiem-quan-tri.md) và R1–R8, mở JF.13. Phần 0 và A đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. Dừng tại đây chờ owner. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-28--jf13-phần-0-và-a)

**Trước đó trong ngày:** owner yêu cầu tiếp tục, rồi định hướng JinFlow thành nền tảng cho mọi nghiệp vụ, không dừng ở nhân sự. JF.12d và JF.12e đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-28--jf12d-và-jf12e) · [Định hướng](../plans/platform-direction.md)

**Trước đó trong ngày:** owner yêu cầu tiếp tục hoàn thiện sau JF.12a. JF.12c đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-28--jf12c)

**Trước đó trong ngày:** owner yêu cầu hoàn thiện workflow, cho tham khảo intra-mart và chọn chưa commit. JF.12a cùng phần chạy thử đã triển khai theo đề xuất Q1, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-28--jf12a)

**Trước đó trong ngày:** owner trả lời "làm tiếp đi" sau JF.10a. JF.10b đã triển khai theo đề xuất Q3, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-28--jf10b)

**Trước đó trong ngày:** owner yêu cầu làm tiếp trên máy công ty với `D:\Vibe_coding\JinFlow-Local`. JF.10a đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-28--jf10a)

**Trước đó, 25/12/2026:** owner đánh giá JinFlow chưa đạt về dữ liệu lớn, phân quyền và độ linh hoạt của workflow, rồi yêu cầu lưu kế hoạch để làm tiếp trên máy cá nhân. Đọc [kế hoạch JF.10–JF.12](../plans/jf10-jf12.md) trước. Phiên này chỉ thêm tài liệu, mã không đổi. JF.R phần chung vẫn chờ nghiệm thu.

**Trước đó trong ngày:** owner nghiệm thu JF.7, JF.7a và mở JF.R, chọn làm phần chung trước khi chốt nơi triển khai. Phần chung đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-25--jfr-phần-chung)

**Trước đó trong ngày:** sau khi xem JF.7, owner yêu cầu chỉ quản trị được đổi cài đặt, xem đối chiếu với ứng dụng iHRM rồi duyệt đề xuất bằng "Hãy triển khai". JF.7a đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-25--jf7a)

**Trước đó trong ngày:** owner yêu cầu "hãy triển khai JF.7". Agent hiểu là nghiệm thu JF.5c cùng mục STEPS và mở JF.7. Owner chọn chính sách nghỉ qua câu hỏi trắc nghiệm. JF.7 đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-25--jf7)

**Trước đó trong ngày:** sau bàn giao JF.5b, owner yêu cầu "triển khai bước tiếp theo". Agent hiểu là nghiệm thu JF.5b cùng mục FORMS và mở JF.5c. JF.5c đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-25--jf5c)

**Trước đó trong ngày:** owner nghiệm thu JF.5a, tự trả lời các câu hỏi thiết kế form và mở JF.5b. JF.5b đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-25--jf5b)

**Trước đó trong ngày:** owner nghiệm thu JF.4, duyệt thứ tự phase đã chỉnh và mở JF.5a. JF.5a đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. Owner chọn chưa commit. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-25--jf5a)

**Trước đó trong ngày:** `verify` và `start` native PASS trên máy công ty, database ứng dụng đã nâng lên V3. Mã nguồn không đổi, [Kết quả](../../PROGRESS.md#2026-12-25--kiểm-chứng-native-jf3b-trên-máy-công-ty)

**24/12/2026:** owner nghiệm thu JF.3a và mở JF.3b. JF.3b đã triển khai, kiểm thử và **READY FOR OWNER REVIEW**. Không có phần code dang dở. [Kết quả và giới hạn](../../PROGRESS.md#2026-12-24--jf3b). Các đoạn dưới là lịch sử checkpoint.

Phiên 24/12/2026 hoàn thành hồ sơ bàn giao công cụ trung lập. Mốc triển khai gần nhất là JF.2 **READY FOR OWNER REVIEW**. Mốc đã nghiệm thu gần nhất là JF.1. Code liên quan tập trung ở [Shell và navigation](../../apps/frontend/src/app), [shared UI](../../apps/frontend/src/components) và [Showcase](../../apps/frontend/src/features/design-system). [CURRENT_STATE.md](CURRENT_STATE.md) ghi tình trạng source, Git, verification và các mục chưa xác minh. [PROGRESS.md](../../PROGRESS.md) giữ checklist và lịch sử.

Phiên tiếp theo trong ngày 24/12/2026 cập nhật requirement và roadmap theo mục tiêu nền tảng duyệt đơn của owner. Owner đã duyệt danh mục, thứ tự phase và sáu quyết định nghiệp vụ. Spike JF.0b đã chạy xong và **READY FOR OWNER REVIEW**. Mã ứng dụng trong `apps` không đổi.

Phiên rà soát giao diện cùng ngày đã sửa frontend trong phạm vi JF.2 theo yêu cầu của owner. Phần này đã hoàn tất, chờ owner xem cùng JF.2. Owner đã chốt ô ngày dd/mm/yyyy, dùng `DateInput` cho mọi form. [Kết quả](../../PROGRESS.md#2026-12-24--rà-soát-giao-diện-jf2)

Không có phần triển khai đang dở được xác định trong phạm vi kiểm kê sau JF.2. Trạng thái `untracked` bao gồm baseline và tài liệu mới vì repo chưa có commit. Tiêu chí chưa kiểm tra bằng người dùng thật hoặc screen reader thật còn giữ trạng thái trong hồ sơ. Một yêu cầu được soạn hoặc một mục trong roadmap chỉ xác định ý định, triển khai cần source và bằng chứng.

## Việc tiếp theo được phép

1. **JF.13:** khi owner nhắn "nghiệm thu, làm tiếp" thì ghi nghiệm thu phần 0 và A rồi làm phần B, xong lại dừng. Cách làm mỗi lượt: đối chiếu mục 2 của kế hoạch với mã, lỗi thì viết test FAIL trước, không dependency mới, không commit. Từ phần B được thêm migration từ V14, thử trên bản sao trước và không tự nâng database của owner. Bản mẫu [jf13-mockup.html](../plans/jf13-mockup.html) quyết định bố cục và cách thao tác, không chép HTML. Màn hình không dùng các từ node, gateway, assignee, scope. Mã trang soạn nằm ở `TypeBuilder.tsx`, xem [kiến trúc](../../ARCHITECTURE.md#trang-soạn-loại-đơn-jf13a).
2. Chờ owner nghiệm thu JF.10a, JF.10b, JF.12a, JF.12c, JF.12d, JF.12e, xác nhận Q1, Q3 và thứ tự trong [định hướng nền tảng](../plans/platform-direction.md). Mẫu loại đơn nằm trong `templates.ts`, đổi hoặc thêm mẫu thì chạy `npx vitest run -u` để ghi lại `templates.json`, rồi chạy `TemplatesTest` ở backend. Quy tắc bảng và ô hiện theo điều kiện có ở cả `forms/FormRules` và `forms.ts`, sửa một bên thì sửa bên kia. Bộ quét hạn là `workflow/Deadlines`, tắt trong test và được gọi bằng tay ở `DeadlinesIT`. Phần còn lại của kế hoạch JF.12 là 12b (xem và so sánh bản phát hành). Quy tắc nhánh nằm trong `forms/FormRules`, tìm người nằm trong `organization/Responsibles`, sơ đồ nằm trong `flowDraft.ts` và `FlowEditor.tsx`. Chạy Vitest từ đường dẫn `D:\` viết hoa, vì `d:\` làm mọi file test lỗi khi khởi động. Chốt Q2 trong [kế hoạch JF.10–JF.12](../plans/jf10-jf12.md), rồi làm JF.10c khi owner mở. Q4 cần cho JF.11. Thao tác mới phải gọi `require(Permission)`, và thêm một dòng vào `PermissionsIT`. Danh sách theo phạm vi dùng `Reach` cho cả dòng và tổng số.
3. Chờ owner nghiệm thu JF.R phần chung, chọn nơi triển khai và gửi quy định nghỉ thật của công ty. Chạy `verify` trọn gói khi stack của owner đã dừng. Cách chạy thử nằm trong [README](../../README.md#thử-gửi-và-duyệt-đơn). Các lựa chọn cần xác nhận nằm ở dòng OPERATIONS trong [DECISIONS](DECISIONS.md).
4. Phần còn lại của JF.R nằm trong [ROADMAP](../../ROADMAP.md#phạm-vi-jfr). Bảng mới tự được cấp quyền khi chạy `migrate`. Bảng lịch sử mới chỉ được thêm dòng thì phải thêm vào `DatabaseMigration.grant`. Người duyệt của bước hiện tại nằm trong `approval_slot`. Tuyến duyệt cụ thể của đơn nằm trong `approval_request.steps`. Loại đơn mới tạo bằng cấu hình, không thêm mã. Không gọi Flowable ngoài `ApprovalEngine`. Không sửa V6 đến V13 khi đã có database áp dụng chúng. Khi chạy nhiều bộ test song song trên một database, `IdentityIT` về quản trị đầu tiên và phép thử sửa BPMN phải chạy riêng, vì chúng ảnh hưởng dữ liệu chung.
5. Mọi thay đổi trạng thái đơn phải đi qua `Approvals.store` để thông báo khớp trạng thái. Không khóa dòng đơn khi đang giữ khóa Workspace, vì lệnh trên đơn khóa theo chiều ngược lại.
6. Discovery cần owner và người tham gia đồng ý. Dùng [bộ phỏng vấn JF.5b](../discovery/jf5b-interview.md). Cần xong trước Pilot, gồm Q6 về cách gọi tên.

## Tiếp tục sau gián đoạn

Đọc entry point của agent, CURRENT_STATE và tài liệu này. Kiểm tra Git và mã nguồn, so với progress rồi xác định thay đổi dở dang và bằng chứng có sẵn. Bảo toàn hành vi hiện có và xử lý phần đã được giao. Đưa quyết định material còn mở cho owner. Sau thay đổi có ý nghĩa, cập nhật checkpoint, chỉ rõ test đã chạy và bước tiếp theo theo [WORKING_RULES.md](WORKING_RULES.md).

## Prompt khởi động Claude Code

> Bạn đang ở repo JinFlow. Đọc `CLAUDE.md`, `AGENTS.md`, `docs/ai/CURRENT_STATE.md` và `docs/ai/HANDOVER.md`. Dùng `docs/ai/PROJECT_CONTEXT.md` và `docs/ai/DECISIONS.md` để tìm tài liệu gốc. Kiểm tra Git status và source backend/frontend liên quan. Đối chiếu phần đã triển khai, phase đã được owner nghiệm thu, phase chờ review, công việc còn lại và quyết định chờ owner. Báo cáo ngắn bằng tiếng Việt và nêu những gì chưa xác minh. Giữ phiên này ở mức đọc và tóm tắt, sau đó chờ chỉ dẫn phát triển tiếp theo của owner.
