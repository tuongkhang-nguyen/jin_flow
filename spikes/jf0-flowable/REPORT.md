# JF.0 · Flowable Technical Spike

**10/10 PASS trong ba lượt kiểm thử liên tiếp**, ngày 23/12/2026, trên PostgreSQL 17.12 cục bộ với dữ liệu tổng hợp. [Kết quả Surefire trích xuất](evidence/test-results.txt) · [Dependency inventory](evidence/dependencies.csv).

## Điều kiện và tái lập

Spike test-only độc lập, dùng Flowable OSS 8.0.0, Spring Boot 4.1.4, Framework JDBC 7.0.12, Spring Security core 7.1.4, pgJDBC 42.7.15 và Flyway OSS 12.4.0. Mốc runtime dùng Corretto 21.0.13.1.2 và Maven 3.9.16. Không khởi động web server. Các test triển khai người dùng và membership tổng hợp, một transaction manager JDBC, engine history FULL và khởi tạo riêng BPMN V1/V2. [Phiên bản và rà soát](../../RESEARCH_SOURCES.md).

Từ `spikes/jf0-flowable`, dùng JDK 21, Maven và PostgreSQL dành riêng cho test. Khai báo secret tạm trong biến môi trường của shell:

```powershell
$env:JF0_DB_PASSWORD = [guid]::NewGuid().ToString('N')
try {
    docker compose up -d --wait
    if ($LASTEXITCODE -ne 0) { throw "Database startup failed" }
    mvn -C -B -ntp test
    if ($LASTEXITCODE -ne 0) { throw "Spike tests failed" }
} finally {
    docker compose down
    Remove-Item Env:JF0_DB_PASSWORD
}
```

Compose bind `127.0.0.1:55432`, dữ liệu DB trong tmpfs. Có thể dùng PostgreSQL native thay Compose, bind loopback, tạo user `jf0_spike`, database `jf0_flowable`, cấp quyền tạo các bảng trong schema của database tổng hợp, đặt cùng secret qua `JF0_DB_PASSWORD`. Có thể đổi port bằng `JF0_JDBC_URL` dạng `jdbc:postgresql://127.0.0.1:<port>/jf0_flowable`. Dùng cluster thử nghiệm mới để kiểm tra migration từ schema trống. Surefire xuất XML/text vào `target/surefire-reports`. Tắt database và xóa secret phiên sau khi hoàn thành, kể cả khi test lỗi.

