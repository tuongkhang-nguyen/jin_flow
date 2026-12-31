# JinFlow

JinFlow là nền tảng workflow doanh nghiệp hướng tới nhân viên văn phòng, quản lý, HR và quản trị viên. Mục tiêu dài hạn là để doanh nghiệp cấu hình, xuất bản và vận hành quy trình qua giao diện. JinZai (人材) là module đầu tiên.

**Phase hiện tại · JF.R — Sẵn sàng vận hành, phần chung không phụ thuộc nơi triển khai, JF.10a — vai trò và quyền, JF.10b — Đơn của phòng tôi, JF.12a — sơ đồ tuyến duyệt, JF.12c — thời hạn và báo tin, JF.12d — bảng nhiều dòng, JF.12e — nhóm nghiệp vụ và mẫu, và JF.13 — trải nghiệm quản trị, phần 0 và A.** Cả tám chờ owner nghiệm thu. JinFlow local có đăng nhập, quản lý Workspace, thành viên, vai trò, phòng ban, chức vụ, quan hệ quản lý, ủy quyền, nhật ký, gửi và duyệt đơn nghỉ phép nhiều cấp, lưu nháp, duyệt thay, thông báo, loại đơn tự cấu hình, duyệt song song, trả về cấp đã duyệt, chính sách nghỉ và số ngày phép, cùng trang trạng thái và thư viện thành phần dành cho development. MVP đề xuất tập trung vào tạo, theo dõi và phê duyệt đơn nghỉ phép.

Backend dùng Java 21, Spring Boot, Spring Security, Maven, PostgreSQL, Flyway, JDBC và Flowable OSS. Frontend dùng React, TypeScript, Vite, Tailwind CSS, shadcn/ui và Lucide. Phiên bản hiện tại là baseline phát triển.

## Chạy full-stack trên Windows

Dùng Node.js 24 LTS từ 24.15, npm 11, Java 21, Maven Wrapper và hai cluster PostgreSQL native đã thiết lập ở JF.1a. Mở PowerShell tại repo. Sửa giá trị ví dụ bên dưới nếu hạ tầng local ở vị trí khác.

```powershell
$env:JINFLOW_LOCAL_HOME = 'D:\Vibe_coding\JinFlow-Local'
node scripts/jinflow.mjs check
node scripts/jinflow.mjs build
node scripts/jinflow.mjs start
```

