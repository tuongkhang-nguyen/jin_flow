# Requirement và discovery

Decision status: **APPROVED** đã được owner duyệt, **PROPOSED** đề xuất, **OPEN** cần quyết định hoặc thông tin, **DEFERRED** tạm hoãn. Discovery status: **ASSUMPTION** giả thuyết, **USER-VALIDATED** đã có bằng chứng từ người dùng, **OPEN** cần làm rõ. Ngày 2026-12-23, các giả thuyết dưới đây ở trạng thái ASSUMPTION. Kiểm thử người dùng là NOT RUN.

## APPROVED

- JinFlow phục vụ doanh nghiệp, ưu tiên workflow và đi theo từng module. JinZai là module đầu tiên. Local development, Workspace do Super Admin tạo, shared database, shared schema và khóa phân lập `tenant_id`. Tự đăng ký, billing và thanh toán nằm ngoài phạm vi.
- Hoạt động cốt lõi độc lập với AI. Security, privacy và tenant isolation được thiết kế từ nền móng. Định hướng UX đã duyệt nằm trong [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
- **Định hướng theo chỉ dẫn owner ngày 28/12/2026:** không dừng ở nhân sự. Doanh nghiệp tự do dùng JinFlow, áp dụng riêng cho từng nghiệp vụ và văn hóa của mình. [Nguyên tắc và thứ tự đề xuất](docs/plans/platform-direction.md).
- **Mục tiêu sản phẩm theo chỉ dẫn owner ngày 24/12/2026:** JinFlow là nền tảng workflow cùng nhóm với Intra-mart workflow, tối ưu nghiệp vụ gửi và duyệt đơn. Owner duyệt danh mục năng lực phê duyệt cùng ngày. Thiết kế dựa trên khái niệm phê duyệt phổ biến và nhu cầu người dùng, theo quy tắc tài liệu độc quyền và ngoại lệ ngày 28/12/2026 trong [AGENTS.md](AGENTS.md).

## MVP PROPOSED BASELINE

| Khu vực | Nhu cầu giả định | Acceptance criteria đề xuất |
| --- | --- | --- |
| Platform | Doanh nghiệp dùng Workspace riêng, tài khoản, phòng ban, quản lý và quyền chức năng/hồ sơ | Super Admin tạo Workspace có audit. Người dùng đăng nhập, chỉ thao tác trong membership đang hiệu lực. Tenant Admin quản lý tài khoản và phòng ban trong tenant. Quyền list, detail, action và lịch sử được kiểm tra bằng các vai trò và dữ liệu giao nhau. |
| Workflow | Nhân viên gửi đơn, một hoặc nhiều cấp duyệt, từ chối hoặc trả chỉnh sửa. Các loại đơn dùng chung một lõi | Đáp ứng các năng lực Đợt 1 và Đợt 2 trong [danh mục phê duyệt](#danh-mục-năng-lực-phê-duyệt--approved). Gửi sinh đúng task. Trả lại sinh lượt sửa cho người gửi. Gửi lại sinh task duyệt mới và giữ lịch sử cũ. Duyệt ở cấp cuối hoặc từ chối sẽ kết thúc đơn và đóng task. Các tình huống lặp, đua và rollback giữ nhất quán hồ sơ, task và audit. |
| Versioning | Doanh nghiệp cần cập nhật quy trình đang vận hành | Publish phiên bản bất biến cùng phiên bản biểu mẫu. Đơn mới dùng bản được chọn cho Workspace. Đơn đang chạy tiếp tục theo bản đã ghim. Actor, quyết định và thời điểm truy xuất được theo quyền. |
| Biểu mẫu | Người dùng cần form gọn để khai ngày nghỉ | Metadata phiên bản chọn trường được phép, kiểu dữ liệu và bắt buộc. Backend kiểm tra dữ liệu đầu/cuối và các quy tắc đã duyệt. Lưu dữ liệu vào JinZai. Ví dụ mô hình có ngày bắt đầu, ngày kết thúc và tùy chọn loại nghỉ khi Pilot đã chốt chính sách. |
| Workspace | Nhân viên muốn theo dõi đơn của mình và quản lý muốn thấy việc cần xử lý | Có tạo đơn, Đơn của tôi, Việc cần xử lý, chi tiết, tiến trình và thông báo nội bộ cơ bản. Gửi và duyệt chạy trên mobile. Duyệt tối đa hai thao tác từ chi tiết, gồm xác nhận và kiểm tra quyền. |
| Audit và privacy | HR cần trách nhiệm giải trình với dữ liệu tối thiểu | Lưu actor, hành động, đối tượng và thời điểm theo tenant. Thực hiện ma trận quyền, bảo toàn lịch sử cần lưu và xử lý yêu cầu dữ liệu theo chính sách được phê duyệt. |

Baseline đề xuất nghỉ phép làm loại đơn đầu tiên và một loại đơn thứ hai để kiểm chứng lõi dùng chung. Phương án một cấp trước đây được giữ làm cấu hình đơn giản nhất. Quy tắc nghỉ phép, người có quyền xác nhận và các điều kiện ngoại lệ chịu quyết định Pilot. Trình publish do người được ủy quyền vận hành, với BPMN và schema biểu mẫu có phiên bản. Workflow Runtime xử lý lệnh theo cấu hình xuất bản.

## Danh mục năng lực phê duyệt · APPROVED

Owner duyệt làm phạm vi sản phẩm ngày 24/12/2026. Nhu cầu người dùng trong bảng vẫn là **ASSUMPTION** cho đến khi có discovery. Đợt 1 là luồng nghỉ phép chạy trọn vẹn, Đợt 2 hoàn thiện lõi trước Pilot, Đợt 3 làm sau Pilot. Thứ tự phase nằm trong [ROADMAP.md](ROADMAP.md#thứ-tự-triển-khai).

| ID | Năng lực | Acceptance criteria đề xuất | Đợt |
| --- | --- | --- | --- |
| AP-01 | Duyệt tuần tự một hoặc nhiều cấp | Cấp sau chỉ nhận việc khi cấp trước duyệt. Đơn chỉ được duyệt khi cấp cuối đồng ý. | 1 |
| AP-02 | Tìm người duyệt theo quan hệ quản lý | Backend xác định người duyệt từ dữ liệu tổ chức cùng tenant. Không tìm được người hợp lệ thì báo lỗi rõ và không tạo đơn treo. | 1 |
| AP-03 | Từ chối và trả về người gửi | Người duyệt nhập lý do theo chính sách. Gửi lại tạo lượt duyệt mới và giữ nguyên lịch sử. | 1 |
| AP-04 | Rút đơn | Người gửi rút được trong điều kiện đã chốt ở OPEN-02. Task đang chờ được đóng và audit ghi lại. Khi rút và duyệt xảy ra đồng thời, chỉ một thao tác thành công. | 1 |
| AP-05 | Việc cần xử lý và tiến trình | Người duyệt thấy đúng việc của mình. Người gửi thấy đơn đang ở bước nào, chờ ai và các quyết định trước đó theo quyền. | 1 |
| AP-06 | Lưu nháp | Chỉ người tạo thấy bản nháp. Bản nháp chưa tạo task duyệt. | 2 |
| AP-07 | Tìm người duyệt theo phòng ban, chức vụ hoặc nhóm | Cùng một quy tắc trả đúng người theo phòng ban của từng người gửi. | 2 |
| AP-08 | Rẽ nhánh theo điều kiện | Tuyến duyệt đổi theo trường có kiểu, ví dụ số tiền hoặc số ngày. Backend tính điều kiện, có test tại giá trị biên. | 2 |
| AP-09 | Duyệt song song | Hỗ trợ tất cả đồng ý hoặc một người đồng ý. Khi đã đủ kết quả, task còn lại được đóng. Quy tắc từ chối theo OPEN-10. | 2 |
| AP-10 | Ủy quyền và duyệt thay | Có thời hạn và phạm vi. Audit ghi cả người thao tác và người được đại diện. Hết hạn hoặc thu hồi thì mất quyền ngay ở backend. | 2 |
| AP-11 | Trả về một bước đã qua | Chỉ chọn bước hợp lệ theo OPEN-08. Các bước sau đó được duyệt lại và lịch sử cũ còn nguyên. | 2 |
| AP-12 | Quản trị đơn bị kẹt | Người được cấp quyền đổi người duyệt với lý do bắt buộc và audit. Quyền này không tự cho phép quyết định thay. | 2 |
| AP-13 | Form và tuyến duyệt cấu hình từ mẫu | Tạo loại đơn mới bằng cấu hình và publish có phiên bản, không sửa mã lõi. Đơn đang chạy giữ phiên bản đã ghim. | 2 |
| AP-14 | Nhắc hạn và chuyển cấp khi quá hạn | Theo lịch làm việc đã chốt ở OPEN-04, không gửi trùng khi retry. Có từ JF.12c cho loại đơn tự cấu hình, chờ nghiệm thu. | 3 |
| AP-15 | Duyệt hàng loạt | Kiểm quyền từng đơn và trả kết quả riêng cho từng đơn. | 3 |
| AP-16 | Chuyển thông tin để biết, thêm người duyệt giữa chừng | Người nhận thông tin chỉ có quyền xem. Việc thêm người duyệt có quyền riêng và audit. Phần chuyển thông tin có từ JF.12c, chờ nghiệm thu. | 3 |

**Phép thử nền tảng:** loại đơn thứ hai chạy được mà không sửa mã lõi workflow. Ngày 25/12/2026 owner chọn đăng ký làm thêm giờ, thêm người duyệt theo số giờ, thay cho đề xuất đề nghị mua hàng. Đây chỉ là đơn phê duyệt. Tính lương làm thêm và module tài chính/mua sắm vẫn DEFERRED.

**Mục tiêu tối ưu:** người duyệt có đủ thông tin quyết định trên một màn hình, duyệt tối đa hai thao tác từ chi tiết, và người gửi luôn trả lời được đơn đang chờ ai. Đo bằng kịch bản trong [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

## OPEN và mức ưu tiên Pilot đề xuất

| ID | Quyết định cần xác nhận | Đề xuất ưu tiên |
| --- | --- | --- |
| OPEN-01 Ủy quyền | Đại diện được chọn thế nào, thời hạn, scope, quyền và audit actor/đại diện | **APPROVED 24/12/2026.** Ủy quyền có thời hạn, theo loại đơn, không cho ủy quyền tiếp, và không cho người đại diện duyệt đơn của chính mình. |
| OPEN-02 Rút đơn | Deadline, sau khi duyệt một cấp và lịch sử rút | **APPROVED 24/12/2026.** Cho rút khi chưa có quyết định nào. Hủy đơn đã duyệt là một yêu cầu riêng. Đơn bị trả về cũng được rút khi đang nằm ở người gửi. |
| OPEN-03 Tệp đính kèm | Loại, dung lượng, quyền, quét file, retention/xóa | Trì hoãn mặc định, rà soát mục đích, dữ liệu nhạy cảm và căn cứ trước khi đưa vào. |
| OPEN-04 Lịch làm việc | Lịch doanh nghiệp, lễ, ca làm và cách tính ngày | **APPROVED 25/12/2026.** Một lịch chung cho mỗi Workspace: ngày làm việc trong tuần, giờ làm, giờ nghỉ trưa và ngày lễ do Workspace nhập. Chưa có ca làm và lịch riêng từng người. |
| OPEN-05 Thông báo ngoài | Email/Zalo, preferences và trường có thể gửi ra ngoài | Trì hoãn nếu thông báo nội bộ đáp ứng. |
| OPEN-06 Nhập Excel | Quyền nhập, phòng ban/nhân viên, validation, trùng và lỗi | Trì hoãn nếu có thể onboard thủ công. Ngưỡng quy mô Pilot cần xác nhận. |
| OPEN-07 Chính sách nghỉ | Loại nghỉ, số dư, nửa ngày, vượt phép, các cấp duyệt và HR xác nhận | **APPROVED 25/12/2026.** Phép năm, không lương, chế độ khác. Trừ cuối tuần và lễ. Nghỉ theo giờ trong một ngày. Mức chung 12 ngày, sửa được từng người. Không cho gửi vượt phép. Không cần Nhân sự xác nhận. Không chuyển phép sang năm sau. Cho hủy đơn đã duyệt. Bổ sung cùng ngày: chỉ quản trị Workspace đổi cài đặt và danh sách thành viên, Nhân sự chỉ xem số ngày phép. Số cấp duyệt theo số ngày nghỉ, phép tính theo ngày vào làm và thâm niên, quy định có ngày áp dụng, hiện phép còn lại khi nghỉ việc. Giá trị thật của công ty, cách làm tròn và việc không chuyển phép cần Nhân sự và pháp chế xác nhận trước Pilot. |
| OPEN-08 Trả về bước đã qua | Ai được trả, trả về bước nào, các bước sau có duyệt lại không | **APPROVED 24/12/2026.** Chỉ trả về bước đã hoàn thành và duyệt lại toàn bộ bước sau. |
| OPEN-09 Thay đổi tổ chức khi đơn đang chạy | Giữ người duyệt cũ hay tính lại khi đổi quản lý, phòng ban hoặc nghỉ việc | **APPROVED 24/12/2026.** Xác định người duyệt lúc bước bắt đầu, giữ nguyên bước đang chờ và chuyển thủ công theo AP-12. Người mất membership mất quyền ngay. |
| OPEN-10 Duyệt song song | Một người từ chối thì kết thúc hay chờ đủ ý kiến, có cần tỷ lệ đồng ý không | **APPROVED 24/12/2026.** Một từ chối kết thúc bước, chưa hỗ trợ tỷ lệ. |
| OPEN-11 Người duyệt trùng hoặc thiếu | Người gửi là người duyệt, một người ở nhiều cấp, vị trí quản lý trống | **APPROVED 24/12/2026.** Cấm tự duyệt và chuyển lên quản lý cấp trên. Nếu không còn ai, báo quản trị xử lý. Một người xuất hiện ở nhiều cấp vẫn duyệt từng cấp để audit rõ ràng, xem lại sau Pilot. |

DEFERRED: các Designer kéo thả, rule phức tạp vượt quá điều kiện trong AP-08, full HRM và payroll, chấm công, hồ sơ HR đầy đủ, tài chính/mua sắm, AI Assistant/Agent, billing/subscription. Builder và tích hợp nâng cao thuộc roadmap sau MVP đề xuất.

## Kịch bản phỏng vấn

Với vòng phỏng vấn trước JF.5b, dùng [bộ tài liệu riêng](docs/discovery/jf5b-interview.md). Các câu dưới đây là khung chung.

Mời 3–5 người dùng non-IT, có đại diện nhân viên, quản lý và HR. Xin đồng ý của owner và từng người tham gia trước khi đặt lịch hoặc thu dữ liệu. Dùng tình huống tổng hợp, không yêu cầu màn hình hoặc dữ liệu nhân sự thật. Ghi vai trò, phản hồi đã ẩn danh, quan sát và đồng ý lưu, nếu được cấp.

1. Kể lại các bước của một yêu cầu nghỉ phép gần đây theo cách khái quát. Ai tạo, ai xử lý, và khi nào HR cần xác nhận?
2. Trường nào bắt buộc cho quyết định? Trường nào chỉ HR được xem? Tài liệu nào thực sự phải lưu và ai quản lý thời hạn lưu?
3. Khi đơn bị từ chối, trả sửa, cần rút, hoặc quản lý vắng mặt, ai làm gì tiếp theo? Đâu là trường hợp khó xử lý nhất?
4. Bước nào mất thời gian hoặc dễ nhầm nhất? Thiết bị dùng lúc gửi, duyệt và xem lịch sử?
5. Ai cần được báo về việc mới hoặc thay đổi trạng thái, lúc nào, qua kênh nào và với mức thông tin nào?
6. Ngoài nghỉ phép, loại đơn nào phải qua nhiều người duyệt nhất? Tuyến duyệt đổi theo điều gì, và công cụ đang dùng còn thiếu gì?

Dùng [wireframe và thước đo](DESIGN_SYSTEM.md) để kiểm thử. Chuyển từng giả thuyết sang USER-VALIDATED khi có biên bản quan sát được phép và ghi rõ vai trò, ngày, tác vụ, bằng chứng và ảnh hưởng tới requirement. Danh mục phê duyệt, việc cần xử lý làm điểm vào và thông báo nội bộ vẫn cần xác thực trong Pilot.
