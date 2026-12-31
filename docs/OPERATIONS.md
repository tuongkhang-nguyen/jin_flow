# Vận hành JinFlow

Áp dụng cho môi trường chạy thật. Nơi triển khai còn **OPEN**, nên tài liệu này chỉ gồm các bước chung cho Windows và Linux. Lệnh ghi theo PowerShell, thay đường dẫn theo máy chủ. Chạy trên máy phát triển thì xem [README](../README.md).

## Thành phần và quyền

| Thành phần | Yêu cầu |
| --- | --- |
| PostgreSQL 17 | Chỉ nhận kết nối SCRAM. Không mở ra ngoài máy chủ hoặc mạng nội bộ của ứng dụng |
| Backend | Java 21, một tiến trình, chỉ nghe trên loopback. Phiên đăng nhập và bộ đếm đăng nhập sai nằm trong bộ nhớ, nên chưa chạy nhiều tiến trình cùng lúc |
| Máy chủ web | Phục vụ bản build giao diện qua HTTPS và chuyển tiếp API. [nginx.conf](../apps/frontend/nginx.conf) là cấu hình mẫu về đường dẫn và header |

| Tài khoản database | Dùng cho | Quyền |
| --- | --- | --- |
| `jinflow_owner` | Lệnh `migrate` và khôi phục | Sở hữu cấu trúc |
| `jinflow_runtime` | Backend phục vụ người dùng | Đọc, ghi dữ liệu. Không đổi cấu trúc, không sửa hoặc xóa nhật ký và lịch sử duyệt |
| `jinflow_backup` | Sao lưu | Chỉ đọc |

Mật khẩu cấp cho từng tiến trình qua biến môi trường hoặc kho bí mật của máy chủ. Không ghi vào repository, tham số dòng lệnh hoặc log.

## Cài lần đầu

1. Quản trị PostgreSQL chạy [provision-production.psql](../infrastructure/postgresql/provision-production.psql) trong database `postgres`, rồi đặt mật khẩu cho ba tài khoản bằng `\password`. Script từ chối chạy khi JinFlow đã có.
2. Đặt `JINFLOW_DB_URL`, `JINFLOW_DB_USER=jinflow_owner`, `JINFLOW_DB_PASSWORD`, `JINFLOW_DB_RUNTIME_USER=jinflow_runtime` rồi chạy:

    ```powershell
    java -jar jinflow-backend-0.1.0-SNAPSHOT.jar migrate
    ```

3. Đổi sang `JINFLOW_DB_USER=jinflow_runtime` cùng mật khẩu của nó, đặt `JINFLOW_HTTP_PORT`, rồi chạy backend. Lần đầu đặt thêm `JINFLOW_BOOTSTRAP_ADMIN_EMAIL` và `JINFLOW_BOOTSTRAP_ADMIN_PASSWORD`, xóa hai biến này sau khi đăng nhập được.

    ```powershell
    java -jar jinflow-backend-0.1.0-SNAPSHOT.jar --spring.profiles.active=production
    ```

4. Máy chủ web **ghi đè** `X-Forwarded-For` bằng địa chỉ người dùng, không nối thêm vào giá trị người dùng gửi. Backend chỉ tin header này từ loopback. Nếu máy chủ web nằm ở máy khác, đặt `JINFLOW_TRUSTED_PROXIES` là biểu thức chính quy khớp địa chỉ của nó.
5. Kiểm `/actuator/health/readiness` trả 200, đăng nhập qua HTTPS, rồi tạo Workspace.

Không dùng profile `local` ở đây. Profile đó tắt cookie Secure và tự đổi cấu trúc database.

## Nâng cấp

1. Báo người dùng, sao lưu và chờ lệnh báo thành công.
2. Dừng backend cũ.
3. Chạy `migrate` của bản mới bằng `jinflow_owner`. Lệnh này nâng cả bảng ứng dụng và bảng Flowable, rồi cấp lại quyền. Mã thoát khác 0 thì dừng lại.
4. Chạy backend và giao diện của bản mới. Backend từ chối khởi động khi cấu trúc database không khớp.
5. Muốn quay lại bản cũ thì khôi phục bản sao lưu ở bước 1. Chưa có đường hạ cấp cấu trúc.

## Sao lưu

Mục tiêu owner chọn ngày 25/12/2026: mất tối đa một ngày dữ liệu. Chạy mỗi đêm bằng bộ lập lịch của máy chủ, giữ 14 bản gần nhất.

```powershell
$env:PGHOST = '127.0.0.1'; $env:PGPORT = '5432'; $env:PGDATABASE = 'jinflow'; $env:PGUSER = 'jinflow_backup'
$env:JINFLOW_PG_BIN = 'C:\PostgreSQL\17\bin'; $env:JINFLOW_BACKUP_DIR = 'E:\jinflow-backup'
node scripts/database.mjs backup
```

- Mật khẩu lấy từ `PGPASSFILE` hoặc `PGPASSWORD`.
- Sao lưu lỗi thì mã thoát khác 0 và các bản cũ được giữ nguyên. Bộ lập lịch cần báo cho người vận hành khi lỗi.
- Bản sao lưu chứa dữ liệu cá nhân và **chưa được mã hóa**. Thư mục cần giới hạn quyền đọc và nằm trên ổ có mã hóa. Phải có thêm một bản ở máy khác, vì bản trên cùng máy chủ mất theo máy chủ.

## Diễn tập khôi phục

```powershell
node scripts/database.mjs restore-check
```

Lệnh dựng một PostgreSQL tạm, chạy provision, khôi phục bản mới nhất, chạy `migrate`, khởi động backend bằng `jinflow_runtime`, kiểm quyền rồi xóa tất cả. Database đang dùng không bị chạm. Thêm đường dẫn file để thử một bản khác. Nên chạy sau mỗi lần nâng cấp và ít nhất mỗi tháng.

## Khôi phục thật

1. Dừng backend. Giữ nguyên database hỏng để điều tra, dùng máy chủ hoặc cluster PostgreSQL mới.
2. Chạy provision và đặt mật khẩu như cài lần đầu.
3. Khôi phục bằng `jinflow_owner`, rồi chạy `migrate` và backend.

    ```powershell
    pg_restore --exit-on-error --single-transaction --no-owner --no-acl -d jinflow jinflow-....dump
    ```

4. Trước khi mở lại, áp lại các yêu cầu xóa hoặc hạn chế dữ liệu đã nhận sau thời điểm sao lưu, theo [PRIVACY](PRIVACY.md).

## Theo dõi

- `/actuator/health/liveness` và `/actuator/health/readiness` cho công cụ giám sát.
- Backend ghi log JSON ra màn hình, máy chủ cần thu và giới hạn thời gian giữ. Dòng `ERROR` có `correlation_id`, trùng với header `X-Correlation-ID` của phản hồi, và vị trí lỗi trong mã. Nội dung lỗi không được ghi vì có thể chứa dữ liệu cá nhân.
- Dòng `Sign-in paused for one address` nghĩa là một địa chỉ có 50 lần đăng nhập sai trong 15 phút. Khởi động lại backend xóa bộ đếm và mọi phiên đăng nhập.

## Còn chờ quyết định

Nơi triển khai, cách cấp chứng chỉ HTTPS, cách chạy backend như dịch vụ, bộ lập lịch, nơi giữ bản sao thứ hai, công cụ giám sát và CI.