Mở [JinFlow local](http://127.0.0.1:5174/). Khi artifact và dependencies còn phù hợp, chạy thẳng `start`. Để dừng, nhập `stop` và Enter ở terminal đang chạy, hoặc nhấn Ctrl+C. Script quản lý Java, Vite và cluster ứng dụng do chính lượt chạy tạo. Khi cổng bận, kiểm tra process hiện có trước khi thử lại.

- [Trang trạng thái hệ thống](http://127.0.0.1:5174/) hiển thị kết quả kết nối và readiness của JinFlow.
- [Thư viện giao diện](http://127.0.0.1:5174/dev/ui) dùng dữ liệu tổng hợp để xem token, form, bảng, trạng thái, overlay và màn hình duyệt đơn mẫu. Route có trong Vite development. Production chuyển `/dev/ui` về trang trạng thái.

Script đọc `credentials/application.dpapi` hoặc `credentials/test.dpapi` dưới Windows user đã tạo file. Nếu DPAPI không đọc được, nhập bằng `Read-Host -AsSecureString` và đặt `JINFLOW_DB_PASSWORD` cho app hoặc `JINFLOW_TEST_DB_PASSWORD` cho verifier. Với test password do terminal cấp, hãy khởi động test cluster riêng trước. Sau khi chạy, xóa biến password khỏi terminal. Hướng dẫn thủ công ở phần backend bên dưới.

### Tạo quản trị nền tảng đầu tiên

Lần đầu chạy JF.3a chưa có tài khoản nào. Đặt hai biến sau trong cùng terminal trước khi chạy `start`. Mật khẩu cần ít nhất 12 ký tự.

```powershell
$env:JINFLOW_BOOTSTRAP_ADMIN_EMAIL = 'ten@example.com'
$env:JINFLOW_BOOTSTRAP_ADMIN_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'Mat khau quan tri' -AsSecureString)).Password
node scripts/jinflow.mjs start
Remove-Item Env:JINFLOW_BOOTSTRAP_ADMIN_EMAIL, Env:JINFLOW_BOOTSTRAP_ADMIN_PASSWORD
```

Với Docker, điền hai biến cùng tên trong `infrastructure/.env`, chạy `up --build -d`, rồi xóa giá trị sau khi đăng nhập được. Backend bỏ qua hai biến này khi đã có quản trị nền tảng.

1. Đăng nhập tại `/login`, tạo Workspace và gửi liên kết mời cho quản trị đầu tiên.
2. Quản trị Workspace mở liên kết, đặt mật khẩu, rồi mời thành viên ở trang **Thành viên**.
3. Để thử nhiều vai trò trên một máy, mở mỗi liên kết trong một cửa sổ ẩn danh hoặc profile trình duyệt riêng.

### Tạo dữ liệu mẫu để thử

Khi JinFlow đang chạy, mở terminal khác tại repo:

```powershell
node scripts/demo-data.mjs
```

Script hỏi email và mật khẩu của quản trị nền tảng, rồi tạo Workspace **Công ty Thử nghiệm** với 10 người, 4 phòng ban, 4 chức vụ, 2 loại đơn và 4 đơn ở các trạng thái khác nhau. Bảng tài khoản và mật khẩu chung hiện ở cuối. Mật khẩu này công khai trong mã nguồn nên script chỉ chạy với 127.0.0.1. Muốn thử lại từ đầu, thêm `--again` để có Workspace mới với cùng tài khoản. JinFlow chưa xóa được Workspace, quản trị nền tảng có thể chọn **Tạm ngừng**.

### Thử gửi và duyệt đơn

1. Ở trang **Tổ chức**, phân công quản lý trực tiếp cho người gửi. Thiếu quản lý thì không gửi được đơn.
2. Người gửi mở **Đơn từ**, chọn **Tạo đơn**. Quản lý mở **Đơn từ** để duyệt, trả chỉnh sửa hoặc từ chối.
3. Quản trị Workspace đổi người duyệt và gỡ đơn thiếu người duyệt ở **Đơn từ → Quản trị đơn**.
4. Khi tạo đơn, chọn **Lưu nháp** để làm tiếp sau trong **Đơn của tôi**. Quản lý vào **Ủy quyền** để nhờ đồng nghiệp duyệt thay. Chuông trên đầu trang mở **Thông báo**.
5. Quản trị Workspace mở **Đơn từ → Loại đơn → Tạo loại đơn mới**, chọn mẫu **Đăng ký làm thêm giờ** hoặc một mẫu khác. Sửa ô ở tab **Form** và xem đơn thực tế bên phải, sửa người duyệt ở tab **Tuyến duyệt**, rồi mở **Kiểm tra và phát hành** và bấm **Phát hành**. Bấm **Lưu nháp** một lần thì từ đó trang tự lưu. Sau đó **Tạo đơn** cho chọn loại. Mẫu này cần hai cấp quản lý khi số giờ từ 4 trở lên. Dùng dữ liệu tổng hợp khi thử.
6. Ở một bước của tuyến duyệt, chọn **Thêm người duyệt cùng lúc** rồi chọn cần tất cả hay chỉ một người đồng ý. Khi đơn tới cấp 2 trở lên, người duyệt chọn **Trả lại** để trả cho người gửi hoặc về một cấp đã duyệt.
7. Để thử rẽ nhánh, chọn mẫu **Đề nghị mua hàng** ở **Tạo loại đơn mới**, rồi mở tab **Tuyến duyệt**. Mẫu có bảng mặt hàng, tổng tiền quyết định nhánh. Bấm một thẻ trong sơ đồ để sửa, bấm **+** để thêm bước hoặc nhánh. Ở mục **Chạy thử**, chọn một nhân viên, nhập vài mặt hàng rồi bấm **Chạy thử** để xem đơn sẽ đi qua ai.
8. Để thử thời hạn, bấm một bước trong sơ đồ rồi chọn **Đặt thời hạn cho bước này**. Đặt 1 giờ, xóa ô nhắc và chọn chuyển cho quản lý để thấy đơn đổi người khi quá hạn. Hạn chỉ chạy trong giờ làm việc và JinFlow phải đang mở. Bấm **+** và chọn **Báo cho người khác biết** để thêm người chỉ xem. Họ thấy đơn ở **Đơn từ → Để biết**.
9. Quản trị Workspace mở **Đơn từ → Chính sách nghỉ** để đặt số ngày phép, thâm niên, số cấp duyệt và giờ làm việc theo ngày áp dụng, nhập loại nghỉ, ngày lễ, ngày vào làm và ngày làm cuối của từng người. Vai trò Nhân sự chỉ xem số ngày phép từng người. Danh sách ngày lễ ban đầu để trống. Người gửi chọn loại nghỉ, nghỉ cả ngày hoặc vài giờ, và thấy số ngày trước khi gửi. Đơn nghỉ đã duyệt có nút **Yêu cầu hủy đơn**.

### Sao lưu và thử khôi phục

```powershell
node scripts/jinflow.mjs backup
node scripts/jinflow.mjs restore-check
```

`backup` chạy được khi JinFlow đang mở, lưu vào `JINFLOW_LOCAL_HOME\backups\daily` và giữ 14 bản. `restore-check` cần file JAR của `build`, chạy trên database tạm và xóa khi xong. Cách chạy thật nằm ở [OPERATIONS](docs/OPERATIONS.md).

### Chạy riêng và kiểm tra

- PostgreSQL và backend chạy theo hướng dẫn bên dưới. Với frontend, mở terminal khác tại `apps/frontend`, chạy `npm.cmd ci` rồi `npm.cmd run dev`. Dừng từng tiến trình foreground bằng Ctrl+C. Dừng PostgreSQL bằng `pg_ctl stop` đúng data directory.
- Từ repo, chạy `node scripts/jinflow.mjs verify` khi stack đã dừng. Lệnh chạy Maven `-P integration clean verify` với test cluster riêng và npm ci, format, lint, Vitest, typecheck, build. Khi đã cài frontend dependencies, có thể chạy riêng `npm.cmd test`, `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run format:check` hoặc `npm.cmd run build`.
- Vite dùng backend mặc định `http://127.0.0.1:8081`. Đổi bằng biến process `JINFLOW_BACKEND_TARGET` nếu cần. Biến này chỉ nhận HTTP loopback origin và không được đưa vào bundle trình duyệt. [Bằng chứng kiểm chứng](docs/jf1b-evidence.md)

### Checklist nghiệm thu trên trình duyệt

1. Dùng Edge DevTools Responsive để xem cả hai trang ở 360, 390, 768, 1024, 1280 và 1440 px. Kiểm tra menu dưới trên điện thoại, sidebar trên tablet/desktop, vị trí mục đang mở và cuộn ngang trong bảng.
2. Dùng Tab để tới **Chuyển đến nội dung**, Enter để chuyển focus, phím mũi tên để chọn tab và Escape để đóng hộp thoại. Xác nhận focus trở về nút mở. Tăng cỡ chữ hoặc zoom lên 200%.
3. Trong thư viện, gửi form rỗng, thử đổi mật độ và phân trang bảng, xem trạng thái đang tải/trống/lỗi, mở xác nhận và kiểm tra thông báo. Đối chiếu các lựa chọn màu, cỡ chữ, mật độ, kích thước Shell và mobile với [đề xuất Design System](DESIGN_SYSTEM.md).
4. Chạy kiểm tra trạng thái và khôi phục bên dưới. Ghi quyết định nghiệm thu JF.2 và mục visual được duyệt hoặc cần điều chỉnh. Xem [checklist và bằng chứng](PROGRESS.md).

### Kiểm tra trạng thái và khôi phục

1. Mở website và xác nhận **Hệ thống sẵn sàng**. Tab tới nút **Kiểm tra lại** và thử ở viewport 360 px.
2. Với ba dịch vụ chạy riêng theo hướng dẫn thủ công, dừng Java của JinFlow, giữ Vite và PostgreSQL. Bấm kiểm tra lại, xác nhận **Không kết nối được hệ thống**. Khởi động Java và bấm **Thử lại** để xác nhận trạng thái sẵn sàng.
3. Giữ Java và Vite chạy, dừng đúng cluster application nếu không có hoạt động khác. Bấm kiểm tra lại, đợi readiness và xác nhận **Hệ thống chưa sẵn sàng**. Khởi động PostgreSQL và bấm **Thử lại**. Kiểm tra liveness HTTP 200 trong khi database dừng.
4. Dừng Java và Vite, rồi dừng PostgreSQL đúng data directory. Giữ dữ liệu để tái sử dụng.

### Docker dev và CI

Trên môi trường có Docker được phép, cấp hai mật khẩu development riêng qua biến process theo [mẫu cấu hình](infrastructure/.env.example). Chạy `docker compose -f infrastructure/compose.dev.yaml config --quiet`, sau đó `docker compose -f infrastructure/compose.dev.yaml up --build`. Dừng bằng `docker compose -f infrastructure/compose.dev.yaml down` để giữ volume. Compose chỉ publish frontend lên loopback và dùng named volume riêng. Docker build/runtime **PASS** trên máy cá nhân ngày 24/12/2026, **NOT RUN** trên máy công ty. [Kết quả](PROGRESS.md#2026-12-24--docker-dev-trên-máy-cá-nhân). Lệnh `node scripts/jinflow.mjs verify` dùng độc lập với CI provider. CI runner **NOT RUN**.

## Chạy backend trên Windows

Chạy từ thư mục gốc repository bằng PowerShell. Cần Java 21, PostgreSQL 17 portable, Maven Wrapper hoặc Maven portable 3.9.16 và quyền đọc/ghi thư mục local. Lần tải dependency đầu cần Maven Central được công ty cho phép. Dùng thư mục ổn định ngoài repo, ví dụ `D:\JinFlow-Local`. Trên máy hiện tại hai cluster đã được tạo. Nếu chuyển máy, xem phần khởi tạo mới bên dưới.

```powershell
$env:JINFLOW_LOCAL_HOME = 'D:\Vibe_coding\JinFlow-Local'
$env:JAVA_HOME = Join-Path $env:JINFLOW_LOCAL_HOME 'tools/jdk21.0.13_1'
$env:MAVEN_USER_HOME = Join-Path $env:JINFLOW_LOCAL_HOME 'maven-home'
$pg = Join-Path $env:JINFLOW_LOCAL_HOME 'tools/postgresql/bin'
$appData = Join-Path $env:JINFLOW_LOCAL_HOME 'data/application'
$testData = Join-Path $env:JINFLOW_LOCAL_HOME 'data/test'
$localLogs = Join-Path $env:JINFLOW_LOCAL_HOME 'logs'
New-Item -ItemType Directory -Force -Path $localLogs,$env:MAVEN_USER_HOME | Out-Null

& "$env:JAVA_HOME/bin/java.exe" -version
& "$pg/postgres.exe" --version
& '.\apps\backend\mvnw.cmd' -v
```

Maven Wrapper pin 3.9.16 và xác minh SHA-256 của bản phân phối. Nếu môi trường chặn Wrapper, gọi `tools/apache-maven-3.9.16/bin/mvn.cmd` từ bản Maven portable hợp lệ với cùng các đối số. Giữ nguyên các chính sách của máy.

### Khởi động database và backend

Các cổng mẫu là giao diện 5174, backend 8081, PostgreSQL application 55441 và PostgreSQL test 55442. Kiểm tra cổng trước bằng `Get-NetTCPConnection -State Listen` hoặc `netstat -ano -p TCP`. Nếu đã có PostgreSQL JinFlow chạy, dùng `pg_ctl status -D <đường-dẫn>` để xác nhận.

```powershell
& "$pg/pg_ctl.exe" start -D $appData -l (Join-Path $localLogs 'application-postgres.log') -o '-h 127.0.0.1 -p 55441' -w -t 30
```

Kiểm tra `$LASTEXITCODE` bằng 0 trước khi chạy backend. Cấp mật khẩu qua một trong hai cách sau. Nếu dùng credential đã tạo trên máy hiện tại, nạp file DPAPI ngoài repo dưới đúng Windows user.

```powershell
$stored = Join-Path $env:JINFLOW_LOCAL_HOME 'credentials/application.dpapi'
$secret = ConvertTo-SecureString ((Get-Content -Raw -LiteralPath $stored).Trim())
# Trên máy tự khởi tạo, thay hai dòng trên bằng:
# $secret = Read-Host 'Mat khau jinflow_app' -AsSecureString

$env:JINFLOW_DB_URL = 'jdbc:postgresql://127.0.0.1:55441/jinflow'
$env:JINFLOW_DB_USER = 'jinflow_app'
$env:JINFLOW_HTTP_PORT = '8081'
$env:JINFLOW_DB_PASSWORD = [Net.NetworkCredential]::new('', $secret).Password
$repoCache = "-Dmaven.repo.local=$env:JINFLOW_LOCAL_HOME/maven-repository"
Push-Location 'apps/backend'
try {
    & .\mvnw.cmd -C -B -ntp $repoCache package
    if ($LASTEXITCODE -ne 0) { throw 'Backend build failed' }
    & "$env:JAVA_HOME/bin/java.exe" -jar 'target/jinflow-backend-0.1.0-SNAPSHOT.jar' --spring.profiles.active=local
} finally {
    Pop-Location
    Remove-Item Env:JINFLOW_DB_PASSWORD -ErrorAction SilentlyContinue
}
```

Giữ backend chạy foreground. Từ terminal khác, kiểm tra trạng thái và OpenAPI. Backend mặc định cổng 8080 khi thiếu `JINFLOW_HTTP_PORT`. Đặt `JINFLOW_OPENAPI_ENABLED=false` để tắt tài liệu local. Dùng `Ctrl+C` tại terminal backend để dừng Java.

```powershell
curl.exe --fail --silent --show-error 'http://127.0.0.1:8081/api/status'
curl.exe --fail --silent --show-error 'http://127.0.0.1:8081/actuator/health/liveness'
curl.exe --fail --silent --show-error 'http://127.0.0.1:8081/actuator/health/readiness'
Invoke-RestMethod 'http://127.0.0.1:8081/v3/api-docs' | Select-Object openapi
```

Swagger UI local có tại `http://127.0.0.1:8081/swagger-ui.html`. Liveness phản ánh tiến trình ứng dụng. Readiness kiểm tra thêm database, trả 503 khi database không khả dụng. Các route ngoài allowlist trả 403.

### Chạy test và dừng PostgreSQL

`mvnw.cmd test` chạy unit tests. Integration tests dùng database và role `jinflow_test` trên cluster test riêng. Có thể dừng backend ứng dụng trước khi chạy lệnh `clean`, vì lệnh này thay jar trong `target`.

```powershell
& "$pg/pg_ctl.exe" start -D $testData -l (Join-Path $localLogs 'test-postgres.log') -o '-h 127.0.0.1 -p 55442' -w -t 30
if ($LASTEXITCODE -ne 0) { throw 'Test database startup failed' }
$stored = Join-Path $env:JINFLOW_LOCAL_HOME 'credentials/test.dpapi'
$secret = ConvertTo-SecureString ((Get-Content -Raw -LiteralPath $stored).Trim())
# Trên máy tự khởi tạo, thay hai dòng trên bằng:
# $secret = Read-Host 'Mat khau jinflow_test' -AsSecureString

$env:JINFLOW_TEST_DB_URL = 'jdbc:postgresql://127.0.0.1:55442/jinflow_test'
$env:JINFLOW_TEST_DB_USER = 'jinflow_test'
$env:JINFLOW_TEST_DB_PASSWORD = [Net.NetworkCredential]::new('', $secret).Password
$repoCache = "-Dmaven.repo.local=$env:JINFLOW_LOCAL_HOME/maven-repository"
Push-Location 'apps/backend'
try {
    & .\mvnw.cmd -C -B -ntp $repoCache -P integration clean verify
    if ($LASTEXITCODE -ne 0) { throw 'Backend verification failed' }
} finally {
    Pop-Location
    Remove-Item Env:JINFLOW_TEST_DB_PASSWORD -ErrorAction SilentlyContinue
    & "$pg/pg_ctl.exe" stop -D $testData -m fast -w -t 30
}
# Sau khi dừng Java, dừng cluster ứng dụng:
& "$pg/pg_ctl.exe" stop -D $appData -m fast -w -t 30
```

Maven ghi báo cáo vào `apps/backend/target/surefire-reports` và `apps/backend/target/failsafe-reports`. PostgreSQL binaries và hai cluster nằm ngoài `target`.

### Khởi tạo trên máy mới

Đặt bản Corretto 21 và PostgreSQL ZIP từ nguồn được phép tại `tools` của thư mục local. Giữ các file license và notice đi kèm phân phối. Các lệnh dưới đây tạo cluster tách biệt với SCRAM. `initdb -W` yêu cầu mật khẩu admin của từng cluster. Dùng hai mật khẩu riêng và lưu trong kho bí mật được công ty cho phép. Không đặt mật khẩu trong URL JDBC.

```powershell
if ((Test-Path -LiteralPath $appData) -or (Test-Path -LiteralPath $testData)) {
    throw 'Existing data directory. Inspect it before provisioning.'
}
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $appData) | Out-Null
& "$pg/initdb.exe" -D $appData -U jinflow_local_admin -A scram-sha-256 -W --encoding=UTF8 --locale=C
if ($LASTEXITCODE -ne 0) { throw 'Application initdb failed' }
& "$pg/initdb.exe" -D $testData -U jinflow_local_admin -A scram-sha-256 -W --encoding=UTF8 --locale=C
if ($LASTEXITCODE -ne 0) { throw 'Test initdb failed' }
```

Khởi động từng cluster bằng các lệnh `pg_ctl start` ở trên. Cấp database và role trên đúng cluster. File SQL từ chối database đã provision và tạo role đăng nhập ở trạng thái vô hiệu.

```powershell
& "$pg/psql.exe" -X -W -h 127.0.0.1 -p 55441 -U jinflow_local_admin -d postgres -v db_name=jinflow -v db_role=jinflow_app -f 'infrastructure/postgresql/provision-local.psql'
if ($LASTEXITCODE -ne 0) { throw 'Application database provisioning failed' }
& "$pg/psql.exe" -X -W -h 127.0.0.1 -p 55442 -U jinflow_local_admin -d postgres -v db_name=jinflow_test -v db_role=jinflow_test -f 'infrastructure/postgresql/provision-local.psql'
if ($LASTEXITCODE -ne 0) { throw 'Test database provisioning failed' }
```

Kết nối lại `psql -X -W -h 127.0.0.1 -p <port> -U jinflow_local_admin -d postgres` trên mỗi cluster. Nhập `\password jinflow_app` ở cổng 55441 hoặc `\password jinflow_test` ở cổng 55442 để psql hỏi và đổi mật khẩu. Sau khi lệnh thành công, chạy `ALTER ROLE jinflow_app LOGIN;` hoặc `ALTER ROLE jinflow_test LOGIN;` trên cluster tương ứng. Kết thúc bằng `\q`. Sử dụng mật khẩu role vừa đặt cho bước chạy backend hoặc tests.

### Xử lý sự cố thường gặp

- Nếu port bận, xác định PID và chủ process. Chọn cổng khác và cập nhật URL tương ứng nếu process thuộc ứng dụng khác.
- Nếu Flyway từ chối schema, kiểm tra URL, bản migration và `flyway_schema_history` trước khi sửa. Kiểm tra xem có kết nối nhầm database đã tồn tại bảng Flowable. Giữ database hiện có và dùng cluster mới riêng nếu cần tái lập cold start.
- Nếu lỗi xác thực, kiểm tra đúng cặp port/role, biến môi trường và file DPAPI của Windows user hiện tại. Giữ thông tin bí mật ngoài output và Git.
- Nếu trạng thái readiness là DOWN, kiểm tra `pg_ctl status`, kết nối role trên đúng port và log PostgreSQL local. Nếu tải Maven thất bại, kiểm tra đường tới repository đã được phép hoặc dùng cache/portable đã xác minh.

| Chủ đề | Tài liệu |
| --- | --- |
| MVP và kiểm chứng người dùng | [REQUIREMENTS.md](REQUIREMENTS.md) · [Wireframe và kịch bản](DESIGN_SYSTEM.md) |
| Kiến trúc và bảo mật | [ARCHITECTURE.md](ARCHITECTURE.md) · [Privacy checklist](docs/PRIVACY.md) |
| Tiến độ và nguồn | [PROGRESS.md](PROGRESS.md) · [ROADMAP.md](ROADMAP.md) · [RESEARCH_SOURCES.md](RESEARCH_SOURCES.md) |
| Kiểm chứng kỹ thuật | [Spike độc lập và hướng dẫn tái lập](spikes/jf0-flowable/REPORT.md) |
