# Tiến độ và nhật ký thay đổi

## 2026-12-28 · JF.13 phần 0 và A

**READY FOR OWNER REVIEW.** Owner duyệt [kế hoạch JF.13](docs/plans/jf13-trai-nghiem-quan-tri.md) cùng R1–R8 và mở JF.13, làm lần lượt 0 và A, B, C, D, E, dừng sau mỗi lượt. Việc này không nghiệm thu JF.R, JF.10a, JF.10b, JF.12a, JF.12c, JF.12d, JF.12e. Không migration, không đổi định dạng `FormDefinition`, không thêm dependency, chưa commit.

- **Phần 0:** rời trang soạn khi chưa lưu thì hỏi, với nút, breadcrumb, menu và nút Back (H3). Lưu lần đầu thì địa chỉ đổi sang bản vừa lưu (H4). Câu hướng dẫn chỉ đúng Chính sách nghỉ (H18). Đối chiếu mục 2 của kế hoạch: H1–H4 và H18 đều còn đúng với mã trước khi sửa.
- **Phần A:** trang soạn có bốn tab, mỗi tab một địa chỉ. Tab Form có danh sách ô bên trái và đơn thực tế bên phải, dựng bằng chính `FormFields`, với ba góc nhìn Người gửi, Người duyệt, Điện thoại. Tự lưu sau 2 giây ngừng gõ. Tab Kiểm tra và phát hành có việc cần sửa và tóm tắt thay đổi bằng lời. Trang Loại đơn có tìm, lọc, Đơn đang chạy, Phát hành gần nhất, Nhân bản. Thư viện mẫu có trang riêng. [Cách làm](ARCHITECTURE.md#trang-soạn-loại-đơn-jf13a)
- **Backend:** danh sách loại đơn trả thêm số đơn đang chạy, ngày và người phát hành gần nhất. Chỉ thêm truy vấn đọc.
- **Sửa trong lúc kiểm trên Edge:** mất focus sau lần lưu đầu, mất focus khi đóng hộp thoại mở từ menu **⋯**, dòng báo ô đang ẩn nằm ngoài tầm nhìn, tab đang mở nằm ngoài mép ở 360 px. Ba lỗi đầu có test FAIL trên mã cũ. Lỗi thứ tư chỉ kiểm trên Edge.

| Nghiệm thu | Kết quả |
| --- | --- |
| 0. Nút, breadcrumb, menu và Back đều hỏi | PASS. Edge và Vitest. Tải lại trang thì trình duyệt hỏi. |
| 0. F5 sau khi lưu nháp mở đúng bản vừa lưu | PASS. Edge và Vitest. |
| 0. Mỗi lỗi có test FAIL trên mã cũ | PASS. Sáu test FAIL trên mã cũ, đạt trên mã mới. |
| A1. Ở 1366×768 đổi tên ô, thấy trên đơn mà không cuộn | PASS trên Edge với mọi ô của cả 17 mẫu. Ô đang ẩn theo điều kiện thì tên mới hiện ở dòng báo đầu khung, kèm nút Hiện ô này. |
| A2. 17 mẫu, xem trước giống màn hình tạo đơn thật | PASS 17/17 trên Edge, 4 mẫu có bảng ngang ở cả hai nơi. Vitest so HTML của cả 17 mẫu. |
| A3. Sửa lựa chọn bằng nhiều dòng rồi phát hành, đơn cũ vẫn đúng | PASS trên Edge với backend thật. |
| A4. Hai tab cùng sửa | PASS trên Edge. Tab sau được báo, bản của tab trước còn nguyên, chữ đã gõ còn trên trang. |
| A5. Dùng toàn bộ bằng bàn phím | PASS trên Edge với một lượt đầy đủ: chọn mẫu, lưu, sửa, chuyển, nhân bản, xóa, menu cột, góc nhìn, sơ đồ, phát hành, hộp thoại, menu danh sách. Screen reader thật NOT RUN. |

| Kiểm tra | Kết quả |
| --- | --- |
| Frontend | PASS. 156 test, lint, typecheck, format, build. Build cảnh báo một tệp trên 500 kB. |
| Backend | PASS. `jinflow.mjs verify` trên bản sao source với database test, 52 unit và 112 tích hợp. Test mới kiểm số đếm, Workspace khác và người không có quyền. |
| Giao diện thật ở 360, 1366, 1440 px | PASS. Sáu màn hình, không cuộn ngang, không lỗi console. Đã so bố cục với bản mẫu. [Ảnh](docs/evidence/jf13a) |
| Chạy trên database của owner, Docker, CI | NOT RUN. |

**Khác hoặc thêm so với kế hoạch**

- Chưa làm kéo thả, nên không hiện tay nắm. Dùng nút Lên và Xuống.
- Dán lựa chọn mới mà không chắc dòng nào là dòng cũ thì cấp mã mới. Gán nhầm mã cũ sẽ làm sai câu trả lời của đơn đã gửi. Dòng vừa đổi chỗ vừa đổi chữ thuộc trường hợp này.
- Nút Lưu nháp chỉ có tới lần lưu đầu, sau đó trang tự lưu.
- Nút Phát hành tắt khi còn việc cần sửa hoặc không có gì thay đổi.
- Trình duyệt hãm đồng hồ của tab nằm ở nền, nên tự lưu có thể chậm hơn 2 giây khi chuyển sang tab khác. Chữ vẫn còn trên trang.
- Tên đang dùng của một loại đơn chỉ được nhả khi phát hành bản đổi tên. Hành vi này có từ trước.

## 2026-12-28 · Dữ liệu mẫu để kiểm thử thủ công

Owner yêu cầu một bộ dữ liệu nhỏ từ Workspace tới nhân sự, vai trò và phòng ban. `scripts/demo-data.mjs` tạo dữ liệu qua API của ứng dụng đang chạy, [cách dùng](README.md#tạo-dữ-liệu-mẫu-để-thử). PASS trên backend và database tạm: tạo mới, chặn chạy lặp, tạo thêm với `--again`, từng người thấy đúng việc và phạm vi của mình, đơn 60 triệu đi hết ba cấp. Chưa chạy trên database của owner vì cần mật khẩu quản trị nền tảng.

## 2026-12-28 · JF.12d và JF.12e

**READY FOR OWNER REVIEW.** Owner yêu cầu "tiếp tục làm" sau báo cáo JF.12c, trong đó agent đề xuất bảng nhiều dòng. Agent hiểu là mở JF.12d. Trong lúc làm, owner yêu cầu tham khảo intra-mart và internet, không dừng ở nhân sự, để doanh nghiệp áp dụng riêng theo nghiệp vụ và văn hóa. Agent làm tiếp phần ô hiện theo điều kiện của 12d cùng nhóm nghiệp vụ, thư viện mẫu và tên bước, gọi là JF.12e. Owner chưa nghiệm thu JF.R phần chung, JF.10a, JF.10b, JF.12a, JF.12c và chưa xác nhận Q1, Q3 bằng lời. Không thêm dependency, chưa commit.

- **JF.12d, bảng nhiều dòng:** ô kiểu bảng, tối đa 8 cột và 50 dòng, cột thành tiền tự tính, cộng tổng. Tổng dùng được làm điều kiện trong tuyến duyệt. [Quy tắc](ARCHITECTURE.md#bảng-nhiều-dòng-jf12d)
- **JF.12e, dùng cho nhiều nghiệp vụ:** loại đơn có nhóm nghiệp vụ và mô tả, tìm loại đơn không cần gõ dấu, 17 mẫu thuộc bảy nhóm, ô chỉ hỏi khi cần, tên bước theo cách gọi của công ty. Flyway V13. [Quy tắc](ARCHITECTURE.md#nhóm-nghiệp-vụ-mẫu-ô-hiện-theo-điều-kiện-và-tên-bước-jf12e) · [Định hướng](docs/plans/platform-direction.md)
- **Không đổi:** bản phát hành và đơn có từ trước giữ nguyên. Loại đơn chưa xếp nhóm nằm ở nhóm Khác.
- **Sửa lỗi có từ JF.12a:** nhánh có điều kiện "từ mức … trở lên" soạn trên giao diện không lưu được vào backend, vì giao diện gửi `false` ở mức không dùng thay cho `null`. Các kiểm tra trước đó dùng API giả nên không thấy. Nay giao diện và backend có chung một test đọc cùng tệp `templates.json`.
- **Để lại cho sau:** chọn ai gửi được từng loại đơn, quản trị theo nhóm nghiệp vụ, người gửi chọn người duyệt, liên kết đơn, so sánh bản phát hành, dán bảng từ Excel, điều kiện hiện ô theo số hoặc theo bảng.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend | PASS trên bản sao source. 52 unit test (35 test và 17 mẫu trong `TemplatesTest`, thêm sau), 111 test tích hợp với PostgreSQL 17.12, chạy theo ba nhóm, mỗi nhóm một bản sao database. |
| Frontend | PASS. 112 test, lint, typecheck, format, build. Một lượt chạy cùng lúc với backend bị quá 5 giây ở một test chính sách nghỉ, chạy riêng thì đạt. |
| Bảng | PASS. Máy chủ tự tính lại thành tiền và tổng, bỏ dòng trống, chặn số vượt mức. Người gửi khai thành tiền thấp để né cấp duyệt không có tác dụng. |
| Ô hiện theo điều kiện | PASS. Giá trị của ô đang ẩn không được lưu. Ô có thể bị ẩn không dùng làm điều kiện tuyến duyệt được. |
| Mẫu | PASS sau khi sửa. Lần đầu 7 trên 17 mẫu bị backend từ chối vì lỗi ở trên. Nay cả 17 mẫu lưu và phát hành được trong Edge với backend thật. |
| Trọn luồng trong Edge với backend và database tạm | PASS. Gửi đơn mua hàng có bảng, xem trước tuyến, trả về, sửa số lượng, gửi lại, hai cấp duyệt, đơn xong. Hợp đồng không lưu ô đã ẩn và hiện tên bước riêng. Đặt hạn cho bước, chạy thử. Quản trị không đọc được nội dung đơn. |
| Kiểm độ nhạy của test | PASS. 8 lỗi cố ý trong quy tắc bảng và ô ẩn, chèn từng lỗi một trên bản sao, test đều phát hiện. Chưa thử lỗi cố ý ở giao diện và ở tên bước. |
| `jinflow.mjs restore-check` | PASS. Bản sao khôi phục và nâng lên V13, 28,5 giây, đủ 4 tài khoản và 2 đơn. `check` PASS. |
| Giao diện trong Edge | PASS với bản build và API giả ở 1280px và 360px: soạn bảng, nhập bảng, xem bảng, chọn loại đơn, thư viện mẫu. Sơ đồ có tên bước mới xem ở 1280px. |
| Quy trình thật của công ty (Q5), người dùng thử mẫu | NOT RUN. |
| `jinflow.mjs verify` và `start` với V13, Docker, CI, tải lớn, screen reader | NOT RUN. |

## 2026-12-28 · JF.12c

**READY FOR OWNER REVIEW.** Owner yêu cầu "tiếp tục làm, tiếp tục hoàn thiện" sau báo cáo JF.12a, trong đó agent đề xuất làm thời hạn, nhắc việc và người chỉ xem. Agent hiểu là mở JF.12c theo đề xuất đó. Owner chưa nghiệm thu JF.R phần chung, JF.10a, JF.10b, JF.12a và chưa xác nhận Q1, Q3 bằng lời. Không thêm dependency, chưa commit.

- **Có:** thời hạn cho từng bước theo giờ hoặc ngày làm việc, nhắc trước hạn, báo khi quá hạn, chuyển cho quản lý của người duyệt khi quá hạn nếu bước có chọn. Thẻ **Báo tin** cho người chỉ xem, mục **Để biết**. Hạn duyệt hiện ở việc cần xử lý, chi tiết đơn và Quản trị đơn. Flyway V12. [Quy tắc](ARCHITECTURE.md#thời-hạn-chuyển-cấp-và-người-được-báo-jf12c)
- **Hệ thống không tự duyệt** khi quá hạn. Phía trên không còn ai thì đơn ở lại và quản trị được báo.
- **Không đổi:** đơn và bản phát hành có từ trước không có hạn. Đơn nghỉ phép có sẵn chưa đặt được hạn.
- **Sửa trong lúc kiểm:** bỏ khóa đơn trên bản sao mà không test nào thất bại, nên thêm test cho lúc người duyệt đang xử lý đơn đúng khi bộ quét chạy. Siết test chuyển cấp, vì ràng buộc database che mất lỗi chuyển đơn về người gửi.
- **Để lại cho sau:** thời hạn cho đơn nghỉ phép, tự duyệt khi quá hạn, thêm người duyệt giữa chừng, chọn cách xử lý khi thiếu người theo từng bước, email nhắc việc, người duyệt theo vai trò, xem và so sánh bản phát hành cũ, bảng nhiều dòng.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend | PASS trên bản sao source. 31 unit test, 109 test tích hợp với PostgreSQL 17.12, chạy theo ba nhóm, mỗi nhóm một bản sao database. |
| Frontend | PASS. 103 test, lint, typecheck, format, build. |
| Nhắc một lần trước hạn và một lần sau hạn, chuyển cấp, hết cấp trên | PASS. Người bị chuyển mất quyền duyệt và quyền đọc. |
| Không về người gửi, không để một người đồng ý hai lần trong một bước | PASS. |
| Người được báo | PASS. Đọc được từ lúc đơn tới chỗ báo tin, không quyết định và không rút được đơn. Người chưa được báo nhận 404. |
| Bộ quét chạy thật, hai backend cùng lúc, tắt đột ngột rồi chạy lại | PASS trên bản sao database test với file JAR vừa build. Ba đơn quá hạn: hai đơn chuyển lên cấp trên, một đơn hết cấp trên được nhắc. Không có lần chuyển nào bị lặp. Lúc tắt là giữa hai lượt quét, chưa thử tắt đúng lúc đang ghi. |
| Kiểm độ nhạy của test | PASS. Chín lỗi cố tình trên bản sao đều bị bắt sau khi bổ sung test: chuyển về người gửi, chuyển cho người đã có trong bước, nhắc lặp lại, quét Workspace bị tạm ngưng, bỏ khóa đơn, không báo quản trị khi hết cấp trên, báo tin sớm hơn chỗ đặt, báo cho người thay thế, nhóm có chuyển cấp. |
| `jinflow.mjs restore-check` | PASS, 35,4 giây với bản build mới, nâng lên V12, đủ 4 tài khoản và 2 đơn, chạy bằng tài khoản bị giới hạn quyền. |
| Giao diện trong Edge | PASS với bản build và API giả, xem ảnh sơ đồ và chi tiết đơn ở 1280px và 360px, việc cần xử lý ở 360px, Quản trị đơn ở 1280px. Chưa đi hết luồng trong trình duyệt với backend thật. |
| Quy trình thật của công ty (Q5), người non-IT tự dựng | NOT RUN. Chưa có Q5 và người tham gia. |
| `jinflow.mjs verify` và `start` với V12, Docker, CI, tải lớn, screen reader | NOT RUN. |

## 2026-12-28 · JF.12a

**READY FOR OWNER REVIEW.** Sau báo cáo JF.10b, owner yêu cầu "tiếp tục làm hoàn thiện workflow", chưa commit, và cho phép tham khảo intra-mart trong `D:\imart.zip`, kể cả mã nguồn. Agent mở JF.12a cùng phần chạy thử của 12b, trước JF.10c và JF.11, theo đề xuất Q1. Owner chưa xác nhận Q1, Q3 bằng lời. JF.R phần chung, JF.10a và JF.10b vẫn chờ nghiệm thu. Không thêm dependency, không có migration mới.

- **Có:** tuyến duyệt dạng sơ đồ với nút **+**, hoàn tác và làm lại. Rẽ nhánh lồng tối đa hai tầng, điều kiện kết hợp tất cả hoặc bất kỳ, theo ô của form, phòng ban và chức vụ người gửi. Ba kiểu người duyệt mới: một người cụ thể, trưởng của một phòng ban cụ thể, nhóm mà ai duyệt trước cũng được. **Chạy thử** với một nhân viên thật trước khi phát hành. Mẫu mua hàng nhiều mức tiền. [Quy tắc](ARCHITECTURE.md#rẽ-nhánh-nhóm-người-duyệt-và-chạy-thử-jf12a)
- **Không đổi:** bản phát hành và đơn có từ trước. Lưu lại một định nghĩa cũ cho ra đúng nội dung cũ.
- **Sửa trong lúc kiểm:** ngưỡng từ 1.000 trở lên của ô số bị báo sai định dạng khi mở lại loại đơn. Đã sửa và có test.
- **Để lại cho sau:** người duyệt theo vai trò, người gửi tự chọn người duyệt, người chỉ xem, thời hạn và nhắc việc, chọn cách xử lý khi thiếu người, xem và so sánh bản phát hành cũ, tự lưu bản soạn, bảng nhiều dòng. Hai nhánh cùng chạy đồng thời vẫn ngoài phạm vi.
- **Tham khảo intra-mart:** chỉ rút khái niệm, không sao chép mã. [Ghi chú](RESEARCH_SOURCES.md#jf12a--tham-khảo-intra-mart-theo-chỉ-dẫn-của-owner)

| Kiểm tra | Kết quả |
| --- | --- |
| Backend | PASS trên bản sao source. 27 unit test, 101 test tích hợp với PostgreSQL 17.12, chạy theo ba nhóm, mỗi nhóm một bản sao database. |
| Frontend | PASS. 99 test, lint, typecheck, format, build. |
| Chạy thử và đơn thật ra cùng tuyến, cùng người duyệt | PASS với ba bộ câu trả lời, gồm cả khi chưa nhập số tiền. Chạy thử không tạo đơn và không ghi nhật ký. |
| Phát hành khi có nhánh không ai duyệt | PASS, bị từ chối. |
| Người, phòng ban, chức vụ của Workspace khác | PASS, bị từ chối và không lộ tên. |
| Kiểm độ nhạy của test | PASS. Sáu lỗi cố tình trên bản sao đều bị bắt đúng chỗ: xét cả nhánh sau khi đã khớp nhánh trước, chạy thử thiếu một quyền, nhóm vượt giới hạn, người gửi nằm trong nhóm duyệt đơn của mình, phát hành khi có nhánh không ai duyệt, phòng ban của Workspace khác. |
| `jinflow.mjs restore-check` | PASS, 54,6 giây với bản build mới, nâng lên V11, đủ 4 tài khoản và 2 đơn. |
| Giao diện trong Edge | PASS với bản build và API giả, xem ảnh sơ đồ và chạy thử ở bề ngang 1280px, sơ đồ ở 360px. Chưa đi hết luồng trong trình duyệt với backend thật. |
| Ba quy trình thật của công ty (Q5), người non-IT tự dựng | NOT RUN. Chưa có Q5 và người tham gia. |
| `jinflow.mjs verify` và `start`, Docker, CI, screen reader | NOT RUN. |

## 2026-12-28 · JF.10b

**READY FOR OWNER REVIEW.** Owner trả lời "làm tiếp đi" sau báo cáo JF.10a, được hiểu là mở JF.10b theo đề xuất Q3. Owner chưa xác nhận Q3 bằng lời, nên cần xác nhận khi nghiệm thu. JF.R phần chung và JF.10a vẫn chờ nghiệm thu. Không thêm dependency, chưa commit.

- **Có:** phạm vi cho từng quyền, Flyway V11, vai trò có sẵn **Trưởng phòng**, trang **Đơn của phòng tôi** gồm người gửi, phòng ban, loại đơn, ngày và trạng thái. [Quy tắc](ARCHITECTURE.md#phạm-vi-dữ-liệu-và-đơn-của-phòng-tôi-jf10b)
- **Không trả về từ API:** lý do, câu trả lời, loại nghỉ, số ngày phép, người duyệt. Dòng trong danh sách không mở được đơn.
- **Không đổi với vai trò cũ:** Quản trị và Nhân sự không tự có quyền xem đơn theo phòng ban.
- **Để lại cho 10c hoặc sau:** quyền đọc nội dung, phạm vi cho danh sách thành viên, tổ chức và số ngày phép, phạm vi `SELF` và `SELECTED`, gán vai trò theo chức vụ và phòng ban, vai trò tự đặt, màn hình vai trò, đối tượng được gửi đơn, chống tự nâng quyền khi giao quyền.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend | PASS trên bản sao source. 22 unit test, 93 test tích hợp với PostgreSQL 17.12, chạy theo ba nhóm, mỗi nhóm một bản sao database. |
| Frontend | PASS. 95 test, lint, typecheck, format, build. |
| Phòng A và phòng con, không thấy phòng B | PASS ở danh sách, tổng số và khi mở thẳng một đơn. Tìm kiếm chưa có, thuộc JF.11. |
| Chuyển phòng ban hoặc bỏ vai trò | PASS. Có tác dụng ở yêu cầu kế tiếp, thay đổi hẹn ngày mai chưa có tác dụng. |
| Kiểm độ nhạy của test | PASS. Năm lỗi cố tình trên bản sao đều bị bắt đúng chỗ: tổng số đếm cả công ty, quản trị tự có quyền, trả về loại nghỉ, phạm vi một phòng lan xuống phòng con, phạm vi hẹp mở thao tác toàn công ty. |
| Nâng cấp dữ liệu hiện có | PASS trên bản sao dữ liệu của owner, V9 lên V11. Vai trò của 3 thành viên và 3 lời mời giống hệt trước đó. |
| `jinflow.mjs restore-check` | PASS, 44,3 giây, nâng lên V11, chạy bằng tài khoản bị giới hạn quyền. |
| Giao diện trong Edge | PASS với bản build và API giả, xem ảnh ở bề ngang 1280px và 360px. Chưa đi hết luồng trong trình duyệt với backend thật. |
| `jinflow.mjs verify` và `start` với V11 | NOT RUN dưới dạng lệnh. |
| Docker, CI, tải lớn, screen reader | NOT RUN. |

## 2026-12-28 · JF.10a

**READY FOR OWNER REVIEW.** Owner trả lời "làm tiếp đi" sau báo cáo kiểm tra dự án, được hiểu là mở JF.10a. JF.R phần chung chưa được nghiệm thu, Q1–Q4 chưa được xác nhận. JF.10a không phụ thuộc Q2, Q3 vì hành vi không đổi. Làm trên máy công ty với `D:\Vibe_coding\JinFlow-Local`, không dùng Docker và quyền Administrator. Không thêm dependency, chưa commit.

- **Có:** 12 quyền cố định, bảng vai trò và phép gán theo Workspace, Flyway V10 chuyển `membership.roles` và `invitation.roles`, mọi chỗ kiểm tên vai trò đổi sang kiểm quyền, `/api/session` trả `permissions`, giao diện ẩn lối vào theo quyền. [Quy tắc](ARCHITECTURE.md#vai-trò-và-quyền-jf10a)
- **Không đổi với người dùng:** Quản trị có mọi quyền, Nhân sự chỉ xem số ngày phép.
- **Để lại cho 10b, 10c:** phạm vi dữ liệu, gán theo chức vụ và phòng ban, vai trò tự đặt, màn hình vai trò, đối tượng được gửi đơn, chống tự nâng quyền khi giao quyền.
- **Máy công ty:** đổi tên `postmaster.pid` cũ của cluster `application` thành `postmaster.pid.old`. PostgreSQL đã bị ngắt đột ngột ngày 25/12. Khôi phục thử trên bản sao PASS, đủ 4 tài khoản và 2 đơn.

| Kiểm tra | Kết quả |
| --- | --- |
| Trước khi sửa mã | PASS. 21 unit test, 81 test tích hợp, 92 test frontend, format, lint, typecheck, build. |
| Backend | PASS trên bản sao source. 22 unit test, 87 test tích hợp với PostgreSQL 17.12, chạy theo ba nhóm, mỗi nhóm một bản sao database. |
| Frontend | PASS. 93 test, lint, typecheck, format, build. |
| Từng quyền với từng thao tác | PASS. 20 lời gọi API đại diện cho 12 quyền, mỗi quyền chỉ mở đúng thao tác của nó, Workspace khác không bị ảnh hưởng. |
| Nâng cấp dữ liệu hiện có | PASS trên bản sao dữ liệu của owner, V9 lên V10. Vai trò của 3 thành viên và 3 lời mời giống hệt trước đó. Có test tự động chạy V1–V10 trong schema riêng. |
| `jinflow.mjs restore-check` | PASS, 43,3 giây, V8 lên V10, chạy bằng tài khoản bị giới hạn quyền. |
| Kiểm độ nhạy của test | PASS. Gỡ bốn chốt trên một bản sao, bốn test tương ứng thất bại đúng chỗ: quyền gán vai trò khi mời, quyền xem nhật ký, xóa phép gán khi thu hồi, chuyển vai trò của lời mời. |
| `jinflow.mjs verify` và `start` với V10 | NOT RUN dưới dạng lệnh. Các phần của `verify` đã chạy riêng như trên. |
| Edge, Docker, screen reader, người dùng thật, tải lớn, CI | NOT RUN |

## 2026-12-25 · JF.R phần chung

**READY FOR OWNER REVIEW.** Owner nghiệm thu JF.7, JF.7a, mở JF.R và chọn làm phần không phụ thuộc nơi triển khai. Làm trên máy công ty, không dùng Docker và quyền Administrator. Không thêm dependency, chưa commit, không có migration mới.

- **Có:** ba tài khoản database, lệnh `migrate`, profile `production`, lệnh `backup` và `restore-check`, giới hạn đăng nhập sai theo địa chỉ mạng, header bảo mật trong `nginx.conf`, vị trí lỗi trong log. [Quy tắc](ARCHITECTURE.md#vận-hành-jfr) · [Hướng dẫn vận hành](docs/OPERATIONS.md)
- **Sửa trong lúc kiểm:** `migrate` thiếu tên tài khoản chạy thật vẫn kịp đổi cấu trúc rồi mới báo lỗi. Nay tham số được kiểm trước khi kết nối.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend | PASS trên bản sao source. 21 unit test, 81 test tích hợp. `IdentityIT` thất bại một lần khi chạy song song vì test quản trị đầu tiên dùng chung database, chạy riêng đạt 15/15. `DatabaseMigration` sửa sau lượt test tích hợp, đã kiểm lại bằng phép thử cấu hình chạy thật bên dưới. |
| Frontend | PASS. 92 test, lint, typecheck, format, build. |
| Diễn tập khôi phục bản sao lưu dữ liệu của owner | PASS trong 41 giây: V8 lên V9, 4 tài khoản, 1 đơn, 22 dòng nhật ký. Dữ liệu nhỏ nên chưa phản ánh thời gian ở quy mô Pilot. |
| Cấu hình chạy thật trên PostgreSQL tạm | PASS. Provision lần hai bị từ chối, backend không khởi động trên cấu trúc cũ, tham số nâng cấp sai không đổi cấu trúc, tài khoản sao lưu không ghi được, runtime không đổi được cấu trúc và lịch sử, chặn đúng địa chỉ do proxy chuyển tới, cookie Secure. |
| Xoay vòng sao lưu | PASS. Giữ 14 bản, không xóa file khác, sao lưu lỗi không xóa bản cũ, bản bị sửa bị từ chối. |
| Edge với Content-Security-Policy | PASS. 9 kiểm tra của JF.7a chạy lại, không có vi phạm. |
| nginx với header mới, HTTPS, lịch sao lưu | NOT RUN. Chưa có nơi triển khai. |
| `jinflow.mjs verify` và `start` với bản mới | NOT RUN. Stack của owner đang mở. |
| Docker, screen reader, tải, nhiều node, người dùng thật, CI | NOT RUN |

## 2026-12-25 · JF.7a

**JF.7a — OWNER ACCEPTED 25/12/2026.** Owner yêu cầu chỉ quản trị được đổi cài đặt và danh sách thành viên, sau đó duyệt đề xuất bằng "Hãy triển khai". Làm trên máy công ty, không dùng Docker và quyền Administrator. Không thêm dependency, chưa commit.

- **Có:** quyền cài đặt chỉ cho Quản trị Workspace, Nhân sự chỉ xem số ngày phép, số cấp duyệt theo số ngày, phép theo ngày vào làm và thâm niên, quy định có ngày áp dụng, phép còn lại khi nghỉ việc, mẫu đơn công tác. [Quy tắc](ARCHITECTURE.md#quyền-cài-đặt-và-quy-định-nghỉ-jf7a)
- **Đổi hành vi:** đơn nghỉ bị trả rồi gửi lại thì tính lại số cấp duyệt. Trước đây giữ số cấp cũ.
- **Còn thiếu:** quy định thật của công ty và ví dụ tính của Nhân sự. Phần đối chiếu iHRM dựa trên tài liệu công khai, chưa dùng thử ứng dụng nào.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend | PASS trên bản sao source. 19 unit test, 80 test tích hợp với PostgreSQL 17.12, chạy theo bốn nhóm. |
| Frontend | PASS. 92 test, lint, typecheck, format, build. Một test gửi đơn cấu hình thất bại một lần khi chạy cùng lúc với bộ nâng cấp và Edge, sau đó đạt hai lượt liên tiếp. Chưa xác định nguyên nhân. |
| Edge, bản build production, database tạm | PASS. 9 kiểm tra, không cuộn ngang ở 360–1.440 px, vùng chạm 44 px. |
| Kiểm độ nhạy của test | PASS. Gỡ riêng mười chốt trên mười bản sao, test tương ứng đều thất bại: quyền chính sách, thành viên, tổ chức, loại đơn, tính lại số cấp, lịch theo từng ngày, đơn sau ngày làm cuối, xóa ngày khi tham gia lại, ngày áp dụng đã qua, mốc nửa tháng. |
| Nâng cấp dữ liệu hiện có | PASS trên bản khôi phục từ `JINFLOW_LOCAL_HOME/backups/application-before-v9-20261225`, V8 lên V9, readiness 200, số đơn, lịch sử và tài khoản không đổi, số cấp duyệt đã đặt được giữ. |
| `jinflow.mjs verify` và `start` với JF.7a | NOT RUN. Stack của owner đang mở, giữ file JAR và cổng. |
| Docker, screen reader, người dùng thật, tải lớn, nhiều node, CI | NOT RUN |

[Ảnh chụp](docs/evidence/jf7a/)

## 2026-12-25 · JF.7

**JF.7 — OWNER ACCEPTED 25/12/2026.** Owner yêu cầu "hãy triển khai JF.7", được hiểu là nghiệm thu JF.5c và mở JF.7. Owner chọn chính sách nghỉ qua tám câu hỏi trắc nghiệm. Làm trên máy công ty, không dùng Docker và quyền Administrator. Không thêm dependency, chưa commit.

- **Có:** ba loại nghỉ và loại tự thêm, tính ngày làm việc trừ cuối tuần và lễ, nghỉ theo giờ, số ngày phép chung và riêng từng người, chặn đơn vượt phép, hủy đơn đã duyệt, trang **Chính sách nghỉ**. [Quy tắc](ARCHITECTURE.md#chính-sách-nghỉ-phép-jf7)
- **Còn thiếu so với tiêu chí roadmap:** chưa có ví dụ tính của Nhân sự để đối chiếu. Test dùng ví dụ do agent tự đặt.
- **Đổi API:** gửi và gửi lại đơn nghỉ nhận nội dung trong `leave`. Danh sách đơn trả `leave` thay cho `period`.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend | PASS trên bản sao source. 15 unit test, 76 test tích hợp với PostgreSQL 17.12, chạy theo bốn nhóm song song. `IdentityIT` thất bại một lần trong lượt song song vì test quản trị đầu tiên dùng chung database với nhóm khác, chạy riêng đạt 14/14. |
| Frontend | PASS. 89 test, lint, typecheck, format, build. |
| Phạm vi 13 test backend mới | Cuối tuần, lễ, giờ, qua năm mới, chính sách mâu thuẫn, đơn chờ giữ phép, gửi đồng thời vượt phép, hủy và hủy đồng thời, đổi chính sách, quyền và cách ly Workspace, đơn cũ. |
| Edge, bản build production, database tạm | PASS. 8 kiểm tra với sáu người dùng giả lập. Không cuộn ngang ở 360–1.440 px, vùng chạm 44 px. |
| Kiểm độ nhạy của test | PASS. Gỡ riêng chín chốt trên chín bản sao, test tương ứng đều thất bại. Chốt khóa theo người lần đầu không bị bắt, nên đã thay phép thử ngẫu nhiên bằng phép thử buộc hai lệnh chồng nhau rồi chạy lại. |
| Nâng cấp dữ liệu hiện có | PASS trên bản khôi phục từ `JINFLOW_LOCAL_HOME/backups/application-before-v8-20261225`, V7 lên V8, readiness 200, số đơn, lịch sử và tài khoản không đổi. |
| `jinflow.mjs verify` và `start` với JF.7 | NOT RUN. Stack của owner đang mở, giữ file JAR và cổng. |
| Docker, screen reader, người dùng thật, tải lớn, nhiều node, CI | NOT RUN |

[Ảnh chụp](docs/evidence/jf7/)

## 2026-12-25 · JF.5c

**JF.5c — OWNER ACCEPTED 25/12/2026.** Owner yêu cầu "triển khai bước tiếp theo" sau bàn giao JF.5b, được hiểu là nghiệm thu JF.5b và mở JF.5c. Làm trên máy công ty, không dùng Docker và quyền Administrator. Không thêm dependency, chưa commit.

- **Có:** bước duyệt nhiều người cùng lúc với hai chế độ, trả về cấp đã duyệt, tìm lại và đổi từng người trong bước, đơn cũ chạy tiếp. [Quy tắc](ARCHITECTURE.md#duyệt-song-song-và-trả-về-cấp-đã-duyệt-jf5c)
- **Khác roadmap:** không viết bộ sinh BPMN và không chạy Spike riêng cho nó. Một quy trình chung đáp ứng các tình huống song song, trả bước, rút, đổi người, thiếu người, rollback và tranh chấp của Spike JF.0b, kiểm qua API thật. Chờ owner xác nhận.
- **Đổi API:** quyết định nhận thêm `toLevel`, đổi người duyệt cần `slot`, xem trước tuyến duyệt trả danh sách người cho mỗi bước.

| Kiểm tra | Kết quả |
| --- | --- |
| `jinflow.mjs verify` | PASS trọn gói. Backend 78 test (11 unit, 67 tích hợp với PostgreSQL 17.12), frontend 83 test, lint, typecheck, build. Đây là lần chạy trọn gói đầu tiên kể từ JF.5a. |
| Phạm vi 11 test mới | Tất cả đồng ý, một người là đủ, một người từ chối hoặc trả, trả vào và ra khỏi bước song song, đích không hợp lệ, lệnh lặp và lệnh cũ, hai phiếu cùng lúc, duyệt đua với từ chối và rút, chỗ trống, đổi từng người, một người hai chỗ, ủy quyền từ hai người, rollback, đơn trên quy trình cũ. |
| Edge, bản build production, database tạm | PASS. 8 kiểm tra với sáu người dùng giả lập. Không cuộn ngang ở 360–1.440 px, vùng chạm 44 px. |
| Kiểm độ nhạy của test | PASS. Gỡ riêng mười chốt trên mười bản sao, lần nào test tương ứng cũng thất bại. Một bản lần đầu không bị bắt vì các bản khác cùng deploy quy trình lên chung database, chạy riêng thì bị bắt. |
| Nâng cấp dữ liệu hiện có | PASS trên bản chép nguội của database ứng dụng, V5 lên V7, readiness 200, số đơn, lịch sử và tài khoản không đổi. Database này không có đơn đang chờ. Trên database test, 220 trong 221 đơn đang chờ từ trước V7 khớp task đang mở. Đơn còn lại có `task_id` lệch từ trước, V7 chép nguyên giá trị cũ. Bản sao lưu nguội ở `JINFLOW_LOCAL_HOME/backups/application-before-v7-20261225`. |
| `jinflow.mjs start` với JF.5c | PASS trên bản sao database, V5 lên V7. Owner yêu cầu backend chạy cổng 8081 để chạy song song dự án khác. Giao diện chuyển sang 5174 vì 5173 cũng bận. Cả hai dự án phản hồi cùng lúc. Chưa chạy trên database chính. |
| Docker, screen reader, người dùng thật, tải lớn, nhiều node, CI | NOT RUN |

[Ảnh chụp](docs/evidence/jf5c/)

## 2026-12-25 · JF.5b

**JF.5b — OWNER ACCEPTED 25/12/2026.** Owner chọn "Nghiệm thu, làm JF.5b luôn", tự trả lời Q1–Q5 và Q7, dời phỏng vấn tới trước Pilot. Làm trên máy công ty, không dùng Docker và quyền Administrator.

- **Có:** tạo loại đơn bằng cấu hình với bản soạn và bản phát hành, bảy kiểu ô, tuyến duyệt theo điều kiện, người duyệt theo quản lý, trưởng phòng hoặc chức vụ, mẫu làm thêm giờ, bản nháp và ủy quyền cho loại đơn mới. Không thêm dependency. [Quy tắc](ARCHITECTURE.md#form-và-tuyến-duyệt-cấu-hình-jf5b)
- **Khác roadmap:** không làm Spike sinh BPMN, vì điều kiện tính lúc gửi và quy trình tuần tự chung đã đủ. Spike chuyển sang JF.5c.
- **Đổi API:** danh sách, chi tiết, quyết định và rút đơn chuyển từ `/leave-requests` sang `/requests`.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `-P integration verify` | PASS. 10 unit và 57 integration, gồm 5 unit và 11 integration mới. Chạy trên bản sao source, chia ba nhóm song song trên cluster test. |
| Phạm vi test mới | Chéo tenant và vai trò trên mọi route mới, giá trị biên của điều kiện, ghim bản phát hành, phát hành đồng thời, ghi đè bản soạn, gửi lặp, gửi lại đổi số bước, trưởng phòng và chức vụ, cấm tự duyệt, bước trống giữa chừng, ủy quyền theo loại, bản nháp, rollback. |
| Frontend | PASS. 80/80 Vitest, typecheck, lint, format, build. |
| Edge, bản build production, database tạm | PASS. 10 kiểm tra với năm người dùng giả lập. Không cuộn ngang ở 360–1.440 px. Sau đó chỉ căn lại một nút và đổi nhãn một nút, Edge không chạy lại. |
| Kiểm độ nhạy của test | PASS. Gỡ riêng sáu chốt trên sáu bản sao, lần nào test tương ứng cũng thất bại. |
| Nâng cấp dữ liệu hiện có | PASS trên bản sao, lên V6, readiness 200, đơn cũ có đủ bước duyệt. Bản dump ở `JINFLOW_LOCAL_HOME/backups/application-before-v6-20261225`. |
| `jinflow.mjs verify`, `start` với JF.5b | NOT RUN. Stack của owner đang chạy. |
| Docker, screen reader, người dùng thật, tải lớn, nhiều node, CI | NOT RUN |

**Sửa trong lúc kiểm thử:** tên loại đơn khác nhau ở chữ hoa có dấu không bị coi là trùng, vì PostgreSQL ở locale đang dùng chỉ hạ chữ không dấu. Loại đơn nay dùng collation có sẵn `pg_c_utf8`. Tên phòng ban và chức vụ từ JF.3b vẫn có giới hạn này.

[Ảnh chụp](docs/evidence/jf5b/)

## 2026-12-25 · Chuẩn bị phỏng vấn trước JF.5b

Owner chọn phỏng vấn trước khi mở JF.5b. Đã soạn [bộ phỏng vấn](docs/discovery/jf5b-interview.md) cho bảy quyết định Q1–Q7. Phỏng vấn **NOT RUN**, cần owner mời người tham gia. JF.5a vẫn chờ owner nghiệm thu. Chỉ sửa tài liệu, build và test NOT RUN.

## 2026-12-25 · JF.5a

**JF.5a — OWNER ACCEPTED** 25/12/2026, gồm các mục DAILY. Owner trả lời "Không cần commit. Tiếp tục phát triển JinFlow" cho câu hỏi về thứ tự mới, nghiệm thu JF.4 và mở JF.5a. Câu trả lời này được hiểu là đồng ý cả ba. Làm trên máy công ty, không dùng Docker và quyền Administrator.

- **Có:** lưu nháp (AP-06), duyệt thay theo ủy quyền (AP-10), quản trị đổi người duyệt (AP-12), thông báo nội bộ và chuông đếm. Không thêm dependency. [Quy tắc](ARCHITECTURE.md#vận-hành-đơn-hằng-ngày-jf5a)
- **Chưa có:** thông báo cho ủy quyền tạo sau khi đơn đã tới, thông báo khi người giữ đơn bị thu hồi quyền, email, nhắc hạn.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `-P integration verify` | PASS. 5 unit và 46 integration, gồm 6 test mới. Chạy trên bản sao source vì stack của owner đang mở. |
| Phạm vi test mới | Ủy quyền chưa tới ngày, đang hiệu lực và đã thu hồi, cấm duyệt đơn của mình, không chuyển tiếp, đổi người duyệt đua với quyết định, rollback, bản nháp riêng tư, thông báo theo trạng thái. Route mới có trong test chéo tenant. |
| Frontend | PASS. 73/73 Vitest, typecheck, lint, format, build. |
| Edge, bản build production, database tạm | PASS. 10 kiểm tra với năm người dùng. Không cuộn ngang ở 360–1.440 px. |
| Kiểm độ nhạy của test | PASS. Gỡ riêng bảy chốt trên bảy bản sao, lần nào test tương ứng cũng thất bại. |
| Nâng cấp dữ liệu hiện có | PASS trên bản sao. `pg_dump` database ứng dụng V4, khôi phục vào cluster tạm, backend mới nâng lên V5, readiness 200. Bản dump ở `JINFLOW_LOCAL_HOME/backups/application-v4-20261225`. |
| `jinflow.mjs verify`, `start` với JF.5a | NOT RUN. Stack của owner đang chạy. |
| Docker, screen reader, người dùng thật, tải lớn, nhiều node, CI | NOT RUN |

**Sửa trong lúc kiểm thử:** hộp thoại mở từ cột thao tác của bảng bị căn chữ sang phải. Test về Workspace lạ đếm tổng số yêu cầu, nay kiểm đúng việc không gọi tới Workspace đó.

[Ảnh chụp](docs/evidence/jf5a/)

## 2026-12-25 · Rà soát roadmap

Đối chiếu roadmap với requirement, mục OPEN, giới hạn của Spike và source sau JF.4. Đề xuất chia JF.5, chuyển loại đơn thứ hai, gộp phần còn lại của JF.6, đặt lại Discovery và thêm JF.R. Owner duyệt trong ngày. [Thứ tự và lý do](ROADMAP.md#thứ-tự-triển-khai). Chỉ sửa tài liệu, build và test NOT RUN.

## 2026-12-25 · JF.4

**JF.4 — READY FOR OWNER REVIEW.** Owner nghiệm thu JF.3b cùng bốn quy tắc tổ chức và mở JF.4 với phạm vi AP-01 đến AP-05. Làm trên máy công ty, không dùng Docker và quyền Administrator.

- **Có:** gửi đơn nghỉ phép, duyệt 1–3 cấp, từ chối, trả chỉnh sửa, gửi lại, rút đơn, Việc cần xử lý, Đơn của tôi, tiến trình, hàng chờ đơn thiếu người duyệt và số cấp duyệt theo Workspace. Không thêm dependency.
- **Chưa có:** duyệt thay theo ủy quyền (AP-10), quản trị chọn người duyệt khác (AP-12), lưu nháp, thông báo, loại nghỉ, ghi chú, tính số ngày và số dư phép, kiểm tra đơn trùng ngày, quyền xem đơn cho Nhân sự.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `-P integration verify` | PASS. 5 unit và 40 integration, gồm 12 test mới. Java 21.0.13, PostgreSQL 17.12. |
| Phạm vi 12 test mới | Chéo tenant và quyền hồ sơ trên mọi route, tuần tự nhiều cấp, trả và gửi lại, rút, thao tác đồng thời, gửi lặp, thiếu người duyệt lúc gửi và giữa chừng, thu hồi quyền, ghim số cấp, rollback engine cùng audit, kiểm tra ngày. |
| Frontend | PASS. 69/69 Vitest, typecheck, lint, format, build. Node 24.22.0. |
| Edge, bản build production, database tạm | PASS. 16 kiểm tra cho trọn luồng với bốn người dùng. Không cuộn ngang ở 360–1.440 px. |
| `jinflow.mjs start` | PASS. Database ứng dụng nâng từ V3 lên V4. Bản sao V3 ở `JINFLOW_LOCAL_HOME/backups/application-v3-20261225`. Khôi phục thử trên bản sao tạm PASS, nâng lên V4 và readiness 200. |
| Kiểm độ nhạy của test | PASS. Gỡ riêng từng chốt trên tám bản sao: khóa dòng, bước thiếu người duyệt, quyền xem, điều kiện rút, lý do ngoài nhật ký, nhận diện lệnh lặp, đủ cấp duyệt khi gửi, transaction chung với engine. Lần nào test tương ứng cũng thất bại. |
| `jinflow.mjs verify` | PASS sau khi hoàn tất JF.4, trên máy công ty. |
| Docker, screen reader, người dùng thật, tải lớn, nhiều node, CI | NOT RUN |

**Sửa trong lúc kiểm thử:** thông báo "Đã gửi đơn" hiện lại khi tải lại trang. Người duyệt chỉ thấy "Không tìm thấy" khi đơn vừa bị rút, nay có lời giải thích.

[Ảnh chụp](docs/evidence/jf4/)

## 2026-12-25 · Kiểm chứng native JF.3b trên máy công ty

Chạy mục kiểm chứng native còn mở trong bàn giao. Mã nguồn không đổi. Khi đó JF.3b chờ owner nghiệm thu.

| Kiểm tra | Kết quả |
| --- | --- |
| `node scripts/jinflow.mjs check` | PASS. Node 24.22.0, npm 11.19.1, Java 21.0.13, Maven 3.9.16, PostgreSQL 17.12. |
| `node scripts/jinflow.mjs verify` | PASS. Backend 5 unit và 28 integration trên cluster test có sẵn. Frontend 61/61 Vitest, format, lint, typecheck, build. |
| `node scripts/jinflow.mjs start` | PASS. Database ứng dụng nâng từ V1 lên V3. Status, liveness, readiness, trang chủ và `/login` trả 200, route không khai báo trả 403, log không có ERROR. |
| Dừng stack | Dừng bằng cách kết thúc tiến trình Vite của lượt chạy, script tự dừng Java và PostgreSQL. Lệnh `stop` nhập từ terminal NOT RUN. |
| Tạo quản trị đầu tiên và các luồng trên trình duyệt ở máy này, screen reader, người dùng thật, CI | NOT RUN |

- **Sao lưu trước khi nâng cấp:** bản sao nguội của cluster ứng dụng V1 ở `JINFLOW_LOCAL_HOME/backups/application-v1-20261225`. Khôi phục thử trên bản sao tạm PASS, nâng từ V1 lên V4.
- **Lưu ý cho agent:** nếu gặp lỗi `mvnw.cmd is not recognized`, bỏ biến `NoDefaultCurrentDirectoryInExePath` khỏi process trước khi chạy script. Phiên agent đặt biến này, cấu hình User và Machine của Windows thì không.

## 2026-12-24 · JF.3b

**JF.3b — OWNER ACCEPTED** 25/12/2026, gồm các quy tắc ORGANIZATION. Owner nghiệm thu JF.3a và mở JF.3b. Scope lấy từ ROADMAP cùng OPEN-01, 09 và 11.

- **Có:** cây phòng ban, chức vụ, phân công phòng ban, chức vụ và quản lý trực tiếp theo ngày, lịch sử, thay đổi lên lịch, chống vòng lặp quản lý, tạo và kết thúc ủy quyền, tìm đồng nghiệp, nhật ký cho các thao tác này. Không thêm dependency.
- **Chưa có:** duyệt đơn, nên ủy quyền mới là dữ liệu nền và chưa có tác dụng với đơn. Loại đơn duy nhất là nghỉ phép. Chưa có nhập hàng loạt và tìm tên không dấu.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `-P integration verify` | PASS. 5 unit và 28 integration, gồm 8 test mới và toàn bộ test JF.3a. PostgreSQL 17.5 trên cluster tạm. |
| Phạm vi 8 test mới | Quyền và chéo tenant trên mọi route, ID của tenant khác, quản lý theo ngày và khi bị thu hồi, lịch sử, vòng lặp kể cả đồng thời, phòng ban đang dùng, quy tắc ủy quyền, thành viên quay lại. |
| Kiểm độ nhạy của test | PASS. Gỡ bốn chốt trên bản sao (vòng lặp quản lý, ủy quyền chồng nhau, quyền kết thúc ủy quyền, đóng ủy quyền khi thu hồi quyền) làm các test tương ứng thất bại. |
| Nâng cấp database V2 lên V3 | PASS trên database tạm. Tài khoản có sẵn được giữ. |
| Frontend | PASS. 61/61 Vitest, typecheck, lint, format, build. Node 22.17.1, thấp hơn mức 24.15 của dự án. |
| Edge, bản build production | PASS. 27 kiểm tra từ tạo phòng ban đến ủy quyền, thu hồi quyền và nhật ký. Hai trang mới không cuộn ngang toàn trang ở 360–1.440 px. Tab cũ tự theo phiên đăng nhập hiện tại. |
| `jinflow.mjs start` và `verify` native, máy công ty | PASS ngày 25/12/2026, xem mục bên trên. |
| Docker với JF.3b, screen reader, người dùng thật, CI | NOT RUN |

**Sửa trong lúc kiểm thử:** tên Workspace dài từng đẩy trang rộng hơn màn hình 360 px. Lỗi có sẵn từ JF.3a, nay tên tự rút gọn.

[Ảnh chụp](docs/evidence/jf3b/)

## 2026-12-24 · JF.3a

**JF.3a — OWNER ACCEPTED** 24/12/2026, sau khi owner chạy thử. Owner nghiệm thu JF.2 với các giá trị visual hiện tại, nghiệm thu JF.0b cùng bốn quy tắc thiết kế, mở JF.3 theo hai phần và chọn tài khoản nội bộ với session. Scope và tiêu chí của JF.3a lấy từ ROADMAP, ARCHITECTURE và lựa chọn này.

- **Có:** đăng nhập, đăng xuất, đổi mật khẩu, tạo và tạm ngừng Workspace, liên kết mời một lần, vai trò Quản trị Workspace và Nhân sự, thu hồi quyền, đặt lại mật khẩu, nhật ký, chuyển Workspace, điều hướng theo vai trò. Không thêm dependency.
- **Chưa có:** phòng ban, chức vụ, quan hệ quản lý và ủy quyền (JF.3b), gửi email, giới hạn tần suất theo IP, RLS, vô hiệu hóa tài khoản toàn nền tảng, màn hình xem audit cấp nền tảng, kho session dùng chung cho nhiều node.
- **Cấu hình test:** profile test bật `out-of-order` của Flyway, vì cluster test có sẵn đã chạy V9000 trước V2. Ứng dụng không bật.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `-P integration verify` | PASS. 4 unit và 20 integration, gồm 14 test mới. Java 21.0.8, PostgreSQL 17.5 trên cluster tạm đã có V1 và V9000, đã xóa sau khi chạy. |
| Phạm vi 14 test mới | Chéo tenant trên mọi route, dùng ID của tenant khác, quyền theo vai trò, thu hồi và tạm ngừng có hiệu lực ngay, CSRF, đổi session khi đăng nhập, khóa tạm, liên kết hết hạn và dùng đồng thời, hai quản trị thu hồi lẫn nhau, rollback cùng audit, khởi tạo quản trị. |
| Kiểm độ nhạy của test | PASS. Gỡ ba chốt bảo mật trên bản sao làm ba test tương ứng thất bại. |
| Frontend | PASS. 55/55 Vitest, typecheck, lint, format, build. Node 22.17.1, thấp hơn mức 24.15 của dự án. |
| Edge, bản build production | PASS. Trọn luồng từ khởi tạo quản trị, tạo Workspace, mời, đổi vai trò, thu hồi, đặt lại mật khẩu đến đăng xuất. Trang Thành viên không cuộn ngang toàn trang ở 360–1.440 px. |
| Docker | PASS. Build và chạy trong project Compose tạm, volume mới, lặp lại trọn luồng Edge qua Nginx. Đã xóa. Stack `jinflow-jf1b-dev` của owner chưa nâng cấp. |
| `jinflow.mjs start` và `verify` native, máy công ty, nâng cấp database ứng dụng đang có dữ liệu, screen reader, người dùng thật, CI | NOT RUN |

**Sửa sau khi owner chạy thử:** mật khẩu khởi tạo ngắn hơn 12 ký tự từng làm backend dừng khi khởi động. Nay backend ghi lỗi vào log và vẫn chạy. Giao diện báo mất kết nối khi proxy trả 502–504. Unit test và test frontend liên quan PASS, integration test chưa chạy lại sau thay đổi này.

**Đồng bộ giữa các tab:** owner gặp lỗi 403 khi mở liên kết mời ở tab khác cùng trình duyệt, vì tab cũ còn menu của tài khoản trước. Nay giao diện tải lại phiên khi tab được chọn lại hoặc khi gặp 403, đưa về trang phù hợp và cảnh báo trước khi lời mời thay tài khoản đang đăng nhập. Backend không đổi.

[Ảnh chụp](docs/evidence/jf3a/)

## 2026-12-24 · Ô ngày dd/mm/yyyy

Owner quyết định dùng ô ngày cố định dd/mm/yyyy trước khi có form thật. Thêm `DateInput` và `lib/date.ts`, dùng trong form nghỉ phép mẫu. Không thêm dependency. Dữ liệu trao đổi dạng yyyy-mm-dd. Backend phải tự kiểm tra ngày khi có API.

| Kiểm tra | Kết quả |
| --- | --- |
| Vitest, lint, typecheck, format, build production | PASS. 41/41 test, Node 22.17.1. Gồm ngày nhuận, ngày không tồn tại và thứ tự tháng trước ngày. |
| Edge tại 360, 768, 1.440 px với giao diện trình duyệt tiếng Anh | PASS. Nhập, tự thêm dấu gạch chéo, mở lịch bằng bàn phím, báo lỗi, gửi và nhập lại. |
| Bấm chọn ngày trong cửa sổ lịch của trình duyệt | NOT VERIFIED. Đã kiểm lịch mở được và giá trị lịch trả về được đổi đúng định dạng. |
| Firefox, Safari, điện thoại thật, screen reader | NOT RUN |

## 2026-12-24 · Rà soát giao diện JF.2

Owner yêu cầu rà soát và cải tiến giao diện tổng thể theo mục đích của JinFlow. Thay đổi nằm trong JF.2, giữ palette, logo, cấu trúc Shell và danh sách route. JF.2 vẫn **READY FOR OWNER REVIEW**, các giá trị visual mới là **PROPOSED**.

- **Sửa lỗi:** hàng compact từng cao hơn 36 px vì chứa nút 44 px. Tiêu đề tab không đổi theo trang. Nút trong bảng trùng tên với tiêu đề cột và giống nhau ở mọi hàng. Nhãn trạng thái trong Showcase lệch với Design System. Trường nhập 14 px làm một số điện thoại tự phóng to.
- **Cải tiến chung:** header và sidebar bám màn hình trên desktop, tiêu đề gọn hơn, thêm favicon, `Alert` có biểu tượng theo trạng thái, `EmptyState` nhận hành động. Trang trạng thái đưa nút kiểm tra lên đầu trang và ghi giờ kiểm tra gần nhất kèm múi giờ.
- **Hướng tới nghiệp vụ duyệt:** thêm `Timeline`, `DetailList` và mục **Màn hình mẫu** trong Showcase, thay mục Bố cục. Có danh sách việc, chi tiết, tiến trình, duyệt hai thao tác, từ chối hoặc trả chỉnh sửa kèm lý do, và form nghỉ phép. Dữ liệu tổng hợp, không gọi API, không có trong production.

| Kiểm tra | Kết quả |
| --- | --- |
| Vitest, lint, typecheck, format, build production | PASS. 24/24 test, gồm 5 test mới. Node 22.17.1, thấp hơn mức 24.15 mà dự án yêu cầu. |
| Edge tại 360, 390, 768, 1.024, 1.280, 1.440 px | PASS. Không cuộn ngang toàn trang, nút và trường nhập cao tối thiểu 44 px trên mobile, hàng compact 36,5–37 px. |
| Focus, Escape, cỡ chữ 200% tại 1.440 px | PASS. Focus chuyển tới kết quả sau khi duyệt và về đúng đơn khi quay lại danh sách. |
| Bản build production | PASS. Không chứa dữ liệu hoặc nhãn của màn hình mẫu. |
| Trạng thái hệ thống | PASS với backend Docker đang chạy. Trạng thái mất kết nối được giả lập bằng phản hồi 502 trong trình duyệt. |
| Backend, `verify` native, screen reader thật, người dùng thật, build lại Docker | NOT RUN |

**Ô ngày:** owner quyết định dùng định dạng cố định dd/mm/yyyy, đã làm trong mục bên trên. [Ảnh chụp](docs/evidence/jf2-ui-review/)

## 2026-12-24 · Docker dev trên máy cá nhân

Owner chạy Compose trên máy cá nhân với Docker 29.9.3 và xem trang trạng thái qua trình duyệt. Agent kiểm tra container đang chạy. Đây là lần đầu Docker build/runtime của dự án được thực hiện.

| Kiểm tra | Kết quả |
| --- | --- |
| Build và khởi động | PASS. Ba service db, backend, frontend đều healthy. Trang `/` hiển thị **Hệ thống sẵn sàng**. |
| Database | PASS. PostgreSQL 17.12, Flyway V1 thành công, role `jinflow_app` không phải superuser. |
| Đường dẫn | PASS. Ba endpoint kỹ thuật trả 200 `UP`. `/actuator/env` và một đường dẫn `/api` ngoài danh sách trả 404 tại Nginx. |
| Cô lập | PASS. Chỉ frontend mở cổng, trên `127.0.0.1:5174`. Backend và frontend chạy bằng user không phải root. |
| Dừng, khởi động lại và giữ dữ liệu, mất database, CI runner, image scan | NOT RUN |

## 2026-12-24 · JF.0b

**JF.0b — READY FOR OWNER REVIEW.** Owner duyệt danh mục AP, thứ tự phase, sáu quyết định OPEN-01, 02, 08–11 và cho phép thực hiện Spike. Mốc đề xuất bên dưới ghi trạng thái trước khi owner duyệt.

| Hạng mục | Kết quả | Bằng chứng |
| --- | --- | --- |
| Duyệt song song, trả bước, rút đơn, đổi người duyệt, tranh chấp | PASS | 20 test case, 0 failure/error/skip trong ba lượt liên tiếp. [Báo cáo](spikes/jf0b-approval/REPORT.md) |
| Lỗi danh sách người duyệt song song bị tra lại | Đã sửa trong Spike | Test lỗi trước khi sửa và PASS sau khi sửa |
| Môi trường | PASS | Windows, Oracle Java 21.0.8, Maven 3.9.11, PostgreSQL 17.5, cluster tạm trên loopback đã xóa. Service PostgreSQL có sẵn trên máy được giữ nguyên |
| PostgreSQL 17.12, Compose, HTTP, multi-node, build ứng dụng | NOT RUN | Ngoài phạm vi hoặc chưa có môi trường trên máy này |

Không thay đổi mã trong `apps`. JF.2 tiếp tục chờ nghiệm thu, JF.3 chưa mở.

## 2026-12-24 · Đề xuất phạm vi nền tảng duyệt đơn

Owner nêu mục tiêu xây JinFlow thành nền tảng cùng nhóm Intra-mart workflow, tối ưu nghiệp vụ duyệt đơn, và cho phép cập nhật tài liệu. [REQUIREMENTS.md](REQUIREMENTS.md#danh-mục-năng-lực-phê-duyệt--approved) có thêm danh mục AP-01 đến AP-16 và OPEN-08 đến OPEN-11, đồng thời đổi ưu tiên của OPEN-01, OPEN-02. [ROADMAP.md](ROADMAP.md#thứ-tự-triển-khai) có đề xuất thứ tự mới cạnh roadmap hiện hành. Danh mục được soạn từ khái niệm phê duyệt phổ biến, không dùng tài liệu tham chiếu độc quyền.

Danh mục và thứ tự mới là **PROPOSED**, chờ owner duyệt. Trạng thái các phase giữ nguyên, JF.2 vẫn chờ nghiệm thu. Không thay đổi mã nguồn. Build, test và runtime **NOT RUN**. Discovery **NOT RUN**.

## 2026-12-24 · Bàn giao giữa các AI agent

Thêm [CLAUDE.md](CLAUDE.md) và [hồ sơ bàn giao](docs/ai/HANDOVER.md), liên kết từ [AGENTS.md](AGENTS.md). Đối chiếu source cho backend, frontend, Flyway và cấu hình chạy. Sửa tên component `PageSection` trong tài liệu thành `Section` theo export hiện có. Các mốc cũ bên dưới mô tả trạng thái tại thời điểm ghi. JF.2 tiếp tục chờ owner nghiệm thu, JF.3 chưa mở. Build và runtime của phiên tài liệu này là **NOT RUN**.

## 2026-12-24 · JF.2

**JF.2 — READY FOR OWNER REVIEW.** Bản xem trước, bộ thành phần dùng chung và Application Shell đã qua kiểm chứng trên Windows và Edge. Owner quyết định nghiệm thu phase và các đề xuất visual.

**JF.1 OWNER ACCEPTED**, gồm JF.1a và JF.1b, theo xác nhận khi owner mở JF.2. JF.0 tiếp tục **CONDITIONALLY ACCEPTED**.

Thêm token ở `apps/frontend/src/styles/main.css`, Shell và cấu hình navigation trong `src/app`, shared UI trong `src/components`, message keys trong `src/i18n` và Showcase trong `src/features/design-system`. Trang `/` dùng Shell và shared UI, giữ logic phân loại và gọi endpoint của JF.1b. Thêm `foundation.test.tsx`. Backend, cấu hình Vite/Nginx/Compose, script Windows, môi trường PostgreSQL và npm lockfile tiếp tục dùng baseline JF.1.

Bản xem trước **PROPOSED** dùng xanh `#2563EB`, Segoe UI/system, lưới 4 px, bo 6/8/12 px, header 60 px, sidebar 192/224 px, bottom navigation dưới 768 px và bảng 48/36 px. Owner review các giá trị này, cách phân cấp hành động và visual trạng thái trên bản chạy. Sidebar collapse, taxonomy nghiệp vụ và Workspace context là **OPEN**. Discovery với 3–5 người dùng là **NOT RUN** và vẫn là điều kiện trước khi chốt navigation, interaction nghiệp vụ và Pilot. [Đề xuất và kịch bản](DESIGN_SYSTEM.md)

### Checklist JF.2

| ID | Kết quả | Bằng chứng |
| --- | --- | --- |
| JF2-01 | PASS | Đọc yêu cầu, tài liệu baseline, cấu trúc repo và Git status trước khi sửa. `main` chưa có commit. |
| JF2-02 | PASS | Owner xác nhận JF.1a, JF.1b và JF.1 tổng thể. |
| JF2-03 | PASS | Giữ sắc xanh, Light Mode, logo workflow, sidebar/header desktop, bottom nav mobile, tiếng Việt và compact table. |
| JF2-04 | PASS | Discovery ghi NOT RUN kèm kịch bản cho nhân viên, quản lý và HR. |
| JF2-05 | PROPOSED | Palette, chữ, kích thước, density và variant chờ owner review. |
| JF2-06 | PASS | Token màu ngữ nghĩa và cặp chữ/nền cho trạng thái. |
| JF2-07 | PASS | Segoe UI/system hỗ trợ tiếng Việt, kiểm dấu và xuống dòng trong Edge. |
| JF2-08 | PASS | Spacing, bo góc, depth, focus, layer, điểm gãy và các kích thước Shell dùng chung. |
| JF2-09 | PASS | Hai trang chạy Light Mode. |
| JF2-10 | PASS | Giữ biểu tượng workflow và tên JinFlow. |
| JF2-11 | PASS | Header, điều hướng và vùng main chung cho hai route. |
| JF2-12 | PASS | Header và link logo hỗ trợ desktop/mobile. |
| JF2-13 | PASS | Sidebar hiển thị group, mục hiện tại và link thật. |
| JF2-14 | PASS | Sidebar và bottom nav đọc cùng `navigation.ts`. |
| JF2-15 | PASS | Nhóm Hệ thống và Phát triển, có cấu trúc để thêm nhóm module. |
| JF2-16 | PASS | Link có icon, nhãn và active state, mục trạng thái cao ≥44 px ở 360 px. |
| JF2-17 | PASS | Header trang, section, toolbar, breadcrumb và ví dụ list/detail/form/settings. |
| JF2-18 | PASS | Button, IconButton, loading/disabled, dropdown disclosure. |
| JF2-19 | PASS | Native controls, field wrapper, helper, invalid và thử submit bằng dữ liệu tổng hợp. |
| JF2-20 | PASS | Card, Badge, StatusBadge, Separator, Tabs, Table, Pagination và Tooltip. |
| JF2-21 | PASS | Alert, Spinner, Skeleton, Loading/Empty/Error và Toast. |
| JF2-22 | PASS | Dialog, ConfirmationDialog, Sheet và Popover dùng trình duyệt. |
| JF2-23 | PASS | Hai density, đổi trang và cuộn trong vùng bảng. |
| JF2-24 | PASS | Nhãn trạng thái bằng chữ kèm tone dùng chung. |
| JF2-25 | PASS | Trạng thái loading, trống và lỗi hiển thị trong Showcase. |
| JF2-26 | PASS | Edge ở 360/390/768/1024/1280/1440 px. |
| JF2-27 | PASS | Tab, Shift+Tab, Enter, Space, Escape, mũi tên, skip link và focus trả về nút mở dialog. |
| JF2-28 | PASS | Kiểm tra semantic roles, tên nhãn, focus, reflow, kích cỡ chạm, reduced motion và 10 cặp màu chữ. Screen reader thật NOT RUN. |
| JF2-29 | PASS | HTML tiếng Việt và message keys cho nội dung dùng chung. |
| JF2-30 | PASS | `/dev/ui` hoạt động trong Vite development. |
| JF2-31 | PASS | Production preview chuyển `/dev/ui` về `/`. Không thấy navigation, route hay chuỗi demo đã kiểm trong JS production. |
| JF2-32 | PASS | Readiness UP, mất backend, database DOWN và phục hồi qua Retry. Timeout và payload sai có regression test. |
| JF2-33 | PASS | Ba endpoint kỹ thuật hoạt động. Các route kiểm thử ngoài allowlist không proxy và backend trả 403. |
| JF2-34 | PASS | Typecheck, ESLint và Prettier qua verifier. |
| JF2-35 | PASS | 19 test Vitest qua, gồm 13 regression và 6 test foundation mới. |
| JF2-36 | PASS | Vite production build thành công và kiểm bằng Edge. |
| JF2-37 | PASS | `build`, `start`, `verify` và `stop` trên Windows. Maven 4 unit + 6 integration qua. Fingerprint Flyway giữ nguyên. |
| JF2-38 | PASS | Không thêm dependency. Lockfile cùng hash. npm audit báo 0 advisory khớp và giữ MIT notice. |
| JF2-39 | PASS | Bổ sung quy tắc chung vào AGENTS và DESIGN_SYSTEM. |
| JF2-40 | PASS | Cập nhật tài liệu, checklist owner, ảnh chụp thật và log cục bộ. |
| JF2-41 | PASS | Giữ phạm vi JF.2. JF.3 NOT STARTED. |

**NOT RUN:** người dùng thật, screen reader thật, Docker build/runtime và CI runner. Còn **OPEN** các điều kiện JF.0/JF.1 về quyền tenant HTTP, migration/runtime roles, hạ tầng production, Flowable DDL/upgrade/restore, production SBOM và image scan. [Bằng chứng JF.2](docs/evidence/jf2/verification.md) · [Checklist owner](README.md#checklist-nghiệm-thu-trên-trình-duyệt)

## 2026-12-24 · JF.1b

**JF.1b — OWNER ACCEPTED**, theo xác nhận khi owner mở JF.2. Dùng lại frontend, backend và dữ liệu hiện có.

Triển khai frontend trạng thái, npm lockfile, proxy chính xác ba endpoint, kiểm thử UI, cleanup receipt theo ID, Git ignore theo đường dẫn, lệnh Windows `check/build/start/verify` và Compose dev. Lệnh `stop` trong terminal cung cấp đường tắt dừng stack có kiểm soát. Lượt thử tách nhóm process khiến PostgreSQL thoát sớm trong terminal kiểm thử. Đã quay lại cách khởi động `pg_ctl` ổn định và xác nhận Flyway fingerprint giữ nguyên sau phục hồi. Kiểm tra tĩnh phát hiện digest PostgreSQL bị chép sai, đã thay bằng metadata registry đã đối chiếu.

[Bằng chứng JF.1b](docs/jf1b-evidence.md) · [Hướng dẫn nghiệm thu](README.md#checklist-nghiệm-thu-trên-trình-duyệt)

| ID | Trạng thái | Bằng chứng |
| --- | --- | --- |
| JF1B-01 | PASS | Windows không admin, PowerShell Restricted, port và các nguồn Maven/npm/shadcn được kiểm tra. Registry truy cập qua phiên có quyền mạng. |
| JF1B-02 | PASS | Cleanup receipt theo ID, giữ nguyên 2 receipt cũ sau hai lượt regression. |
| JF1B-03 | PASS | Bảo vệ secrets, DPAPI, dữ liệu và build. Source package tên credentials/secrets vẫn hiện trong Git. |
| JF1B-04 | PASS | Cấu trúc frontend theo feature. |
| JF1B-05 | PASS | npm ci từ lockfile, pin phiên bản và kiểm tương thích bằng build. |
| JF1B-06 | PASS | Vite khởi động và Edge mở trang local. |
| JF1B-07 | PASS | TypeScript strict và typecheck. |
| JF1B-08 | PASS | ESLint và Prettier. |
| JF1B-09 | PASS | 13 test frontend. |
| JF1B-10 | PASS | Vite production build. |
| JF1B-11 | PASS | Tailwind và nút shadcn/ui render trên Edge. |
| JF1B-12 | PASS | Route gốc, client relative URL và thông điệp tiếng Việt hoạt động. |
| JF1B-13 | PASS | Vite từ chối khi cổng 5173 đã có listener. Kiểm thực tế ba endpoint và đường dẫn gần giống ngoài allowlist. |
| JF1B-14 | PASS | Edge gọi backend thật qua Vite và nhận correlation ID. |
| JF1B-15 | PASS | Readiness HTTP 200 UP hiển thị sẵn sàng. |
| JF1B-16 | PASS | Dừng Java, proxy HTTP 502 và UI báo mất kết nối. |
| JF1B-17 | PASS | Dừng PostgreSQL, readiness 503 DOWN, liveness 200 và UI báo chưa sẵn sàng. |
| JF1B-18 | PASS | Test loading, timeout, invalid response, cancellation và retry. |
| JF1B-19 | PASS | 4 Surefire và 6 Failsafe đạt trên cluster riêng. |
| JF1B-20 | PASS | Backend allowlist, deny mặc định và probe proxy ngoài scope. |
| JF1B-21 | PASS | Khởi động Windows native không cần Docker hoặc Admin. |
| JF1B-22 | PASS | Đọc DPAPI hiện có. Rà log và frontend bundle theo các credential hiện có cho kết quả không khớp. |
| JF1B-23 | PASS | Maven/npm build, verifier, native start/stop và cleanup khi backend khởi động lỗi. |
| JF1B-24 | PASS | Recovery Java/PostgreSQL, retry và Flyway fingerprint giữ nguyên. |
| JF1B-25 | PASS | Edge thực tế, desktop, 360 px và focus bàn phím. Non-IT user testing vẫn NOT RUN. |
| JF1B-26 | PASS / NOT RUN | Docker configuration và kiểm tra tĩnh PASS. Docker build/runtime NOT RUN. |
| JF1B-27 | PASS / NOT RUN | Verifier chạy local PASS. CI provider OPEN và CI runner NOT RUN. |
| JF1B-28 | PASS | npm audit snapshot và metadata license của 274 entry lockfile. Image scan và nghĩa vụ release vẫn OPEN. |
| JF1B-29 | PASS | Báo cáo, hướng dẫn nghiệm thu và evidence đã lọc. |
| JF1B-30 | PASS | Scope giữ ở foundation JF.1b. |

**Tiếp tục theo dõi:** CI provider, lịch discovery với người dùng, production hosting, migration/runtime roles, Flowable DDL/upgrade/restore, HTTP tenant isolation, RLS, multi-node và các điều kiện Pilot của JF.0.

## 2026-12-23 · JF.1a

Owner nghiệm thu **JF.0 có điều kiện** và cho phép thực hiện JF.1a. JF.1b chưa bắt đầu. Baseline phát triển giữ Java 21, Maven 3.9.16, Spring Boot 4.1.4, Flowable OSS 8.0.0, PostgreSQL 17.12 và Flyway OSS 12.4.0.

**JF.1a — READY FOR OWNER REVIEW.** Chờ owner nghiệm thu.

### Preflight và thay đổi

| Mục | Hiện trạng đã kiểm tra |
| --- | --- |
| Windows và quyền | Windows 11 x64, build 26200. Process không thuộc nhóm Administrator. Thử đọc/ghi workspace thành công. Giữ nguyên chính sách hệ thống. |
| Java/Javac | Oracle 21.0.12.1 trên PATH tại `%ProgramFiles%\Common Files\Oracle\Java\javapath`. Build dùng Corretto 21.0.13.1.2 ở `JinFlow-Local/tools/jdk21.0.13_1/bin`, ngoài repo. |
| Maven | 3.9.16 tại `JinFlow-Local/tools/apache-maven-3.9.16/bin/mvn.cmd` và Maven Wrapper 3.3.4, tải thành công bản 3.9.16 đã pin checksum. |
| Git | 2.56.0.windows.2 tại `%LOCALAPPDATA%\Programs\Git\cmd\git.exe`. Workspace ban đầu chưa có Git. Đã bổ sung ignore và khởi tạo local branch `main` trước khi thêm source. Chưa stage, commit hoặc tạo remote. |
| PostgreSQL | 17.12 ở `JinFlow-Local/tools/postgresql/bin`. Vị trí đã dùng là `D:\JinFlow-Local`. Hai cluster native mới ở `data/application` và `data/test`, lần lượt bind 55441 và 55442 trên 127.0.0.1. Database và role riêng. Đã kiểm tra port, process và đường dẫn trước khi init. Không dùng data directory JF.0. |
| Node và package manager | Node 24.22.0 và npm 11.19.1 tại `%ProgramFiles%\nodejs`, pnpm 12.26.0 tại `%APPDATA%\npm\pnpm.cmd`. Chỉ kiểm tra phiên bản để chuẩn bị JF.1b. |
| Repository dependency | Maven Central bị chặn qua proxy của sandbox mặc định. Lượt có quyền truy cập mạng theo công cụ đã tải từ Maven Central và tra cứu OSV thành công. Build kiểm tra lại dùng cache offline, không thay proxy hệ thống hay kiểm tra chứng chỉ. |

- Tạo project chính thức `apps/backend` với Maven Wrapper, Spring Boot app, profile local và test, security chain, health/status/OpenAPI, TenantContext, logging và error convention. V1 Flyway của ứng dụng thu hồi quyền schema khỏi PUBLIC. Test-only migration và BPMN nằm trong test resources.
- Tạo `infrastructure/postgresql/provision-local.psql` để cấp role và DB trên cluster trống. Credentials local do lần kiểm thử tạo được lưu DPAPI theo Windows user ngoài repo. Hướng dẫn provisioning mới dùng prompt native của PostgreSQL.
- Thêm `.editorconfig`, cập nhật `.gitignore`, AGENTS, README, ARCHITECTURE, ROADMAP, RESEARCH_SOURCES, PROGRESS và [inventory backend](docs/jf1a-dependencies.csv). Giữ requirement MVP và các quyết định OPEN của JF.0.

### Bằng chứng kiểm tra

- Từ `apps/backend`, chạy `mvnw.cmd -C -B -ntp package` và `mvnw.cmd -o -C -B -ntp -P integration clean verify` với cache portable và cấu hình hai database theo README. Build thành công. Kết quả cuối **4 unit tests + 6 integration tests, 0 failure/error/skip**. Báo cáo XML ở `apps/backend/target/surefire-reports` và `apps/backend/target/failsafe-reports`.
- Database ứng dụng ban đầu có 0 bảng trong schema `public`. JAR profile `local` chạy Flyway V1 trước khi Flowable tạo 30 bảng. Database ứng dụng không có bảng receipt test. Sau khi dừng PostgreSQL, chạy Maven clean và khởi động lại, Flyway vẫn ghi đúng một bản V1 với checksum `-1996702450` và `installed_on` `2026-12-23 16:34:18.381277`. PostgreSQL binary và file version của cluster test giữ nguyên qua build.
- JAR sau restart tiếp tục khởi tạo engine. Status, liveness, readiness, OpenAPI 3.1 và Swagger UI đều trả 200 với profile local. `/actuator/env` trả 403. Sau khi dừng database, readiness trả 503 DOWN và liveness tiếp tục 200 UP. Các process thử nghiệm đã dừng, giữ hai cluster và dữ liệu ngoài repo.
- Kiểm tra JAR chỉ chứa resource ứng dụng. Rà soát file Git, liên kết tài liệu, 157 dòng inventory và việc không còn listener trên cổng 8080, 55441, 55442. Kiểm năm log theo cả bốn credential đã tạo, không có kết quả khớp. Final logs không ghi Windows username và không còn file password tạm.
- Đã sửa import Flowable 8 trong integration test và dùng nhóm thuộc tính `spring.web.error` của Boot 4.1. Đã tắt startup-info để log cuối không ghi tên tài khoản Windows. Cơ chế `\password` yêu cầu terminal tương tác trên Windows. Lượt bootstrap tự động đã tiếp tục bằng API libpq sau khi dừng đúng tiến trình psql đang chờ prompt, giữ nguyên database mới tạo.

### Acceptance checklist

| ID | Trạng thái | Bằng chứng |
| --- | --- | --- |
| JF1A-01 | PASS | Preflight Windows, file, quyền, toolchain, cổng và repository. |
| JF1A-02 | PASS | Git local `main`, kiểm tra ignore và danh sách file chưa stage. |
| JF1A-03 | PASS | Project và package foundation, ArchUnit pass. |
| JF1A-04 | PASS | Maven Wrapper package và clean verify thành công. |
| JF1A-05 | PASS | Executable JAR profile local trả status 200. |
| JF1A-06 | PASS | PostgreSQL native, Windows process không có Administrator, role đăng nhập phi superuser, SCRAM, loopback. |
| JF1A-07 | PASS | Binary và file cluster kiểm tra bằng hash. Migration history application giữ nguyên qua clean và restart. |
| JF1A-08 | PASS | Flyway áp dụng V1 từ 0 bảng trong database application. Test database áp dụng V1 và V9000. |
| JF1A-09 | PASS | Embedded Flowable Process Engine khởi tạo trong cả local và test. |
| JF1A-10 | PASS | Restart với schema cũ thành công, đúng một bản ghi Flyway V1 cùng checksum và thời điểm. |
| JF1A-11 | PASS | BPMN fixture deploy, start, task complete và end trên PostgreSQL. |
| JF1A-12 | PASS | Rollback cả engine và receipt cùng transaction, retry commit thành công. |
| JF1A-13 | PASS | Unit test từ chối context thiếu hoặc tenant ID null. Truyền context tường minh. |
| JF1A-14 | PASS | HTTP tests cho ba route public, route test-only bị deny, Swagger bị khóa ngoài local, CORS và correlation ID. Không tạo default user. |
| JF1A-15 | PASS | 10 test, 0 failure/error/skip. |
| JF1A-16 | PASS | Ba response chỉ chứa status. Readiness xuống 503 khi ngừng DB, liveness giữ 200. |
| JF1A-17 | PASS | Compatibility, POM license và OSV đã rà soát cho 157 tọa độ Maven backend. Giới hạn ở [nguồn nghiên cứu](RESEARCH_SOURCES.md). |
| JF1A-18 | PASS | Kiểm tra wrapper, bootstrap SQL và credential local, startup, truy vấn health, build, test và shutdown. Prompt thủ công dành cho terminal tương tác. |
| JF1A-19 | PASS | Tài liệu cập nhật, JF.1 chia a/b, giữ các hạng mục JF.0 chưa xác minh. |
| JF1A-20 | PASS | JAR chỉ chứa code foundation, không mang test BPMN/DDL. JF.1b, frontend, CI và Docker mới đều ngoài change set. |

### Quyết định và giới hạn

- **OPEN:** phiên bản và cách phát hành production, role migration/runtime, chiến lược Flowable DDL/upgrade/restore. Đề xuất kiểm chứng các mục này theo môi trường rollout trước Pilot.
- Guard HTTP hiện chỉ kiểm phạm vi endpoint kỹ thuật. Chưa có resolver, membership, RBAC, RLS hoặc tenant-scoped endpoint ứng dụng. Transaction test chỉ bao phủ một DataSource và lệnh engine đồng bộ.
- JF.1b chờ owner nghiệm thu JF.1a. Sau khi được phép, đề xuất giữ Windows native làm đường chạy chính, bổ sung frontend và Docker/CI theo phạm vi JF.1b. Mời người dùng cho discovery trước khi chốt các hành vi UI và nghiệp vụ.

### Hạng mục JF.0 tiếp tục theo dõi

- **NOT RUN:** discovery với người dùng thật, kiểm thử người dùng non-IT và Docker Compose runtime của Spike.
- **OPEN:** OPEN-01 đến OPEN-07, nghĩa vụ giấy phép khi phân phối, schema upgrade/restore Flowable production, cấu hình và baseline production.
- **NOT VERIFIED:** HTTP tenant isolation đầy đủ, multi-node, RLS, security production và việc thực thi privacy ở Pilot. Làm discovery trước khi chốt UI/UX và nghiệp vụ liên quan, trong khi các quyết định còn có thể điều chỉnh.

## 2026-12-23 · JF.0

**Mốc bàn giao JF.0 — READY FOR OWNER REVIEW.** Kết quả tại thời điểm bàn giao trước khi owner nghiệm thu có điều kiện. Discovery với người dùng thật đang chờ đồng ý và tuyển người tham gia.

- Kiểm tra workspace `D:\JinFlow`. Ban đầu thư mục trống, chưa có AGENTS.md, tài liệu, source hoặc Git repository. Git có trên máy. Lệnh `git status` xác nhận workspace chưa phải repository. Java/Javac 21 và Maven trong cache khả dụng. Docker/Compose và PostgreSQL native chưa có trên PATH. WSL chưa được cài. Dùng PostgreSQL 17.12 dạng portable trong thư mục build của Spike, với database local riêng và dữ liệu tổng hợp.
- Tạo bộ tài liệu JF.0, wireframe ba màn hình, checklist privacy và ADR ghi quyết định lưu trữ đã duyệt. Đề xuất baseline JinZai một nghiệp vụ, ghi OPEN-01–07 và roadmap đến Pilot.
- Xây Spike Maven/BPMN độc lập. Phát hiện lỗi thứ tự tạo schema ở lượt đầu, khai báo Flyway chạy trước process engine và kiểm chứng trên cluster trống. Cả 10 test pass qua ba lượt với Corretto 21.0.13.1.2 và Maven 3.9.16. [Spike report](spikes/jf0-flowable/REPORT.md).
- Đối chiếu compatibility, license POM và OSV cho 115 dependency đã resolve. Rà soát văn bản hiện hành của Việt Nam, gồm sửa đổi thủ tục tại Nghị định 392. [Nguồn nghiên cứu](RESEARCH_SOURCES.md) · [Privacy checklist](docs/PRIVACY.md).
- Kiểm tra XML của Maven và BPMN, cấu trúc YAML của Compose, các liên kết nội bộ và số liệu khớp giữa inventory và kết quả test. Compose runtime chưa chạy.

## Acceptance checklist

| Tiêu chí owner giao | Trạng thái | Phạm vi bằng chứng |
| --- | --- | --- |
| Workspace inspection, clean-room và nguồn hợp pháp | PASS | Kiểm tra workspace trước khi tạo tệp. Dùng nguồn công khai và yêu cầu owner. |
| License Flowable và dependency, version compatibility và lỗ hổng đã biết | PASS | Kiểm tra upstream, BOM, inventory và OSV ở phạm vi Spike. Điều kiện đóng gói/phân phối và security của các thành phần triển khai thực tế NOT VERIFIED. |
| Spike độc lập và 10 scenario có evidence | PASS | Ba lượt kiểm tra trên PostgreSQL native. Compose runtime NOT RUN. |
| Phân công Flowable/JinFlow, Modular Monolith và multi-tenant và tenant isolation | PASS | Tài liệu đề xuất, guard Java có kết quả thực nghiệm. HTTP, RLS, async và production security NOT RUN. |
| Privacy checklist và rà soát luật sơ bộ | PASS | Nguồn chính thức và các điểm cần pháp chế xác nhận. Thực thi, đánh giá tuân thủ và điều kiện Pilot dữ liệu thật NOT VERIFIED. |
| Kế hoạch kiểm chứng người dùng, dữ liệu nghiên cứu trung thực | PASS | Bộ câu hỏi, wireframe, nhiệm vụ và chỉ số đã có. Chưa ghi nhận phản hồi. |
| Kết quả thực tế từ người dùng | NOT RUN | Chờ owner đồng ý, giới thiệu 3–5 người dùng và xin đồng ý tham gia. |
| MVP baseline, OPEN requirements, UX/UI và Design System proposal | PASS | Tài liệu sẵn để review. MVP và chi tiết UX vẫn PROPOSED. |
| Roadmap đề xuất, quality gates và bộ tài liệu nền tảng | PASS | Đủ tài liệu và đề xuất milestone. CI production NOT RUN. |
| Giới hạn code và triển khai | PASS | Code test riêng trong Spike. Chưa có source ứng dụng hoặc deploy. PostgreSQL local đã được tắt. |
| Ghi vấn đề owner cần quyết định | PASS | Xem bên dưới. |
| Owner nghiệm thu JF.0 | NOT RUN | Chờ quyết định của owner. |

## Quyết định cần owner review

1. **MVP và roadmap**. Duyệt baseline một nghiệp vụ và các cổng Pilot sớm, hoặc sửa phạm vi theo nhu cầu doanh nghiệp. Baseline gọn đưa luồng chính đến Pilot nhanh. Mở rộng làm tăng thời gian xây dựng và xác thực. Đề xuất dùng baseline làm giả thuyết cho discovery, chốt OPEN-07 và các yêu cầu Pilot trước khi triển khai liên quan.
2. **Cách dùng kết quả Spike**. Giữ làm reference test độc lập, chỉnh tiếp nếu cần thêm evidence, hoặc loại bỏ sau khi đã lưu kết quả. Reference thuận tiện tái lập nhưng cần kiểm soát vòng đời phụ thuộc. Đề xuất giữ độc lập khi owner duyệt.
3. **Kiểm chứng với người dùng**. Owner có thể mời 3–5 người đại diện sau khi đồng ý hoặc giữ discovery ở trạng thái NOT RUN nếu chưa có Pilot. Khuyến nghị tổ chức vòng ngắn trước khi chốt các giả thuyết nghiệp vụ và UX. Xem [kịch bản](DESIGN_SYSTEM.md).
4. **Kiến trúc và phiên bản**. Review adapter, transaction, tenant guard và hướng migration. Chấp thuận làm hướng thiết kế, hoặc yêu cầu kiểm thêm nếu cấu hình Pilot có async, nhiều node, RLS hoặc model do người dùng tải lên. Phiên bản production, chiến lược phát hành và pháp lý Pilot còn OPEN. Đề xuất chốt sau khi đối chiếu cấu hình thực tế và cập nhật advisory.

Đề xuất tại thời điểm bàn giao gồm build tái lập, tenant boundaries và migration sequencing. Xem trạng thái mới tại [ROADMAP.md](ROADMAP.md).
