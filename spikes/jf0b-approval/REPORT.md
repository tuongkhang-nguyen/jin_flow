# JF.0b · Spike phê duyệt nâng cao

**20/20 test case PASS trong ba lượt liên tiếp**, ngày 24/12/2026, với dữ liệu tổng hợp trên PostgreSQL 17.5 native. **Flowable OSS 8.0.0 đáp ứng được các tình huống phê duyệt đã thử**, với bốn quy tắc thiết kế ở phần kết luận. [Kết quả trích xuất](evidence/test-results.txt)

## Phạm vi và cách chạy lại

Project test-only độc lập, không dùng chung mã với `apps/backend`. Mô hình có ba bước: quản lý, tài chính duyệt song song, giám đốc duyệt khi số tiền từ 10.000.000. Dependency và phiên bản khai báo giống [Spike JF.0](../jf0-flowable/REPORT.md). Phiên này chưa rà lại OSV và giấy phép.

Môi trường đã chạy là Windows 11, Oracle Java 21.0.8, Maven 3.9.11 và một cluster PostgreSQL tạm, dùng SCRAM và bind `127.0.0.1:55433`. Cluster đã được tắt và xóa sau khi chạy. Baseline dự án là PostgreSQL 17.12, chưa được dùng trong Spike này. Compose đi kèm **NOT RUN**.

Cần JDK 21, Maven và một database trống `jf0b_approval` thuộc user `jf0b_spike`. Đặt mật khẩu qua `JF0B_DB_PASSWORD`. Có thể đổi cổng bằng `JF0B_JDBC_URL`. Từ `spikes/jf0b-approval`, chạy `mvn -B -ntp test`.

## Kết quả

| Test | Tình huống | Kết quả quan sát |
| --- | --- | --- |
| JF0B-01 | Rẽ nhánh theo số tiền | 9.999.999 bỏ qua giám đốc, đúng 10.000.000 phải qua giám đốc. |
| JF0B-02, 03 | Song song, cần tất cả hoặc chỉ một người | Đúng số người mới chuyển bước. Với chế độ một người, việc còn lại được đóng và không duyệt được nữa. |
| JF0B-04 | Một người từ chối | Kết thúc đơn ở cả hai chế độ. |
| JF0B-05, 06 | Trả về bước đã qua, gồm vào và ra khỏi bước song song | Các bước sau được duyệt lại từ đầu, phiếu đồng ý cũ không tính cho vòng mới và lịch sử còn nguyên. Chạy được bằng cả BPMN và API engine. |
| JF0B-07 | Đích trả không hợp lệ | Ứng dụng từ chối. API engine lại cho nhảy thẳng tới bước sau, bỏ qua người đang chờ duyệt. |
| JF0B-08 | Rút đơn | Chỉ người gửi rút được khi chưa có quyết định. Việc đang chờ được đóng. |
| JF0B-09 | Đổi người duyệt | Người cũ mất quyền, người mới duyệt được. Từ chối người gửi, người ngoài và người đã có việc ở cùng đơn. |
| JF0B-10, 11 | Tổ chức thay đổi khi đơn đang chạy | Bước đang chờ giữ người cũ, bước sau dùng tổ chức mới. Xem phát hiện 2. |
| JF0B-12 | Tự duyệt và thiếu người duyệt | Việc của chính người gửi chuyển lên quản lý cấp trên. Thiếu người ngay khi gửi thì không để lại đơn treo. Xem phát hiện 4. |
| JF0B-13 | Lỗi trước commit | Trả bước và rút đơn đều khôi phục cả engine, trạng thái và audit. |
| JF0B-14 | Có phiên bản quy trình mới | Đơn bị trả vẫn chạy trên phiên bản cũ. |
| JF0B-15 | Hai thao tác chồng nhau, có khóa dòng | Đúng ở cả bảy thứ tự đã thử, mỗi thứ tự 5 lần một lượt. |
| JF0B-16 | Hai thao tác chồng nhau, không khóa dòng | Dữ liệu vẫn nhất quán nhưng luôn có một thao tác lỗi. Xem phát hiện 1. |

## Phát hiện

1. **Chỉ dựa vào engine thì người dùng gặp lỗi không đáng có.** Khi hai người cùng duyệt song song, hai phiếu đều hợp lệ nhưng một phiếu luôn thất bại do optimistic lock. Khi rút và duyệt trùng lúc, engine thường trả lỗi khóa ngoại. Hai lượt chạy trước ba lượt chính thức còn ghi nhận deadlock. Khóa dòng của đơn trước khi xử lý làm cả hai phiếu thành công, và thao tác đến sau nhận lỗi nghiệp vụ rõ ràng.
2. **Engine tra lại danh sách người duyệt song song khi một người hoàn tất.** Ở mô hình ban đầu, test báo lỗi khi cả nhóm mất vai trò: người đang giữ việc không duyệt được. Đã sửa bằng bước chuẩn bị, lưu danh sách vào biến trước khi bước song song bắt đầu.
3. **Trả bước bằng API làm mất người thực hiện trong lịch sử engine.** Task của người trả có `completedBy` trống và chỉ ghi lý do `Change activity to step1`. Khi dùng nhánh BPMN, engine ghi đúng người trả.
4. **Thiếu người duyệt ở bước sau chặn người duyệt ở bước trước.** Quyết định của họ bị rollback dù không sai. Cách này an toàn dữ liệu nhưng chưa đáp ứng yêu cầu báo quản trị xử lý.

## Kết luận · PROPOSED

Owner duyệt kết luận này ngày 24/12/2026.

1. Mọi lệnh trên một đơn khóa dòng đơn đó trước, rồi đọc lại task và quyền sau khi có khóa.
2. Danh sách người duyệt của bước song song được chốt khi bước bắt đầu.
3. Trả bước dùng nhánh BPMN sinh từ mẫu quy trình khi publish. API chuyển bước không dùng cho người duyệt, và chỉ xem xét cho thao tác quản trị có kiểm tra riêng.
4. Khi bước sau thiếu người duyệt, quyết định hiện tại vẫn được lưu và đơn vào hàng chờ quản trị. Phần này **chưa được thử**, cần làm ở JF.4.

## Giới hạn

- Quyền quản trị khi đổi người duyệt được giả định sẵn. HTTP, membership, truy cập chéo tenant và RLS không thuộc Spike này.
- Ủy quyền, trả về người gửi để sửa nội dung, form cấu hình, thông báo và idempotency key **NOT RUN**. Trả về người gửi đã được thử ở Spike JF.0.
- Tranh chấp được thử trong một JVM, mỗi lần hai thao tác. Nhiều node, tải lớn và thời gian chờ khóa **NOT RUN**.
- Mô hình viết tay cho ba bước. Việc sinh BPMN từ mẫu cấu hình chưa được kiểm chứng.
