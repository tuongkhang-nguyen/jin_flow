# Kiến trúc nền tảng JinFlow

**APPROVED** · Modular Monolith trong monorepo, REST/OpenAPI, Flowable OSS, PostgreSQL dùng chung database và schema, phân lập bằng `tenant_id`. Super Admin tạo Workspace, local development trước. Cơ chế triển khai dưới đây là **PROPOSED**. [ADR lưu trữ tenant](docs/adr/0001-shared-tenant-storage.md) · [Nguồn và bằng chứng](RESEARCH_SOURCES.md).

## Nền tảng đã triển khai tại JF.1a

Backend Maven ở `apps/backend`. Package `infrastructure.http` giữ controller trạng thái, security và xử lý lỗi, `infrastructure.database` cấu hình transaction manager, `workflow.engine` sở hữu tích hợp Flowable. `tenant` giữ kiểu dữ liệu context. Test ArchUnit kiểm tra chiều phụ thuộc vào Flowable, package tenant độc lập với Spring và các package cấp một không phụ thuộc vòng. `infrastructure/postgresql` giữ lệnh cấp quyền local. `spikes/jf0-flowable` vẫn là project Maven độc lập.

### Request và tenant

- Public allowlist là GET/HEAD cho `/api/status`, `/actuator/health/liveness` và `/actuator/health/readiness`. Liveness phản ánh vòng đời tiến trình. Readiness kiểm thêm database. Cả hai chỉ trả trường `status`. Route khác mặc định 403. GET Swagger UI và OpenAPI chỉ được phép khi profile local bật tài liệu. Origin liên site chưa được cấp quyền CORS.
- Correlation ID do server tạo, gửi qua `X-Correlation-ID` và thêm vào MDC theo request. Không dùng header do client tự gửi như ID có thẩm quyền. Lỗi MVC và security trả `application/problem+json` với mã lỗi và ID tương quan. Không trả chi tiết exception, cấu hình hoặc dữ liệu nội bộ.
- `TenantContext` là giá trị bất biến mang UUID. Use case tenant-scoped phải yêu cầu context ở đầu boundary qua `TenantContext.require(...)`, truyền tường minh vào các lời gọi tiếp theo. Sau khi resolver tồn tại, chỉ tạo context từ workspace và membership đã xác thực. Không có default tenant, ThreadLocal hay mapping từ header. Health và platform operation không gắn tenant.
- Theo quy ước cho phase có dữ liệu tenant, dùng `tenant_id NOT NULL`, unique và khóa ngoại ghép `(tenant_id, id)`, dẫn tenant predicate vào mọi thao tác. Dùng `snake_case` cho bảng/cột, `pk_<table>`, `fk_<table>_<parent>` và `uq_<table>_<columns>` cho tên constraint khi thêm bảng. RLS và quy tắc authorization thực thi tiếp ở JF.3 và các phase liên quan.

### Định danh và quyền JF.3a

**APPROVED:** tài khoản nội bộ và session cookie. Owner nghiệm thu JF.3a cùng các chi tiết dưới đây ngày 24/12/2026.

- **Module:** `workspace` giữ vòng đời Workspace, `identity` giữ tài khoản, session, membership và lời mời, `audit` ghi nhật ký, `platform` điều phối thao tác quản trị nền tảng, `shared` giữ kiểu lỗi và phân trang. Flyway V2 tạo sáu bảng. ArchUnit kiểm không có phụ thuộc vòng.
- **Tenant context:** `Memberships.resolve` là nơi duy nhất tạo `TenantContext` cho request, từ membership và Workspace đang hoạt động. ID trên URL chỉ là selector. Không phải thành viên, Workspace tạm ngừng và ID không tồn tại đều trả 404 như nhau. Thiếu vai trò trả 403.
- **Lệnh thay đổi quyền:** khóa dòng Workspace, đọc lại quyền người thao tác sau khi có khóa, rồi ghi thay đổi và audit trong cùng transaction. Workspace luôn còn ít nhất một quản trị.
- **Session:** giữ trong bộ nhớ của tiến trình, hết hạn sau 60 phút không dùng, cookie HttpOnly và SameSite=Strict, Secure trừ profile local/test. Mỗi request đọc lại tài khoản, nên đổi mật khẩu kết thúc các phiên khác ngay. Khởi động lại backend thì mọi người đăng nhập lại. Chạy nhiều node cần kho session chung.
- **CSRF:** mọi lệnh ghi, gồm đăng nhập, cần header `X-XSRF-TOKEN` khớp cookie. Ba endpoint kỹ thuật nằm ở security chain riêng, không dùng cookie.
- **Mật khẩu:** BCrypt cost 12, tối thiểu 12 ký tự và tối đa 72 byte. Sai 10 lần liên tiếp thì khóa 15 phút. Phản hồi giống nhau cho tài khoản không tồn tại, sai mật khẩu và đang khóa. Từ JF.R, một địa chỉ mạng sai 50 lần trong 15 phút thì bị chặn đăng nhập tới khi hết 15 phút, kể cả với mật khẩu đúng.
- **Liên kết một lần:** lời mời có hạn 7 ngày, đặt lại mật khẩu có hạn 24 giờ. Database chỉ giữ SHA-256 của mã. Mã nằm sau dấu `#` nên không vào log truy cập. Tài khoản đã có phải nhập đúng mật khẩu của mình mới tham gia thêm Workspace. Chưa có gửi email, nên email chưa được xác minh độc lập.
- **Quản trị nền tảng:** không đọc được dữ liệu Workspace khi không có membership, và chỉ mời được quản trị khi Workspace chưa có ai. Quyền đặt lại mật khẩu là đặc quyền mạnh vì người giữ liên kết có thể vào tài khoản. Thao tác bắt buộc có lý do và hiện trong nhật ký các Workspace của người đó.

### Tổ chức và ủy quyền JF.3b

**APPROVED** 25/12/2026 cùng JF.3b. OPEN-01, 09 và 11 đã duyệt là đầu vào.

- **Module:** `organization` phụ thuộc `identity`, không có chiều ngược lại. Flyway V3 thêm `department`, `job_position`, `assignment` và `delegation`, khóa ngoại ghép theo `tenant_id`.
- **Phân công theo ngày:** mỗi dòng có `valid_from` và áp dụng đến dòng kế tiếp của cùng người, nên các giai đoạn không chồng nhau. Chỉ thay đổi từ hôm nay trở đi, theo múi giờ Asia/Ho_Chi_Minh. Sửa cùng ngày thì dòng cũ được đánh dấu `replaced_at`, không bị xóa. Chỉ hủy được thay đổi chưa có hiệu lực.
- **Quan hệ quản lý:** từ chối vòng lặp ở mọi ngày, tính cả thay đổi đã lên lịch. `Assignments.resolveManager` bỏ qua quản lý đã bị thu hồi quyền và tìm lên cấp trên. Kết quả rỗng nghĩa là không còn ai, JF.4 đưa đơn vào hàng chờ quản trị.
- **Danh mục:** phòng ban và chức vụ được ngừng dùng thay vì xóa. Thao tác bị chặn khi còn người, còn thay đổi sắp áp dụng hoặc còn phòng ban con.
- **Ủy quyền:** người ủy quyền tự tạo cho việc của mình, theo một loại đơn, tối đa 366 ngày, không chồng nhau trong cùng loại và không ủy quyền tiếp. Người ủy quyền hoặc quản trị Workspace kết thúc được. Khi một bên bị thu hồi quyền, ủy quyền đóng trong cùng transaction và không tự mở lại. `Delegations.canActFor` là điểm kiểm tra cho JF.4. JF.4 phải tự chặn người nhận duyệt đơn của chính họ.
- **Quyền:** chỉ Quản trị Workspace xem và sửa tổ chức, đổi từ JF.7a. Trước đó Nhân sự cũng sửa được. Chỉ quản trị xem toàn bộ ủy quyền. Mọi thành viên đang hoạt động tìm được đồng nghiệp theo tên, từ hai ký tự, tối đa mười kết quả, chỉ gồm tên và phòng ban.