Môi trường đã chạy thực tế là Windows, PostgreSQL native từ bản ZIP 17.12 của EDB, cluster tạm với SCRAM, bind loopback và tắt sau khi chạy. SHA-256 quan sát của ZIP là `a2cd8a774389347b70be7748ac4a37ef43cb6ee539c5fc3e85ae264b15e4a04c`. Compose runtime **NOT RUN** vì Docker không có trên máy. [Bản ZIP EDB](https://get.enterprisedb.com/postgresql/postgresql-17.12-1-windows-x64-binaries.zip) · [Docker Official Image](https://hub.docker.com/_/postgres).

## Công việc đã kiểm chứng

Mỗi hàng dùng cùng stack/điều kiện chung ở trên. Mỗi scenario có một phương thức JUnit tương ứng và ba kết quả trong [evidence](evidence/test-results.txt).

| Test | Điều kiện và kỳ vọng | Kết quả và giới hạn | Trạng thái |
| --- | --- | --- | --- |
| SPIKE-01 · `spike01Start` | Một đơn tổng hợp, định nghĩa theo tenant. Instance và business key liên kết đúng, review đến đúng candidate. | Đơn SUBMITTED, tenant nhất quán qua instance/task, quản lý thấy việc, người tạo không thấy task duyệt. Start đại diện cho hành động gửi. | PASS |
| SPIKE-02 · `spike02Approve` | Candidate duyệt. Kết thúc ở nhánh duyệt, hết task active. | APPROVED, end event đúng, đúng một quyết định nghiệp vụ và không có pending task. Luồng đồng bộ. | PASS |
| SPIKE-03 · `spike03Reject` | Candidate từ chối. Đơn đi nhánh reject, lưu quyết định. | REJECTED, end event từ chối, hết task active, một audit decision. Không áp chính sách lý do bắt buộc. | PASS |
| SPIKE-04 · `spike04Reapply` | Trả hồ sơ về requester, sửa và gửi lại. | Task sửa được gán đúng requester, gửi lại sinh review ID mới. Lịch sử hai task đã xong và hai quyết định còn nguyên. Kiểm transition, chưa thử lưu nội dung biểu mẫu đã sửa. | PASS |
| SPIKE-05 · `spike05History` | Đơn đã duyệt, history FULL. Đọc process, task, người hoàn thành và quyết định. | Có end time, biến quyết định và `completedBy`. Bảng audit nghiệp vụ lưu actor/action riêng. FULL có thể lưu thêm dữ liệu, cần chốt mức history/retention production. | PASS |
| SPIKE-06 · `spike06Versioning` | Deploy V1, start đơn, deploy V2 cùng key và tenant. | Bản đang chạy vẫn V1 và duyệt xong. Release resolver chọn V2 cho đơn mới. Start bằng ID vẫn có thể ghim V1. V2 khác tên task để quan sát. Migration instance chưa thử. | PASS |
| SPIKE-07 · `spike07TenantGuard` | A/B có user, definition riêng. Kiểm tra membership, list, detail, action, truy vấn lịch sử giới hạn tenant. | Đúng scope khi đọc và xử lý, ID chéo tenant bị guard chặn. Thành viên cùng tenant ngoài candidate bị chặn. Truy vấn Flowable theo ID thiếu tenant vẫn trả task B. Guard Java với membership giả lập. | PASS |
| SPIKE-08 · `spike08Concurrent` | Hai reviewer đủ quyền cùng lấy task, qua barrier trước complete trong hai transaction. | Mỗi lượt chỉ một winner, một task hoàn tất và một dòng audit. Lỗi của lượt còn lại là `FlowableOptimisticLockingException` cả ba lượt. Mẫu nhỏ, cùng JVM, chưa thử multi-node/tải. | PASS |
| SPIKE-09 · `spike09Rollback` | Sau complete, cập nhật business row và audit, chủ động ném lỗi trước commit. | Trong transaction thấy thay đổi. Sau rollback task active trở lại, trạng thái SUBMITTED, không có audit hay historic completion. Retry hợp lệ duyệt thành công. Một DataSource và transaction manager. | PASS |
| SPIKE-10 · `spike10Stale` | Gọi action trên review đã trả sửa và lặp action duyệt đã hoàn thành. | Hai lượt bị trả `InactiveTask`. Lịch sử chỉ có ba quyết định hợp lệ. End event duyệt một lần. Chưa lưu receipt/replay HTTP theo idempotency key. | PASS |

## Kết luận và hạn chế

- **Flowable phù hợp làm ứng viên MVP** cho state transition, task/candidate, definition version pinning và engine history. Tenant ID giúp định danh và lọc. JinFlow chịu trách nhiệm xác thực actor, membership, chức năng và quyền hồ sơ, trạng thái/biểu mẫu nghiệp vụ, audit, publish và thông báo. [Workflow Engine Adapter](../../ARCHITECTURE.md).
- Thay đổi cùng DataSource và transaction manager rollback nguyên tử trong thử nghiệm đồng bộ. Cần kiểm thêm command receipt, outbox, retry worker, API error mapping và các tình huống async/multi-node theo phạm vi triển khai. Listener, worker, quyền HTTP, RLS, file, hiệu năng, upgrade và restore đều **NOT RUN** trong Spike.
- Lượt đầu không khởi tạo được context. Flowable tạo bảng trong `public` trước Flyway khiến Flyway từ chối schema có bảng nhưng thiếu lịch sử migration. Fixture khai báo bean `processEngine` phụ thuộc `flywayInitializer`. Lượt cuối trên cluster trống đã migrate V1 thành công. Hai lượt sau trên cùng cluster kiểm tra khởi động lại. Thiết kế vận hành DDL production vẫn OPEN. [Vấn đề upstream về thứ tự startup](https://github.com/flowable/flowable-engine/issues/4213).