### Lõi duyệt và đơn nghỉ phép JF.4

**APPROVED 25/12/2026** cùng JF.4, phạm vi AP-01 đến AP-05. Phần đổi người duyệt, ủy quyền và quyền đọc được mở rộng ở [JF.5a](#vận-hành-đơn-hằng-ngày-jf5a).

- **Module:** `workflow` giữ lõi duyệt chung, `workflow.engine` là nơi duy nhất gọi Flowable, `jinzai` giữ ngày nghỉ và gọi lõi. Lõi không phụ thuộc `jinzai`. Flyway V4 thêm `approval_route`, `approval_request`, `approval_event` và `leave_request`.
- **Engine:** một BPMN dùng chung, từ [JF.5c](#duyệt-song-song-và-trả-về-cấp-đã-duyệt-jf5c) hỗ trợ nhiều người duyệt mỗi bước, deploy khi khởi động nếu nội dung đổi. Đơn đang chạy giữ phiên bản và số cấp lúc gửi. Engine chỉ giữ ID và biến định tuyến. Trạng thái đơn được đọc lại từ engine sau mỗi lệnh, cùng transaction với lịch sử và audit.
- **Lệnh:** khóa dòng đơn, đọc lại membership và đơn, rồi mới gọi engine. Client gửi kèm `version` đang xem. Lệnh cũ trả 409 `STALE`, lệnh lặp y hệt của cùng người được coi là thành công. Gửi đơn dùng mã do client tạo để không sinh đơn thứ hai.
- **Người duyệt:** cấp n là quản lý đang hoạt động thứ n phía trên người gửi, tính lúc bước bắt đầu. Quản trị chọn 1–3 cấp, mặc định một cấp. Từ JF.7a số cấp nằm trong quy định nghỉ và có thể tăng theo số ngày. Thiếu quản lý ở bất kỳ cấp nào thì không gửi được đơn.
- **Đơn kẹt:** khi giữa chừng không còn người duyệt hoặc người đang giữ đơn mất quyền, quản trị sửa tổ chức rồi yêu cầu tìm lại. Quản trị không chọn người, không xem ngày nghỉ và không duyệt thay.
- **Rút đơn:** khi lượt duyệt hiện tại chưa có quyết định, hoặc khi đơn đang nằm ở người gửi. Gửi lại mở lượt mới nên rút được cho tới khi cấp 1 quyết định.
- **Quyền đọc:** người gửi, người đang giữ đơn và người đã quyết định. Người khác nhận 404, kể cả Nhân sự và quản trị. Lý do trả hoặc từ chối chỉ nằm trong đơn, không vào nhật ký.
- **Ngày nghỉ:** tối đa 366 ngày và bắt đầu trong vòng 366 ngày quanh hôm nay để bắt lỗi nhập năm. Cho phép ngày đã qua. Chính sách nghỉ nằm ở [JF.7](#chính-sách-nghỉ-phép-jf7).
- **Ủy quyền:** có tác dụng từ JF.5a.

### Vận hành đơn hằng ngày JF.5a

Phạm vi AP-06, AP-10, AP-12 và thông báo nội bộ. Các chi tiết dưới đây là **APPROVED 25/12/2026** cùng JF.5a. Flyway V5 thêm `leave_draft`, `notification` và cột `related_id` ở lịch sử đơn và nhật ký.

- **Bản nháp:** thuộc `jinzai`, chỉ người tạo đọc được, không vào engine và không vào nhật ký. Lưu được khi mới có một ngày, tối đa 20 bản mỗi người. ID của bản nháp là mã gửi đơn, nên gửi lặp không tạo hai đơn và bản nháp mất trong cùng transaction. Thu hồi membership xóa luôn bản nháp. Hai tab cùng sửa một bản nháp thì lần lưu sau thắng.
- **Duyệt thay:** kiểm tra `Delegations.canActFor` sau khi có khóa đơn, theo ngày và loại đơn. Người nhận thấy cả đơn đang chờ từ trước. Người ủy quyền vẫn duyệt được, ai quyết định trước thì có hiệu lực. Không duyệt thay cho đơn của chính mình và không chuyển tiếp quyền. Lịch sử và nhật ký ghi người thao tác cùng người được đại diện. Hết hạn hoặc thu hồi thì mất quyền đọc, trừ đơn đã tự quyết định.
- **Đổi người duyệt:** Quản trị Workspace chọn một thành viên khác cho bước đang chờ, bắt buộc có lý do. Không chọn chính mình hoặc người gửi, và không đổi cho đơn của mình. Lý do hiện trong đơn, không vào nhật ký. Danh sách quản trị gồm mọi đơn đang chờ với số đơn, người gửi, cấp, người duyệt và thời điểm, không có ngày nghỉ.
- **Thông báo:** nằm trong `workflow`, ghi cùng transaction với lệnh và không có nội dung đơn. Mỗi lệnh thay toàn bộ thông báo của đơn đó, nên bảng chỉ phản ánh trạng thái hiện tại. Khi đọc, hệ thống lọc lại theo quyền lúc đó. Chưa dùng outbox vì chưa gửi ra ngoài.
- **Chuông:** đếm lại khi chuyển trang, quay lại cửa sổ hoặc xử lý đơn. Không hỏi máy chủ theo chu kỳ để phiên bỏ quên vẫn hết hạn.
- **Giới hạn:** ủy quyền tạo sau khi đơn tới thì đơn hiện trong Việc cần xử lý nhưng không có thông báo. Thu hồi quyền của người đang giữ đơn làm đơn lên đầu danh sách quản trị nhưng không tạo thông báo.

### Form và tuyến duyệt cấu hình JF.5b

Phạm vi AP-07, AP-08 và AP-13. Các chi tiết dưới đây là **APPROVED 25/12/2026** cùng JF.5b. Flyway V6 thêm `request_type`, `form_type`, `form_release`, `form_request`, `form_draft`, cột `department.head_id` và `approval_request.steps`.

- **Module:** `forms` giữ định nghĩa, bản phát hành, câu trả lời và bản nháp. `requests` ghép đơn mọi loại cho danh sách, chi tiết, quyết định và rút đơn. `organization` giữ danh mục loại đơn vì ủy quyền dùng nó. Nghỉ phép vẫn là loại có sẵn trong `jinzai`.
- **Không sinh BPMN:** điều kiện được tính lúc gửi, ra danh sách bước cụ thể lưu trong `approval_request.steps`. Quy trình tuần tự chung chạy theo số bước đó.
- **Phát hành:** bản soạn sửa tự do với `revision` chống ghi đè. Phát hành tạo một bản bất biến. Đơn giữ bản lúc gửi lần đầu, kể cả khi bị trả và gửi lại, và điều kiện được tính lại theo câu trả lời mới. Client gửi kèm số bản đang xem, bản đã cũ trả 409 `FORM_CHANGED`.
- **Ô:** chữ ngắn, đoạn văn dài, ngày, khoảng ngày, số có đơn vị, số tiền nguyên đồng, danh sách chọn. Tối đa 30 ô, 20 lựa chọn, 10 bước, 50 loại đơn mỗi Workspace. Máy chủ kiểm tra lại mọi câu trả lời.
- **Điều kiện:** từ một mức trở lên, gồm cả mức đó, với số, số tiền hoặc số ngày của khoảng ngày tính cả hai đầu. Hoặc thuộc các lựa chọn đã đánh dấu. Ô làm điều kiện phải bắt buộc nhập và phải có ít nhất một bước không điều kiện.
- **Trưởng phòng:** trưởng của phòng ban người gửi, không có thì lên phòng ban cấp trên. **Chức vụ:** người giữ chức vụ trong cùng phòng ban, rồi các phòng ban cấp trên, rồi toàn Workspace. Nhiều người ở nơi gần nhất thì coi như không xác định được, hệ thống không chọn ngẫu nhiên. Người gửi tự giữ vai trò đó thì chuyển cho quản lý của họ.
- **Thiếu người duyệt:** mọi bước áp dụng phải tìm được người lúc gửi. Trống giữa chừng thì vào hàng chờ của quản trị như JF.4.
- **Quyền:** chỉ Quản trị Workspace soạn, phát hành, ngừng dùng, đổi từ JF.7a. Nhật ký ghi tạo, phát hành, ngừng dùng và dùng lại, không ghi mỗi lần lưu. Quản trị và Nhân sự không đọc được đơn.
- **Ngừng dùng:** chặn đơn mới, đơn đang chạy vẫn tiếp tục và giữ tên loại đơn.
- **Giới hạn:** danh sách chỉ hiện loại, số đơn và ngày nghỉ, không hiện câu trả lời của loại tự cấu hình. Ngừng dùng một chức vụ không cảnh báo form đang dùng nó, đơn mới sẽ báo thiếu người duyệt. Chưa có bảng nhiều dòng, tệp đính kèm, công thức và xem lại các bản phát hành cũ.

### Rẽ nhánh, nhóm người duyệt và chạy thử JF.12a

Mở rộng JF.5b và JF.5c. Các chi tiết dưới đây là **PROPOSED**, chờ owner nghiệm thu cùng JF.12a. Không có migration, vì định nghĩa và tuyến duyệt là JSON và chỉ thêm khóa mới.

- **Nhánh:** một mục trong `steps` là bước duyệt hoặc điểm rẽ. Điểm rẽ có ít nhất hai nhánh, xét từ trên xuống, đơn đi vào **nhánh đầu tiên đúng điều kiện**. Nhánh cuối không có điều kiện và nhận mọi đơn còn lại. Sau các nhánh, tuyến nhập lại. Nhánh được phép không có bước nào nếu tuyến còn bước khác luôn chạy.
- **Tính lúc gửi:** `FormRules.plan` biến định nghĩa, câu trả lời và vị trí của người gửi thành danh sách bước. Flowable vẫn chỉ thấy tuyến tuần tự như JF.5b. Gửi lại thì tính lại.
- **Điều kiện của nhánh:** 1–5 điều kiện, cần tất cả hoặc bất kỳ. Số, số tiền và khoảng ngày so bằng từ, dưới hoặc trong khoảng gồm cả hai đầu. Lựa chọn, phòng ban và chức vụ của người gửi so bằng thuộc hoặc không thuộc. Phòng ban tính cả phòng ban con. Thiếu câu trả lời thì kết quả là chưa rõ, không đoán. Điều kiện trên từng bước của JF.5b giữ nguyên.
- **Giới hạn:** hai tầng rẽ, 60 thẻ, 10 bước trên một đường đi. Định nghĩa vượt giới hạn không lưu được.
- **Luôn có người duyệt:** phát hành bị từ chối khi có một bộ câu trả lời không dẫn tới bước nào.
- **Người duyệt mới:** `PERSON` là một người. `HEAD_OF` là trưởng của một phòng ban được chọn, không leo lên cấp trên. `GROUP` là mọi người trong một phòng ban, gồm phòng ban con, hoặc giữ một chức vụ, hoặc cả hai. Người gửi trùng người duyệt thì đơn chuyển cho quản lý của họ.
- **Nhóm:** đứng một mình trong bước, một người quyết định là xong. Mỗi người có một chỗ trong `approval_slot`, nên khóa và `version` của JF.5c chặn hai người cùng quyết định. Nhóm chốt lúc bước bắt đầu. Quá 30 người thì coi như không tìm được, để đơn không lan rộng.
- **Kiểm khi phát hành:** người, phòng ban, chức vụ được chọn phải đang dùng trong cùng Workspace. Ngừng dùng về sau không cảnh báo, đơn mới báo thiếu người duyệt.
- **Chạy thử:** `POST /form-types/simulation` nhận định nghĩa chưa lưu, một nhân viên và câu trả lời, dùng cùng mã với lúc gửi thật. Không ghi gì vào database. Cần cả `REQUEST_TYPE_MANAGE` và `ORGANIZATION_READ` vì kết quả cho biết ai phụ trách nhân viên đó.

### Thời hạn, chuyển cấp và người được báo JF.12c

AP-14 và phần "chuyển thông tin để biết" của AP-16. Các chi tiết dưới đây là **PROPOSED**, chờ owner nghiệm thu cùng JF.12c. Flyway V12 thêm `due_at`, `remind_at`, `overdue` cho `approval_slot`, cột `informs` cho `approval_request` và bảng `approval_viewer`.

- **Thời hạn:** đặt cho từng bước, tính từ lúc đơn tới người duyệt. Tối đa 200 giờ hoặc 60 ngày làm việc. Lịch lấy từ quy định nghỉ và danh mục ngày lễ, qua giao diện `WorkingTime` mà `jinzai` cài đặt, nên lõi duyệt không phụ thuộc nghỉ phép. Hạn được chốt khi bước bắt đầu, đổi lịch về sau không tính lại.
- **Mỗi người một hạn:** hạn nằm ở từng chỗ trong bước. Người nhận thay, do chuyển cấp hoặc do quản trị đổi, có hạn mới. Danh sách hiện hạn sớm nhất của bước.
- **Bộ quét:** `Deadlines` chạy trong backend mỗi phút, mỗi đơn một transaction, khóa bằng `for update skip locked`. Đơn đang có người xử lý để cho lượt sau. Nhiều backend cùng chạy không làm trùng. Trạng thái đã nhắc và đã quá hạn nằm trong database, nên khởi động lại không nhắc lại. Workspace bị tạm ngưng được bỏ qua. Tắt bằng `jinflow.deadlines.enabled=false`.
- **Quá hạn:** người duyệt được báo một lần và vẫn duyệt được. Nếu bước chọn chuyển cấp, quản lý gần nhất phía trên nhận thay, bỏ qua người gửi và người đã có trong bước. Người cũ mất quyền. Không còn ai phía trên thì đơn ở lại và người có `REQUEST_UNBLOCK` được báo. **Hệ thống không bao giờ tự quyết định.** Nhóm không chuyển cấp vì các thành viên có quản lý khác nhau.
- **Lịch sử:** sự kiện `ESCALATED` ghi người quá hạn và người nhận thay. Nhật ký ghi `REQUEST_ESCALATED`, không có người thực hiện.
- **Người được báo:** một mục `informs` trong `steps`, 1–5 chỗ, chọn như người duyệt và chọn được nhóm. Mục này không tính là bước duyệt. Khi các bước phía trước xong, người được tìm lúc đó vào `approval_viewer`, nhận một thông báo và đọc được đơn từ đó về sau, kể cả lượt sửa sau và khi đơn đã kết thúc. Không tìm được ai thì bỏ qua, không ai nhận thay và đơn không bị chặn.
- **Giới hạn:** loại đơn nghỉ phép có sẵn chưa có hạn. Nhắc việc chỉ nằm trong JinFlow. Chưa có thêm người duyệt giữa chừng của AP-16.

### Bảng nhiều dòng JF.12d

Các chi tiết dưới đây là **PROPOSED**, chờ owner nghiệm thu. Không có migration, vì định nghĩa và câu trả lời là JSON.

- **Định nghĩa:** ô kiểu `TABLE` có `columns`, tối đa 8 cột kiểu chữ ngắn, ngày, số, số tiền hoặc danh sách chọn. Cột có `factors` là tích của một cột số và một cột số tiền cùng dòng, làm tròn nửa đồng lên. `totalOf` là cột được cộng. Tối đa 3 bảng một form, 50 dòng một bảng.
- **Câu trả lời:** vẫn là chữ theo mã ô. Với bảng, đó là một danh sách JSON các dòng, mỗi dòng là chữ theo mã cột, lưu theo một cách viết duy nhất để nhận ra lệnh lặp và so sánh các lượt.
- **Máy chủ tính lại** thành tiền và tổng, không dùng số do trình duyệt gửi. Dòng trống bị bỏ. Thành tiền và tổng không quá 1.000 tỷ đồng.
- **Điều kiện** của bước và nhánh so tổng của bảng như một ô số. Bảng phải bắt buộc nhập và có cộng tổng.
- **Giới hạn kích thước:** một câu trả lời 100.000 ký tự, một bản nháp 200.000 ký tự.

### Nhóm nghiệp vụ, mẫu, ô hiện theo điều kiện và tên bước JF.12e

Các chi tiết dưới đây là **PROPOSED**, chờ owner nghiệm thu. Flyway V13 thêm `category` và `description` cho `request_type`.

- **Nhóm và mô tả** nằm trong định nghĩa nên theo bản phát hành. Lúc phát hành, chúng được chép sang `request_type` để danh sách loại đơn đọc mà không cần mở form. Tên nhóm là chữ tự do, không có bảng danh mục nhóm.
- **Mẫu** nằm ở frontend, chỉ là bản soạn điền sẵn. Mẫu chỉ dùng người duyệt theo sơ đồ tổ chức vì không biết trước người, phòng ban và chức vụ của Workspace. Backend không biết mẫu và kiểm bản phát hành như mọi loại đơn khác.
- **Ô hiện theo điều kiện:** `showWhen` trỏ tới một danh sách chọn trong cùng form và các giá trị làm ô hiện ra. Danh sách đó phải luôn được hỏi, nên không có chuỗi phụ thuộc. Máy chủ bỏ câu trả lời của ô đang ẩn và không đòi ô đó phải nhập. Ô có `showWhen` không quyết định được tuyến duyệt, để không đơn nào thiếu căn cứ chọn người duyệt.
- **Tên bước:** nằm ở `RouteStep.name` và được chốt cùng tuyến lúc gửi. Chi tiết đơn trả `stepNames` của lượt hiện tại. Sự kiện của lượt trước chỉ ghi số cấp, vì tuyến có thể đã khác.

### Trang soạn loại đơn JF.13a

Phần A của [JF.13](docs/plans/jf13-trai-nghiem-quan-tri.md), chờ owner nghiệm thu. Không migration, định dạng `FormDefinition` giữ nguyên.

- **Địa chỉ:** `types/{code}/{tab}` với bốn tab, `types/templates` cho thư viện mẫu, `types/new` cho bản chưa lưu. Router là data router (`createBrowserRouter`), để `useBlocker` hỏi được trước khi rời trang. Chuyển tab không mất bản đang soạn.
- **Một bản đang soạn:** `TypeBuilder.tsx` giữ bản soạn và lịch sử hoàn tác chung cho cả bốn tab. `FormTab`, `FlowEditor`, `PublishTab` chỉ nhận bản đó và báo thay đổi.
- **Xem trước:** `FormPreview` dùng `FormFields` của màn hình tạo đơn và `RequestAnswers` của trang chi tiết đơn, nên không có bản vẽ thứ hai để lệch.
- **Tự lưu:** `useTypeSaving` xếp hàng các lần gửi, mỗi lúc một lần, theo `revision`. Gặp `STALE` thì dừng hẳn và giữ chữ trên trang. Gửi mất câu trả lời thì gửi lại đúng bản đó trước. Đang phát hành hoặc đang hỏi rời trang thì chưa tự lưu.
- **Lựa chọn nhập nhiều dòng:** `optionLines.ts` giữ `id` của dòng không đổi chữ và dòng đổi chữ tại chỗ. Không chắc thì cấp `id` mới, vì gán nhầm `id` cũ làm sai câu trả lời đã lưu.
- **Tóm tắt thay đổi:** `typeChanges.ts` so bản đang soạn với bản đang dùng và viết thành câu. Dùng lại cho JF.12b.
- **Danh sách loại đơn:** `FormTypes` trả thêm `running`, `publishedAt`, `publishedBy`, cần quyền `REQUEST_TYPE_MANAGE`.

### Duyệt song song và trả về cấp đã duyệt JF.5c

Phạm vi AP-09 và AP-11. Các chi tiết dưới đây là **APPROVED 25/12/2026** cùng JF.5c. Flyway V7 thêm `approval_slot`, `approval_request.step_version`, `approval_event.based_on` và `target_level`, thay cho cột `approver_id` và `task_id` của đơn.

- **Một quy trình chung, không sinh BPMN:** `approval.bpmn20.xml` chạy mọi tuyến duyệt. Mỗi bước là một vòng qua user task nhiều người, danh sách người và chế độ được chốt bằng service task trước khi bước bắt đầu. Trả bước đi bằng nhánh BPMN, không dùng API chuyển bước. Tuyến duyệt tính lúc gửi và có thể đổi khi gửi lại, nên giữ tuyến trong dữ liệu đơn giản hơn sinh và quản lý một quy trình cho từng bản phát hành. Đây là điểm khác với quy tắc 3 của [Spike JF.0b](spikes/jf0b-approval/REPORT.md), quy tắc đó dự kiến sinh nhánh khi publish.
- **Song song:** một bước có tối đa năm người duyệt khác nhau, chọn `ALL` (tất cả đồng ý) hoặc `ANY` (một người là đủ). Một người từ chối hoặc trả đơn thì bước kết thúc ở cả hai chế độ. Nghỉ phép vẫn đi theo quản lý, mỗi cấp một người.
- **Phiên bản khi song song:** người duyệt được dùng mọi `version` kể từ lúc bước bắt đầu (`step_version`), nên hai phiếu gần như cùng lúc đều được tính. Rút đơn, đổi người và tìm lại người vẫn cần đúng phiên bản mới nhất. `based_on` ghi phiên bản client đã gửi để nhận ra lệnh lặp.
- **Một người giữ nhiều chỗ trong một bước** quyết định một lần cho tất cả. Người được nhiều người duyệt ủy quyền thì quyết định riêng cho từng người, lịch sử ghi từng tên.
- **Thiếu người:** `ALL` cần tìm đủ mọi người lúc gửi, `ANY` cần ít nhất một. Thiếu giữa chừng thì người có mặt vẫn duyệt được, sau đó đơn vào hàng chờ. Tìm lại chỉ điền chỗ trống. Quản trị đổi từng chỗ và không chọn người đã có trong bước đó.
- **Trả về cấp đã duyệt:** từ cấp 2, người duyệt chọn trả cho người gửi hoặc về một cấp trước, bắt buộc có lý do. Cấp đó và mọi cấp sau duyệt lại từ đầu, người duyệt được tìm lại theo tổ chức lúc đó. Lượt gửi và nội dung không đổi, lịch sử cũ giữ nguyên. Người gửi không rút được sau khi đã có quyết định trong lượt.
- **Thông báo:** trong cùng một bước, người còn việc giữ nguyên trạng thái đã đọc khi đồng nghiệp duyệt.
- **Đơn gửi trước JF.5c:** chạy tiếp trên quy trình tuần tự cũ, gồm cả trả về cấp trước. `ApprovalEngine` là nơi duy nhất phân biệt hai quy trình.
- **Giới hạn:** chưa có tỷ lệ đồng ý, nhóm, nhánh song song nhiều bước và thêm người giữa chừng. Lịch sử đổi người duyệt ghi người mới, không ghi thay cho ai.

### Chính sách nghỉ phép JF.7

Owner chọn chính sách ngày 25/12/2026, ghi ở OPEN-04 và OPEN-07 trong [REQUIREMENTS](REQUIREMENTS.md). Cách thực hiện dưới đây **APPROVED** 25/12/2026. Flyway V8 thêm `leave_policy`, `leave_entitlement`, `leave_usage`, `leave_cancellation` và các cột loại nghỉ, giờ, số ngày của `leave_request`, `leave_draft`.

- **Chính sách:** một tài liệu có phiên bản cho mỗi Workspace, tách thành danh mục và quy định theo ngày từ [JF.7a](#quyền-cài-đặt-và-quy-định-nghỉ-jf7a). Chưa lưu lần nào thì dùng mặc định trong `LeavePolicy`: thứ Hai đến thứ Sáu, 08:00–17:00, nghỉ trưa 12:00–13:00, 12 ngày, chưa có ngày lễ. Chỉ Quản trị Workspace được sửa. Loại nghỉ ngừng dùng được nhưng không xóa. Chỉ `ANNUAL` có số dư.
- **Tính ngày:** backend tính lúc xem trước và lúc gửi bằng cùng một hàm. Nghỉ theo giờ là phần của ngày làm việc, đã trừ giờ nghỉ trưa, làm tròn bốn chữ số. Số ngày được chốt khi gửi. Đổi chính sách hoặc thêm ngày lễ không tính lại đơn cũ. Khoảng thời gian không có giờ làm việc thì không gửi được.
- **Số dư:** được hưởng trừ đơn đã duyệt và đơn đang chờ. Đơn bị trả, từ chối hoặc rút không giữ ngày. Mỗi năm tính riêng, đơn qua năm mới trừ vào cả hai năm. Khóa theo từng người sau khóa của đơn, nên hai đơn gửi cùng lúc không vượt được số dư. Số dư luôn tính lại từ trạng thái đơn, không lưu tổng riêng. Hạ số ngày được hưởng có thể làm số còn lại âm.
- **Hủy đơn đã duyệt:** là một đơn nghỉ phép riêng có số mới, đi qua tuyến duyệt hiện tại của người gửi. Khi được duyệt thì đơn gốc hiện "Đã hủy" và ngày phép được trả lại. Trạng thái trong lõi duyệt của đơn gốc không đổi. Mỗi đơn chỉ có một yêu cầu hủy đang mở. Chỉ hủy toàn bộ, kể cả khi kỳ nghỉ đã qua, người duyệt quyết định.
- **Trùng ngày:** chỉ cảnh báo, không chặn.
- **Quyền xem:** loại nghỉ và số ngày có cùng người đọc với đơn. Nhân sự và quản trị thấy tổng số ngày đã duyệt và đang chờ của từng người, không thấy đơn. Nhật ký ghi đổi chính sách và số ngày được hưởng.
- **Đơn trước JF.7:** không có loại và số ngày, không trừ phép, vẫn duyệt và hủy được. Bị trả thì người gửi phải chọn loại khi gửi lại.
- **Phụ thuộc:** `jinzai` đọc trạng thái trong `approval_request` để tính số dư, lõi duyệt không biết về nghỉ phép.
- **Giới hạn:** không có ca làm, lịch riêng từng người và danh sách ngày lễ có sẵn. Quản trị sửa được cả số ngày phép của chính mình, nhật ký có ghi.

### Quyền cài đặt và quy định nghỉ JF.7a

Owner duyệt phạm vi ngày 25/12/2026. Cách thực hiện **APPROVED** cùng ngày. Flyway V9 thêm `leave_rules`, `leave_employment` và chuyển số cấp duyệt từ `approval_route` sang quy định nghỉ.

- **Quyền:** chỉ Quản trị Workspace xem và sửa thành viên, tổ chức, loại đơn và chính sách nghỉ. Nhân sự chỉ đọc số ngày phép từng người, gồm tên, ngày vào làm và ngày làm cuối. Mọi người vẫn tự ủy quyền và tìm đồng nghiệp theo tên. Backend kiểm tra, giao diện chỉ ẩn lối vào.
- **Danh mục và quy định:** loại nghỉ và ngày lễ áp dụng ngay cho đơn mới. Số ngày phép, thâm niên, cấp duyệt và lịch làm việc có ngày áp dụng, không đặt được ngày đã qua, hủy được khi chưa áp dụng. Bộ quy định đầu tiên cũng áp dụng cho các ngày trước đó. Cả hai phần dùng chung một `revision` chống ghi đè.
- **Ngày nào theo quy định ngày đó:** mỗi ngày trong kỳ nghỉ được tính bằng lịch làm việc đang áp dụng ngày đó. Số cấp duyệt theo quy định của ngày gửi. Mức phép năm theo hôm nay với năm nay, 01/01 với năm sau và 31/12 với năm trước.
- **Cấp duyệt theo số ngày:** từ một mức trở lên, gồm cả mức đó, thì dùng số cấp cao hơn. Gửi lại đơn bị trả thì tính lại số cấp theo số ngày mới. Yêu cầu hủy dùng số ngày của đơn gốc. Mỗi đơn xét riêng, nên tách một kỳ nghỉ thành nhiều đơn thì không tới mức này.
- **Phép được hưởng:** (mức năm + thâm niên) ÷ 12 × số tháng. Tháng được tính khi số ngày làm việc trong thời gian làm đạt ít nhất một nửa. Kết quả giữ hai chữ số, không làm tròn thành ngày chẵn. Thâm niên cộng cho cả năm có ngày tròn mốc. Không có ngày vào làm thì hưởng đủ năm. Số nhập riêng cho từng người được ưu tiên.
- **Nghỉ việc:** thu hồi quyền đặt ngày làm cuối là hôm nay nếu chưa nhập. Đơn bắt đầu sau ngày đó không còn trừ phép. Hộp thoại thu hồi và nhóm **Đã nghỉ việc** hiện số ngày còn lại, JinFlow không tính tiền. Tham gia lại thì ngày vào làm và ngày làm cuối bị xóa để nhập lại.
- **Mẫu công tác:** cấu hình bằng loại đơn JF.5b, không có mã riêng.

### Vận hành JF.R

**PROPOSED**, chờ review. Các bước thực hiện nằm ở [OPERATIONS](docs/OPERATIONS.md).

- **Ba tài khoản database:** `jinflow_owner` nâng cấp, `jinflow_runtime` phục vụ, `jinflow_backup` chỉ đọc. Runtime không đổi được cấu trúc, và chỉ thêm được vào `audit_event`, `approval_event`.
- **Nâng cấp là lệnh riêng:** cùng file JAR với tham số `migrate`, chạy Flyway, bảng Flowable rồi cấp quyền. Tham số sai bị từ chối trước khi kết nối database. Profile `production` chỉ kiểm tra, lệch cấu trúc thì không khởi động. Profile `local` vẫn tự nâng cấp.
- **Địa chỉ người dùng:** profile `production` chỉ tin `X-Forwarded-For` từ loopback hoặc `JINFLOW_TRUSTED_PROXIES`. Khi chạy local, mọi người dùng chung địa chỉ loopback nên cũng chung bộ đếm đăng nhập sai.
- **Khôi phục:** `restore-check` đi đúng các bước của máy chủ mới, nên một lần chạy kiểm cả provision, bản sao lưu, nâng cấp và quyền.
- **RLS:** đề xuất chưa bật cho Pilot. Pilot chỉ có một công ty, quyền theo Workspace đã kiểm ở backend và có test. Xem lại trước khi nhiều công ty dùng chung một database.

### Vai trò và quyền JF.10a

**PROPOSED**, chờ owner nghiệm thu. Flyway V10 thêm `workspace_role`, `workspace_role_permission`, `role_grant`, `invitation_role` và bỏ cột `roles` của `membership`, `invitation`. Phần này thay cách kiểm vai trò ở JF.3a và JF.7a, không đổi ai làm được gì.

- **Quyền** là danh sách cố định trong [Permission](apps/backend/src/main/java/vn/jinflow/backend/identity/Permission.java). Tên được lưu trong database nên không đổi tên. **Vai trò** thuộc Workspace và giữ một tập quyền. Quyền thực tế là hợp của mọi vai trò đang có, không có luật cấm.
- **Quản trị** (`TENANT_ADMIN`) luôn có mọi quyền quản trị, kể cả quyền thêm sau, trừ quyền xem đơn của người khác ở JF.10b, nên không có dòng trong `workspace_role_permission`. **Nhân sự** (`HR`) bắt đầu với `LEAVE_BALANCE_READ`. Workspace mới nhận hai vai trò này trong cùng transaction tạo Workspace.
- **Kiểm quyền:** use case gọi `WorkspaceActor.require(Permission)`. Ngoài module `identity` không được dùng `Role` hoặc nêu tên vai trò trong SQL, `ModuleBoundaryTest` kiểm điều này. Thiếu quyền trả 403, không phải thành viên trả 404 như trước.
- **Mời kèm vai trò** cần cả `MEMBER_MANAGE` và `ROLE_ASSIGN`. Kết thúc ủy quyền của người khác cần `ASSIGNMENT_MANAGE`. Thông báo đơn bị kẹt gửi cho người có `REQUEST_UNBLOCK`.
- **Thu hồi thành viên** xóa mọi phép gán. Workspace vẫn luôn còn ít nhất một người có vai trò Quản trị.

### Phạm vi dữ liệu và Đơn của phòng tôi JF.10b

**PROPOSED**, chờ owner nghiệm thu cùng Q3. Flyway V11 thêm cột `scope` cho `workspace_role_permission` và vai trò có sẵn **Trưởng phòng** (`DEPARTMENT_HEAD`). Mọi quyền đã có nhận phạm vi toàn Workspace, nên hành vi cũ giữ nguyên.

- **Phạm vi:** `TEAM` là người có quản lý trực tiếp là mình, `DEPARTMENT` là phòng ban đang thuộc, `DEPARTMENT_TREE` thêm mọi phòng ban con, `WORKSPACE` là toàn công ty. Có nhiều phạm vi thì cộng lại.
- **Quyền `REQUEST_SUMMARY_READ`** là quyền duy nhất dùng được phạm vi hẹp. Trưởng phòng bắt đầu với quyền này ở `DEPARTMENT_TREE`. Quản trị và Nhân sự không tự có, để giữ quy tắc RUNTIME.
- **Fail closed:** `WorkspaceActor.can` và `require` chỉ chấp nhận phạm vi toàn Workspace. Thao tác hỗ trợ phạm vi hẹp phải gọi `Reach.require` và đặt `Reach.condition` trong câu SQL của cả danh sách lẫn tổng số.
- **Tính theo phân công của hôm nay.** Phạm vi dựa vào phòng ban mà người đó được phân công, không dựa vào ô trưởng phòng của phòng ban. Trưởng phòng chưa được phân công vào phòng ban nào thì thấy danh sách trống. Người gửi chuyển phòng thì mọi đơn cũ đi theo sang phòng mới.
- **`GET /requests/overview`** trả người gửi, phòng ban, loại đơn, số đơn, trạng thái, lúc gửi, và ngày nghỉ của đơn nghỉ phép. Không trả lý do, câu trả lời, loại nghỉ, số ngày phép và người duyệt. Quyền mở một đơn không đổi, người ngoài luồng duyệt vẫn nhận 404.

### Database, Flowable và transaction

PostgreSQL native dùng hai cluster local trên loopback, SCRAM và một database cùng một role phi superuser trong mỗi cluster. Các module trong application database dùng cùng schema `public`. Flyway sở hữu application DDL, đặt tên versioned migration `V<version>__<description>.sql`. V1 thu hồi quyền schema khỏi PUBLIC. Role sở hữu database vẫn quản lý DDL local. Test bổ sung V9000 từ test resources trên cluster riêng. Hibernate tự tạo DDL và bảng nghiệp vụ chưa được dùng.

Flowable Spring Boot process starter chỉ khởi tạo embedded engine. Khai báo `processEngine` sau `flywayInitializer` và giữ các dependency có sẵn của bean. Flyway kiểm tra checksum và trạng thái migration ở mỗi lần khởi động. Cấu hình mặc định tắt tự tạo/cập nhật Flowable schema, local và test bật kiểm soát theo profile. Flowable REST starter, async executor và auto-deploy process definition không được sử dụng. BPMN smoke test chỉ nằm trong test resources.

`JdbcTransactionManager` và DataSource dùng chung cho JDBC và Flowable. Integration test hoàn thành task và ghi receipt cùng transaction, chủ động ném lỗi, xác minh cả hai rollback rồi chạy lại thành công. Boundary adapter dành cho phase Workflow Runtime, nơi API engine sẽ được bọc thành kiểu dữ liệu của JinFlow.

**OPEN.** Cấu hình hạ tầng deploy, baseline production và cross-tenant authorization ở HTTP. Local role có quyền DDL do database của chính nó thuộc phạm vi phát triển.

## Frontend và môi trường JF.1b

`apps/frontend` dùng React Router cho route gốc, feature `system-status` sở hữu luồng kiểm tra, còn `lib/api` xử lý JSON, timeout, hủy yêu cầu và metadata lỗi. UI tiếng Việt dùng Tailwind, nút shadcn/ui đã điều chỉnh và biểu tượng Lucide. i18n tập trung trong bảng thông điệp.

Vite bind `127.0.0.1:5174`, strictPort và proxy chính xác `/api/status`, `/actuator/health/liveness`, `/actuator/health/readiness` tới backend local. Frontend gọi đường dẫn tương đối, không xuất biến môi trường ứng dụng vào bundle. Readiness quyết định khả năng phục vụ. Proxy 502/504, lỗi mạng và timeout báo mất kết nối. Readiness 503 chỉ báo chưa sẵn sàng khi có payload hợp lệ. Backend giữ nguyên CORS và allowlist.

Compose dev tách mạng web và storage, dùng named volume riêng và publish frontend lên loopback. Nginx chuyển tiếp ba route kỹ thuật và danh sách API ứng dụng, khớp với proxy của Vite. Container backend dùng profile local với OpenAPI tắt. Docker build/runtime PASS trên máy cá nhân ngày 24/12/2026. CI runner là NOT RUN. CI provider, production hosting, role migration/runtime, DDL và upgrade/restore Flowable vẫn OPEN.

## Design System và Shell JF.2

`styles/main.css` định nghĩa token ngữ nghĩa dùng qua Tailwind. `components/ui` chứa primitive không phụ thuộc nghiệp vụ, `components/layout` dùng primitive cho `PageHeader`, `Section`, `Toolbar` và `Breadcrumb`. Feature phụ trách dữ liệu, thao tác và nội dung của mình. Thông điệp chung nằm trong `i18n/ui.ts`, còn Feature giữ bảng thông điệp đã có hoặc nội dung riêng của Demo.

`app/ApplicationShell.tsx` chứa header và vùng nội dung React Router. Sidebar desktop và thanh điều hướng mobile dùng cùng `app/navigation.ts`. Danh sách hiện có route `/` cho trạng thái và `/dev/ui` trong development. Shell có skip link và chuyển focus về nội dung khi đổi route. Đường dẫn `/` vẫn dùng luồng trạng thái JF.1b và các endpoint hiện có.

`App.tsx` đăng ký và tải Showcase động bên trong nhánh `import.meta.env.DEV`. Production loại module Showcase, thông điệp minh họa và route đăng ký của nó. URL ngoài tập route hoạt động chuyển về `/`. Demo không cần endpoint hoặc dữ liệu thật.

**OPEN.** Chủ đề mở rộng, thu gọn sidebar, điều hướng theo membership, phân quyền UI, Workspace switcher và cơ cấu mục nghiệp vụ cần quyết định trong các phase tương ứng. Palette và kích thước Shell đã được duyệt ngày 24/12/2026. [Design System](DESIGN_SYSTEM.md)

## Module và dữ liệu

Giao tiếp nội bộ qua interface theo lệnh/truy vấn và event có kiểu. Module sở hữu quyền ghi dữ liệu của mình. Use case cấp feature điều phối luồng cần nhiều module. Event có side effect chạy sau commit qua outbox nội bộ. Shared Infrastructure cung cấp primitives. Dependency đi từ feature đến interface của capability, tránh chiều ngược từ Workflow Runtime vào JinZai.

| Module | Sở hữu và trách nhiệm | Interface, quyền và transaction |
| --- | --- | --- |
| Tenant Management | Workspace, trạng thái và vòng đời | `createWorkspace`, `resolveActiveWorkspace`. Platform Super Admin tạo và audit trong cùng transaction. Hệ thống đọc trạng thái tenant khi xử lý request/job. |
| Identity & Access | Tài khoản, định danh theo tenant, membership và grants | `resolveMembership`, `authorize`. Tenant Admin quản lý grants trong workspace theo giới hạn. Thay đổi quyền và audit cùng transaction. Dùng Tenant Management để xác nhận trạng thái. |
| Organization | Phòng ban, thành viên và quan hệ quản lý | `resolveManager`, `listDepartments`. Query và sửa cùng tenant theo quyền Admin, với tham chiếu membership và constraints cùng tenant. |
| Audit | Nhật ký nghiệp vụ và đặc quyền, metadata chính sách lưu | `record`, `queryAuthorized`. Append tham gia transaction của lệnh. Query theo tenant và quyền hồ sơ/audit. Tách log vận hành. |
| Shared Infrastructure | Migration, connection pool, secrets config, storage primitives, dispatcher | Cung cấp hạ tầng cho các module, tránh logic nghiệp vụ. Worker claim outbox/job theo tenant và transaction riêng có retry. |
| Workflow Definition | Draft, release bất biến, cặp BPMN và form version, deployment mapping | `publish`, `resolveRelease`. Chỉ publisher có quyền. Validate mô hình trước, cập nhật release/mapping nguyên tử với deployment nếu cùng transaction. Runtime đọc bản đã publish. |
| Workflow Runtime | Mapping tenant/hồ sơ/instance, command receipt. Flowable giữ process execution, variables, task và engine history | `start`, `complete`, `readTimelineRefs`. Adapter nhận context đã được xác thực. Runtime tham gia transaction của gọi lệnh. Dùng Definition và cổng Flowable, không tham chiếu JinZai. |
| Task Management | Truy vấn inbox/task và DTO. Trạng thái task có thẩm quyền thuộc Flowable | `listWork`, `getWork`. Kiểm tra membership, assignment, quyền hồ sơ qua interface của use case và Workflow Runtime. Read projection nếu cần phải rebuild được. |
| Form Configuration | Schema biểu mẫu, phiên bản và quy tắc kiểu/trường hợp lệ | `validateSubmission`, `getFormVersion`. Publisher ghi phiên bản. Người dùng đọc qua quyền hồ sơ. Version bất biến sau publish. Dữ liệu điền form thuộc module nghiệp vụ. |
| Notification | Thông báo nội bộ, trạng thái đã đọc và delivery deduplication | `listMine`, `markRead`, consumer sự kiện. Chỉ người nhận trong tenant truy cập. Tạo/sử dụng outbox cùng luồng ghi nghiệp vụ. Dispatch/retry trong transaction riêng. |
| JinZai | Đơn nghỉ, dữ liệu ngày và lý do được phép, chính sách nghỉ và trạng thái nghiệp vụ | `submitLeave`, `reviewLeave`, `getMyLeave`. Actor và quyền hồ sơ do application use case xác minh. Cùng transaction với Runtime, Audit và outbox. Phụ thuộc Organization, Form, Workflow và Audit qua interface. |
| Extension sau MVP | No-code Builder, tích hợp, AI Gateway | Dùng API/trình publish ứng dụng có kiểm quyền. Mỗi extension chốt ownership trước khi bắt đầu, thêm theo nhu cầu. |

## Workflow Engine Adapter

JinFlow sở hữu định nghĩa xuất bản, schema version, quyền, dữ liệu hồ sơ, chính sách, audit và thông báo. Flowable là nguồn có thẩm quyền về tiến trình thực thi, bước đang chờ, định nghĩa đã deploy và lịch sử thực thi. JinZai là nguồn có thẩm quyền về trạng thái nghiệp vụ của đơn. Kết nối bằng `tenant_id`, `leave_id`, `process_instance_id`, `process_definition_id` và cặp phiên bản publish bất biến. BPMN chỉ giữ định danh nội bộ và dữ liệu routing tối thiểu.

Adapter bọc public `RepositoryService`, `RuntimeService`, `TaskService`, và `HistoryService`, rồi đổi sang DTO ứng dụng và lỗi domain. Start bằng định nghĩa đã được kiểm tenant và ghim theo release. Tắt fallback tenant mặc định cho operation multi-tenant. Lượt sửa và gửi lại là transition BPMN rõ ràng. Chỉ cho publish loại phần tử và expression đã phê duyệt. Kiểm tra ref, kích thước, schema XML, chặn script tùy ý, truy xuất mạng, extension không cho phép và quyền đọc ngoài hồ sơ. Việc nghiệm thu Builder và mô hình do người dùng tải lên thuộc giai đoạn sau.

Transaction đồng bộ dùng cùng DataSource/transaction manager cho Flowable, JinZai, audit, receipt và outbox. Phạm vi mỗi transaction là một lệnh. Thời gian chờ người duyệt nằm giữa các transaction. Chốt quyền cùng trạng thái thực thi trước chuyển. Sau rollback engine/business/audit trở lại trạng thái nhất quán. Worker thông báo chỉ nhìn outbox đã commit. Nếu phát hiện sai lệch, ghi nhận và điều tra bằng đối chiếu read-only qua adapter. Sửa dữ liệu theo quy trình đặc quyền có audit.

Đề xuất idempotency key theo tenant, actor và action token, lưu fingerprint và kết quả trong cùng transaction. Lặp cùng nội dung trả kết quả đã ghi. Key dùng lại với nội dung khác bị từ chối. Action trên task hết hiệu lực hoặc optimistic lock trả conflict và yêu cầu refresh. Unique `(tenant_id, task_id)` cho action cuối của một task và khóa nghiệp vụ theo tình huống. Kiểm thử riêng tranh chấp và retry toàn bộ request. Không đọc/ghi trực tiếp bảng nội bộ engine từ business module.

### Quy tắc từ Spike JF.0b · APPROVED

Mọi lệnh trên một đơn khóa dòng đơn đó trước, rồi đọc lại task và quyền trước khi gọi engine. Danh sách người duyệt của bước song song được chốt khi bước bắt đầu. Trả bước đi theo nhánh BPMN sinh lúc publish, không dùng API chuyển bước cho người duyệt. Thiếu người duyệt ở bước sau cần hàng chờ quản trị, phần này chưa được thử. [Bằng chứng và giới hạn](spikes/jf0b-approval/REPORT.md)

## Tenant isolation và security

- Xác thực danh tính, resolve Workspace theo selector, kiểm membership đang hoạt động từ server và xây `TenantContext` cho request. Tenant ID từ URL/body chỉ là selector. Mặc định từ chối. Dùng từ khóa người dùng nội bộ theo tenant cho engine. Tách Platform Super Admin và Tenant Admin. Quyền platform tạo workspace không mặc định đọc hồ sơ tenant. Luồng hỗ trợ đặc quyền, nếu được phê duyệt, cần time-bound, lý do và audit.
- List, detail, action, history, count, search và export đều dùng tenant predicate và kiểm quyền hồ sơ. Ràng buộc `NOT NULL`, index bắt đầu bằng `tenant_id`, unique và FK ghép `(tenant_id, id)` cho quan hệ tenant-scoped. Dùng mapping do ứng dụng đăng ký trước khi gọi Flowable. Truyền tenant vào query và xác minh đối tượng trước khi gọi API chỉ nhận ID. Ẩn REST engine khỏi phía người dùng.
- Cân nhắc RLS như lớp bổ sung cho bảng ứng dụng. Dùng transaction-local context đã xác minh, policy fail-closed `USING`/`WITH CHECK`, tài khoản runtime non-owner, không BYPASSRLS, role migration riêng. Thử pool reuse, rollback, job, truy vấn native, batch và restore. Giữ RLS trên bảng nội bộ Flowable ở trạng thái OPEN vì ảnh hưởng migration/query engine. [PostgreSQL RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html).
- Files nếu được duyệt dùng metadata và storage key tenant-scoped, ký URL ngắn sau kiểm quyền hồ sơ, kiểm scan và retention. Notification chọn người nhận theo membership và quy tắc hồ sơ, dùng payload tối thiểu. Jobs bắt buộc context system identity theo tenant, kiểm tenant và quyền/mục đích lại lúc chạy, idempotent theo tenant. Audit, export và backup có phân quyền riêng.
- Regression bắt buộc: request thiếu/sai tenant, thành viên nhiều Workspace, revoke membership, cùng role khác hồ sơ, IDs chéo tenant ở mọi đường truy cập, âm tính với Platform Super Admin, concurrent/stale/idempotent/retry, rollback/outbox, lịch sử, file, job và notification khi được đưa vào scope. Kiểm API với Spring Security và kịch bản migration/restore riêng. [Spike](spikes/jf0-flowable/REPORT.md) chỉ có fixture guard Java.

## Privacy, deployment và mở rộng

[Privacy checklist](docs/PRIVACY.md) chứa yêu cầu về căn cứ, luồng dữ liệu, lưu giữ và quyền của chủ thể. Đề xuất mã hóa theo cơ chế chuẩn, cấu hình secrets ngoài repo, tài khoản runtime và migration riêng, log tối thiểu và kiểm tra phục hồi backup. JF.1a chạy PostgreSQL native trên Windows. Docker Compose thuộc JF.1b. Container môi trường cao hơn, pin digest và quy trình rollout/rollback được chốt ở phase phù hợp.

AI DEFERRED. Tương lai dùng gateway model-agnostic có feature toggle, contract typed, tenant authorization, access tối thiểu, hạn mức, audit và human approval. Quyền publish, duyệt, ghi database và gửi dữ liệu nhân viên ra ngoài được khóa ở ứng dụng. Đường đi nghiệp vụ giữ nguyên khi tắt AI. Microservices, Kafka, Kubernetes, Elasticsearch và Redis chưa nằm trong phạm vi.
