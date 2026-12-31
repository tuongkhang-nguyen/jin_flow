# Cần thêm ở backend

Những gì bản phác thảo đã vẽ mà mã hiện tại chưa thấy có dữ liệu. Chưa phải quyết định.

## Đợt 1

| Trên màn hình                           | Cần thêm                                                      |
| --------------------------------------- | ------------------------------------------------------------- |
| Ý kiến khi duyệt                        | Lưu ý kiến cho lượt duyệt (R4, tối đa 500 ký tự)              |
| Đặt hàng, chuyển tiền sau khi duyệt     | Bước xử lý và trạng thái "Đã duyệt, đang xử lý" (R5)          |
| Dòng tóm tắt và số tiền trong danh sách | Danh sách trả về tóm tắt nội dung, chỉ cho người đọc được đơn |
| Tên, lý do của các bước chưa tới        | Dự kiến người duyệt kèm lý do, cả khi đang điền đơn           |
| Đường đi đổi theo số tiền khi đang điền | Tính thử tuyến cho chính người gửi, chưa cần gửi đơn          |
| Nhắc người đang giữ                     | Gửi lời nhắc, có giới hạn số lần                              |
| Bạn hay gửi                             | Đếm loại đơn theo người gửi                                   |
| Ảnh đại diện                            | Lưu ảnh (R6), bản vẽ đang dùng chữ viết tắt                   |
| Lọc Quá hạn, Sắp hết và số đếm          | Đếm theo hạn ở máy chủ                                        |
| Lọc theo loại đơn có số đếm             | Đếm theo loại đơn, đi cùng lọc theo hạn                       |
| Độ rộng ô: cả dòng, nửa dòng            | Lưu trong định nghĩa loại đơn                                 |
| Chữ gợi ý trong ô                       | Lưu trong định nghĩa loại đơn                                 |
| Độ rộng cột của bảng                    | Lưu trong định nghĩa loại đơn                                 |
| Biểu tượng, màu của loại đơn            | Lưu theo loại đơn, màu mặc định theo nhóm nghiệp vụ           |
| Phòng ban người gửi trên tờ đơn         | Trả về phòng ban của người gửi khi tạo đơn                    |
| Thử đường duyệt với một người gửi       | Tính người duyệt thật cho người được chọn khi soạn loại đơn   |

## Sơ đồ duyệt, tờ đơn và bước Xem lại

| Trên màn hình                                      | Cần thêm                                                                     |
| -------------------------------------------------- | ---------------------------------------------------------------------------- |
| Bước Xử lý trên sơ đồ                              | Loại bước mới trong định nghĩa, chỉ đứng sau bước duyệt cuối (R5)            |
| Người duyệt cần kiểm tra gì                        | Lời nhắc theo từng bước, trả về cho người đang duyệt                         |
| Người gửi tự chọn người duyệt trong danh sách      | Kiểu người duyệt mới, kiểm người được chọn có trong danh sách                |
| Được trả lại, được từ chối, bắt buộc ghi ý kiến    | Lưu theo bước và kiểm tại máy chủ khi duyệt                                  |
| Người duyệt điền thêm ô của đơn                    | Quyền sửa đúng những ô đó ở đúng bước, ghi nhật ký                           |
| Không tìm được người: báo quản trị, chuyển lên     | Lưu lựa chọn theo bước                                                       |
| Bản in, dấu "Đã duyệt", hàng ô xác nhận            | Trả về chức danh, thời gian, ý kiến từng bước tại lúc duyệt                  |
| Tiêu đề phần, đoạn chữ, phần thu gọn               | Kiểu mục không cần trả lời trong định nghĩa                                  |
| Tệp đính kèm                                       | Lưu tệp, giới hạn loại và dung lượng, quyền tải theo quyền đọc đơn           |
| Chọn người, chọn phòng ban, chọn nhiều mục         | Kiểu ô mới và cách kiểm câu trả lời                                          |
| Liên kết đơn khác                                  | Kiểu ô mới, chỉ liên kết đơn mà người gửi đọc được                           |
| Dòng tiền hàng, thuế, tổng cộng và tiền bằng chữ   | Thuế suất theo bảng. Tổng để rẽ nhánh là tổng đã gồm thuế                    |
| Ngân sách: được duyệt, đã dùng, còn lại            | Dữ liệu ngân sách theo năm, chưa có trong JinFlow                            |
| Số ngày phép trước và sau                          | Số dư phép, chỉ trả về cho người gửi và Nhân sự                              |
| Số tài khoản đã lưu, giá trị điền sẵn              | Lưu tài khoản nhận tiền. Là dữ liệu cá nhân, cần xem lại PRIVACY             |
| Mã đơn dạng MH-2026-0128                           | Tiền tố theo loại đơn và số theo năm                                         |
| Tên, mã số thuế, biểu trưng công ty                | Thông tin công ty của Workspace                                              |
| Dải tóm tắt: ngày cần, ngân sách, lưu ý            | Đánh dấu ô nào là mốc ngày, quy tắc sinh lưu ý                               |
| Ai được gửi đơn: theo phòng ban                    | Phạm vi người gửi, kiểm tại máy chủ khi gửi đơn                              |
| Số người chưa có quản lý nên chưa gửi được         | Đếm khi soạn loại đơn, theo phạm vi người gửi                                |
| Câu trả lời ví dụ của mẫu                          | Lưu cùng mẫu có sẵn                                                          |

### Điều kiện trên từng bước

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Khi nào cần bước này                   | Lưu điều kiện theo từng bước: tổng tiền (từ, đến dưới), lựa chọn trên đơn, phòng ban người gửi. Trống là mọi đơn |
| Bước không cần với một đơn             | Máy chủ xét lại điều kiện khi gửi và khi gửi lại, không tin kết quả của trình duyệt. Lưu lý do bỏ qua |
| Đơn chi tiền sót bước kế toán          | Máy chủ thử mọi trường hợp mà điều kiện chia ra khi phát hành, sót thì chặn và trả về trường hợp bị sót |
| Chức vụ có nhiều người giữ             | Lưu "một người là đủ" hoặc "cần tất cả". Tìm người giữ chức vụ lúc đơn tới bước, kèm số người giữ để hiện khi soạn |
| Ô tìm người duyệt                      | Tìm không dấu theo chức vụ, phòng ban, tên người, có giới hạn số kết quả               |
| Tên bước tự đặt                        | Lưu tên và dấu cho biết người soạn đã tự sửa tên                                      |

## Tờ đơn chính thống và chữ ký

| Trên màn hình                          | Cần thêm                                                                                     |
| -------------------------------------- | -------------------------------------------------------------------------------------------- |
| Chữ ký của tôi                         | Lưu ảnh chữ ký. Là dữ liệu cá nhân: chỉ chủ nhân thêm, đổi, xóa; thu hồi quyền thì xóa       |
| Quyền xem ảnh chữ ký                   | Chỉ hiện trên đơn mà người xem đọc được, không có danh sách chữ ký cho quản trị             |
| Cách ký theo loại đơn                  | Lưu trong định nghĩa loại đơn, bản đã phát hành giữ nguyên                                   |
| Chữ ký trên đơn đã duyệt               | Chụp lại hình chữ ký tại lúc duyệt, đổi hay xóa chữ ký sau đó không làm đổi đơn cũ           |
| Duyệt thay                             | Lưu cả người bấm và người được duyệt thay, chỉ dùng chữ ký của người bấm                     |
| In để ký, Gắn bản đã ký                | Lưu bản đã ký kèm đơn, ai gắn, lúc nào, quyền tải theo quyền đọc đơn                         |
| Chữ ký số                              | Chọn và nối nhà cung cấp, lưu kết quả ký. Chưa có thì không cho duyệt loại đơn này           |
| Quốc hiệu, Kính gửi, câu cam kết       | Lưu theo loại đơn. Kính gửi mặc định lấy từ tuyến duyệt dự kiến                              |

## Gửi đơn, nghỉ phép và đối chiếu đơn mua

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Số giờ làm việc, bỏ cuối tuần và lễ    | Giờ làm việc và danh sách ngày lễ của Workspace, tính lại tại máy chủ                 |
| Khoảng thời gian nghỉ                  | Chỉ lưu ngày giờ bắt đầu, ngày giờ kết thúc và số giờ. Bình thường, Nửa ngày đầu, Nửa ngày sau, Từ giờ đến giờ là suy ra, không lưu. Đơn vị ngày hoặc giờ lưu theo ô |
| Lý do nghỉ                             | Không bắt buộc, tối đa 500 ký tự, máy chủ kiểm độ dài. Người duyệt đọc được, không đưa vào danh sách đơn và thông báo |
| Đã duyệt mua, đã trả trước, còn lại    | Số đã thanh toán theo từng đơn mua, tính tại máy chủ để hai đơn không cùng vượt       |
| Lý do vượt                             | Bắt buộc và lưu khi vượt số còn lại, trả về thành lưu ý cho người duyệt               |
| Kế toán kiểm tra mọi đơn chi tiền      | Người kiểm tra khác người chuyển tiền, kiểm khi phát hành loại đơn và khi duyệt       |
| Nháp                                   | Lưu, mở, xóa đơn nháp. Chỉ người tạo thấy, có hạn tự xóa                              |

## Hỏi đáp, duyệt nhiều, ủy quyền, đổi ngày nghỉ, nộp hộ

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Hỏi thêm, Trao đổi                     | Lưu câu hỏi và trả lời theo đơn, báo cho người được hỏi. Quản trị không đọc được      |
| Chờ trả lời, Có trả lời mới            | Trạng thái đã xem theo người hỏi. Hạn duyệt vẫn chạy                                  |
| Duyệt nhiều đơn                        | Duyệt từng đơn riêng, kiểm lại quyền từng đơn, báo đơn nào không duyệt được           |
| Đơn cần mở xem                         | Máy chủ cho biết đơn có lưu ý hoặc cần ký số                                          |
| Ủy quyền                               | Người thay, khoảng ngày, loại đơn, lý do, lúc dừng. Lưu cả hai người khi duyệt thay   |
| Không tự duyệt đơn của mình            | Kiểm tại máy chủ, gồm đơn duyệt thay và nộp hộ, rồi chuyển lên cấp trên                |
| Đổi ngày nghỉ, Hủy nghỉ                | Yêu cầu gắn đơn gốc, đi qua đúng người đã duyệt, đơn gốc còn hiệu lực tới khi xong    |
| Số ngày phép trả lại hoặc trừ thêm     | Điều chỉnh số dư phép khi yêu cầu được duyệt                                          |
| Tạo đơn giống đơn này                  | Đọc lại nội dung đơn cũ của chính mình, bỏ ô đã đổi trong bản loại đơn mới            |
| Nộp hộ                                 | Lưu người nộp và người đề nghị, cả hai đọc được đơn, người đề nghị rút được           |
| Cho phép nộp hộ                        | Lưu theo loại đơn: Không, Quản lý, Người được chỉ định. Kiểm tại máy chủ khi gửi      |
| Đơn đã duyệt, cần xử lý                | Hộp việc cho người đặt hàng, chuyển tiền và báo kết quả về người gửi                  |

## Tách người kiểm tra tiền, việc sau khi duyệt và ngày nghỉ

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Luôn cần một người khác kiểm tra       | Lưu theo bước. Máy chủ xét người gửi, người nộp hộ, người đã duyệt, cả khi làm thay   |
| Người chuyển tiền phải là người khác   | Chặn người gửi và mọi người đã duyệt đơn, rồi giao người dự phòng của bước            |
| Vì sao bước chuyển sang người khác     | Lưu lý do cùng bước, trả về trong Lịch sử                                             |
| Không còn ai phù hợp                   | Báo quản trị chọn người cho đúng bước đó. Quản trị không đọc được nội dung đơn        |
| Người gửi không có cấp trên            | Lưu lựa chọn theo loại đơn. Phân biệt với người chưa được xếp phòng ban               |
| Ghi nhận, không cần duyệt              | Đơn bỏ qua bước duyệt, sang thẳng bước xử lý                                          |
| Cần làm, Đã làm xong                   | Hộp việc cho người xử lý, ghi chú và tệp kèm theo                                     |
| Chưa làm được                          | Lý do, ngày dự kiến, báo người gửi                                                    |
| Trùng ngày nghỉ, ngày nghỉ đã qua      | Kiểm tại máy chủ theo giờ, gồm yêu cầu đổi ngày. Số ngày được gửi sau khi ốm    |

## Người dự phòng, bản ký tay, hóa đơn trùng và các lượt gửi

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Người dự phòng                         | Lưu theo bước xử lý. Không ai hợp lệ thì báo quản trị chọn người                      |
| Duyệt thay trong đơn chi tiền          | Người thay đã tham gia đơn thì bỏ việc duyệt thay ở bước đó, chuyển cấp trên, lưu lý do |
| Bản đã ký cần có                       | Lưu theo loại đơn: trước khi xử lý, hoặc sau khi xử lý và có nhắc                     |
| Chờ bản đã ký, Cần gắn lại             | Trạng thái, lý do, người yêu cầu và mọi bản đã gắn. Máy chủ chặn xử lý khi chưa có    |
| Hóa đơn đã có đơn thanh toán khác      | Tìm theo người nhận và số hóa đơn trong Workspace, kiểm lại khi gửi và khi chuyển tiền |
| Số đơn, số tiền của đơn trùng          | Quyết định người không đọc được đơn kia thì thấy những gì. Liên kết chỉ cho người đọc được |
| Vì sao thanh toán tiếp hóa đơn này     | Bắt buộc và lưu khi trùng, trả về thành lưu ý cho người duyệt                         |
| Đang chờ duyệt theo đơn mua            | Tổng các đơn thanh toán khác chưa trả tiền, tính và giữ chỗ tại máy chủ               |
| Lượt 1, Lượt 2, ngày gửi lại           | Một đơn có nhiều lượt gửi, mỗi lượt giữ nội dung và các bước duyệt, không ghi đè      |
| Đã sửa sau khi trả lại                 | So nội dung hai lượt theo từng ô và từng dòng bảng                                    |
| Đã xử lý                               | Danh sách đơn tôi từng duyệt, trả lại, từ chối, làm xong. Lọc theo ngày, người gửi, loại |
| Còn 120 ký tự, Dài quá 350 ký tự       | Giới hạn độ dài theo ô, máy chủ từ chối chứ không tự cắt                              |

## Nghỉ theo giờ, giữ phép và thông tin riêng

- **Máy chủ phải tự bỏ số phép còn lại và nội dung ô bị giới hạn trước khi gửi về trình duyệt,** không chỉ ẩn trên màn hình. Tên tệp, tóm tắt, phần so sánh hai lượt và nhật ký cũng vậy.
- **Máy chủ tính lại số giờ và giữ phép khi gửi,** để hai đơn gửi cùng lúc không vượt số còn lại. Trả lại, từ chối, rút đơn thì nhả ra.
- **Giờ làm việc riêng cho từng ca hoặc bộ phận,** và phép theo từng năm khi đơn nghỉ qua hai năm. Bản phác thảo mới có một lịch chung và một số phép.

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Người duyệt không thấy số phép         | Không trả về số phép, cũng không trả về đủ hay không đủ, cho ai ngoài người gửi và Nhân sự |
| Nhân sự cần kiểm tra lại đơn này       | Kiểm lại số phép lúc duyệt, chặn duyệt và báo Nhân sự. Quyết định ai nhận khi có nhiều người |
| Người duyệt thấy số phép còn lại       | Lưu theo loại đơn, mặc định tắt                                                       |
| Ai xem được ô này                      | Lưu theo ô. Chỉ người gửi và người xử lý được đọc, cả khi tải tệp                     |
| Gắn thêm giấy tờ sau khi gửi           | Chỉ người gửi, chỉ ô được phép, ghi nhật ký, không chạy lại tuyến duyệt               |
| Nhân sự thấy đủ số phép                | Quyền xem số phép, bản phác thảo đang dựa vào phòng Nhân sự                           |
| Đổi ngày nghỉ                          | Giữ thêm phần chênh so với đơn gốc, trả lại hoặc trừ khi được duyệt                   |
| Bước này chi tiền của công ty          | Lưu theo bước. Phát hành thì phải có kế toán kiểm tra, người làm khác người gửi và người duyệt |
| Bước này không chi tiền                | Lưu lý do, người xác nhận và lúc xác nhận theo phiên bản loại đơn. Tên bước giống chi tiền mà chưa bật và chưa có lý do thì máy chủ chặn phát hành |

## Giới hạn của ô, ngân sách, ủy quyền và đặt chỗ

- **Máy chủ phải tự kiểm lại mọi giới hạn dưới đây khi gửi và khi gửi lại,** không tin kết quả của trình duyệt. "Hôm nay" lấy theo giờ của Workspace.
- **Giữ chỗ phòng, ngân sách và phép phải an toàn khi hai người gửi cùng lúc:** chỉ một đơn giữ được phần cuối, đơn kia nhận câu báo rõ. Từ chối, rút, hủy thì nhả ra.
- **Danh sách xe, phòng, thiết bị cần màn hình quản lý:** tên, số chỗ, đang dùng hay ngừng. Bản phác thảo đã có ở Loại đơn, mục Danh mục dùng chung (xem Đợt 2).

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Được chọn ngày nào, Không sớm hơn ô    | Lưu theo ô và theo cột của bảng. Đơn cũ mở ra xem thì không kiểm lại                   |
| Nhận trễ tối đa, Vì sao đăng ký trễ    | Số ngày lưu theo ô. Lý do bắt buộc và lưu khi ngày đã qua                              |
| Nhỏ nhất, Lớn nhất, Phải lớn hơn 0     | Lưu theo ô, theo cột và theo tổng tiền của bảng                                       |
| Đang chờ duyệt của ngân sách           | Tổng các đơn mua đang chờ dùng chung ngân sách, tính và giữ tại máy chủ               |
| Hoặc khi vượt ngân sách                | Lưu cùng điều kiện của bước. Xét lại khi gửi, lưu số vượt và lý do                     |
| Được duyệt thay                        | Quyền do quản trị bật cho từng thành viên, kiểm khi tạo ủy quyền và khi duyệt thay    |
| Tối đa mỗi đơn                         | Lưu theo ủy quyền. Đơn vượt mức chuyển cấp trên của người vắng mặt, lưu lý do         |
| Giờ đã có người đặt                    | Chỉ trả về giờ và tên người đặt, không trả về mục đích                                |
| Đã giữ chỗ, Hủy đặt chỗ                | Chặn trùng giờ trong cơ sở dữ liệu. Người đặt hủy được trước giờ dùng                 |

## Bản in

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| In kèm tệp, đánh số trang liền         | Máy chủ ghép tờ đơn và tệp đính kèm thành một PDF, đánh số trang liền cả bộ           |
| Tệp và đơn mua liên quan               | Chỉ in tệp và đơn liên quan mà người xem có quyền đọc                                 |
| Tệp không đọc được                     | Có mật khẩu, bị hỏng hoặc quá lớn thì báo và bỏ qua, không làm hỏng cả bộ             |
| Số trang của từng tệp                  | Đếm lúc tải lên, trả về cùng danh sách tệp                                            |
| Xem tệp ngay trên đơn                  | Trang xem trước của PDF và ảnh                                                        |
| Tệp Word, Excel                        | Đổi sang PDF là việc để sau, hiện người dùng mở tệp để in riêng                       |
| Lịch sử duyệt khi in                   | Trả về kết quả, ngày giờ, ý kiến, duyệt thay, nộp hộ, chuyển người của từng bước      |

## Đợt 2: Vận hành đơn, Thành viên, Loại đơn

- **Máy chủ phải bỏ nội dung đơn trước khi trả về cho quản trị:** tiêu đề riêng, số tiền, câu trả lời, tệp, lý do, ý kiến, trao đổi, số phép. Áp dụng cho danh sách, chi tiết, ô tìm và CSV. Bước bị bỏ qua chỉ trả về "không cần", không kèm điều kiện.
- **Mọi thao tác kiểm lại tại máy chủ lúc bấm, không tin danh sách đang hiện:** đơn có thể vừa được duyệt. Làm nhiều đơn hoặc nhiều người thì trả kết quả từng dòng.
- **Ghi nhật ký:** đổi người duyệt, tìm lại người duyệt, xuất CSV, đổi vai trò, thu hồi quyền, phát hành và ngừng loại đơn, sửa danh mục.
- **Tìm, lọc, sắp xếp, phân trang ở máy chủ** cho khoảng 1.000 người và 300 đơn đang chờ. Tìm không phân biệt dấu.

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Bốn ô số, Đang chờ ai                  | Đếm theo tình trạng, tính cả đơn chờ người gửi (gắn bản đã ký, sửa lại)               |
| Đã chờ 6 ngày                          | Lưu lúc đơn tới bước, đổi người duyệt không đặt lại                                   |
| 3 đơn kẹt vì chưa có phòng ban         | Lưu nguyên nhân kẹt và người cần sửa, gom theo nguyên nhân                            |
| Đổi người duyệt                        | Kiểm các điều cấm: người gửi, người nộp hộ, đã duyệt bước khác, chính quản trị, bước kế toán. Lưu người cũ, người mới, lý do |
| Đơn của bạn, nhờ quản trị khác xử lý   | Chặn quản trị tự đổi người trên đơn mình gửi hoặc nộp hộ                              |
| Tìm lại người duyệt                    | Tính lại người giữ bước đang chờ, giữ nguyên bước đã duyệt. Tối đa 50 đơn mỗi lần     |
| Đã nhắc lúc 09:10                      | Tối đa một lần mỗi đơn mỗi ngày, chặn tại máy chủ                                     |
| Chưa có phòng ban, Chưa có quản lý     | Đánh dấu người đứng đầu công ty để không tính là thiếu quản lý                        |
| Chọn quản lý                           | Chặn chính mình và chặn vòng, kể cả khi hai người sửa cùng lúc                        |
| Hệ quả trước khi lưu                   | Đếm đơn đang chờ giữ người duyệt cũ, ủy quyền sẽ dừng                                 |
| Thu hồi quyền                          | Chuyển đơn, trưởng phòng, quản lý, loại đơn, ủy quyền trong một lần, lỗi thì không đổi gì. Chặn chính mình và quản trị cuối cùng. Khóa phiên đăng nhập |
| Cây phòng ban                          | Phòng cha, trưởng phòng, ngừng dùng. Chặn vòng và chặn ngừng khi còn người            |
| Đổi tên phòng ban                      | Loại đơn và đơn trỏ theo mã phòng, không theo tên                                     |
| Có thay đổi chưa phát hành             | Bản nháp tách khỏi bản đang dùng. Đơn đã gửi giữ bản lúc gửi                          |
| Các bản đã phát hành                   | Lưu mọi bản, ngày, người, tóm tắt thay đổi. Dùng lại bản cũ thì tạo bản nháp          |
| Ngừng dùng, Dùng lại, Xóa bản nháp     | Ngừng thì chặn tạo mới, đơn đang chạy vẫn đi hết. Chỉ xóa bản chưa từng phát hành     |
| Cần xem lại                            | Dò lại loại đơn khi có người bị thu hồi quyền hoặc phòng ban ngừng dùng               |
| Xe, phòng họp, thiết bị chung          | Danh mục có mã riêng, ngừng dùng thì giữ lịch đã đặt và đếm số lịch còn lại           |
| Ngân sách năm                          | Số được duyệt theo năm, số đã dùng tính từ đơn, cảnh báo khi giảm dưới số đã dùng     |

## Đợt 3: Đơn phòng tôi, Để biết, Chính sách nghỉ, Nhật ký, Thông báo, Đăng nhập

- **Quyền xem do máy chủ lọc, không chỉ ẩn trên màn hình:** trưởng phòng chỉ nhận tiến trình, không nhận nội dung, trừ đơn mình duyệt hoặc được báo tin. Đơn nghỉ không trả về loại nghỉ, lý do, số phép.
- **Nhật ký và thông báo không chứa nội dung đơn:** số tiền, câu trả lời, lý do, ý kiến. Đổi số phép chỉ ghi "Đổi số phép", con số nằm ở Chính sách nghỉ.
- **Đơn giữ lịch làm việc và quy định lúc gửi.** Đổi giờ làm hoặc thêm ngày lễ chỉ áp dụng cho đơn gửi sau đó.

| Trên màn hình                          | Cần thêm                                                                              |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Chức vụ chọn từ danh sách              | Danh mục chức vụ có mã riêng, tên không trùng khi bỏ dấu và chữ hoa. Loại đơn trỏ theo mã |
| Làm kế toán, được kiểm tra đơn chi tiền | Đánh dấu trên chức vụ, thay cho nhận ra theo tên                                     |
| Kế toán trưởng không còn ai giữ        | Dò loại đơn dùng chức vụ trước khi thu hồi quyền hoặc đổi chức vụ. Lưu cả hai người trong một lần |
| Trưởng phòng Kế toán                   | Vai trò trưởng phòng suy từ phòng ban, bỏ tích tay                                    |
| Đơn phòng tôi                          | Lấy đơn của phòng và phòng con theo trưởng phòng hiện tại. Giới hạn nhắc chung với quản trị |
| Để biết                                | Bước báo tin trong loại đơn, lưu ai đã xem, lúc nào                                   |
| Nhận thông báo                         | Lưu lựa chọn từng người, chỉ cho tắt loại Để biết                                     |
| Phép từng người                        | Tính theo năm của ngày bắt đầu nghỉ. Trả riêng đã duyệt và đang chờ                   |
| Sắp áp dụng                            | Quy định theo ngày áp dụng, đếm trước số người bị đổi số phép                         |
| Lịch và loại nghỉ                      | Giờ sáng, giờ chiều, ngày làm trong tuần, ngày lễ, nghỉ bù. Mỗi lần đổi là một bản mới |
| Loại nghỉ                              | Có trừ phép không, có cần giấy tờ không, có gửi sau ngày nghỉ được không               |
| Nhật ký: trước và sau                  | Lưu giá trị cũ, giá trị mới, lý do quản trị ghi. Chỉ thêm, không sửa, không xóa        |
| Thông báo mới                          | Có câu hỏi, có trả lời, cần gắn bản đã ký, được ủy quyền, được bàn giao, chưa làm được |

## Lượt 1 sau rà soát nghiệp vụ: tên gọi, phân quyền, quy trình

Tên trên màn hình đã đổi, các mục ở trên vẫn ghi tên cũ: Vận hành đơn thành **Gỡ đơn kẹt**, Để biết thành **Đơn được báo tin**, Ủy quyền thành **Nhờ duyệt thay**, Chính sách nghỉ thành **Phép năm và lịch làm việc**, Thu hồi quyền thành **Nghỉ việc và bàn giao**, Workspace thành **Công ty**.

- **Mọi điều cấm phải chặn ở máy chủ, không chỉ ẩn nút:** không ai tự sửa phép, vai trò, phòng ban, chức vụ hay quản lý của chính mình; người giữ Quản trị hệ thống không giữ thêm Kiểm soát.
- **Xác nhận đường duyệt:** máy chủ giữ bản đang dùng cho tới khi có người đồng ý. Người đề nghị không tự đồng ý được.

| Trên màn hình                    | Cần thêm                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| Kiểm soát, Xem toàn công ty      | Hai vai trò mới. Kiểm soát chỉ đọc Nhật ký. Xem toàn công ty đọc nội dung đơn chi tiền, đơn khác chỉ có tiến trình |
| Đơn phòng tôi                    | Trưởng phòng đọc được đơn chi tiền của phòng và phòng con. Đơn nghỉ vẫn chỉ trả tiến trình   |
| Đơn chi tiền                     | Đánh dấu trên loại đơn: có bước chi tiền hoặc có kế toán kiểm tra                            |
| Phép năm và lịch                 | Nhân sự sửa được phép, ngày vào làm, ngày lễ. Phép của người Nhân sự do quản trị sửa         |
| Chờ xác nhận đường duyệt         | Bản chờ, người gửi, người trả lời, lý do không đồng ý, lấy lại để sửa. Ghi nhật ký từng việc |
| Tạm khóa tài khoản               | Trạng thái riêng, khác nghỉ việc: dừng phiên đăng nhập, giữ chức vụ và đơn, mở khóa được. Đơn mới lên cấp trên |
| Báo cáo sự cố                    | Đơn không có bước duyệt, giao thẳng người khắc phục. Người báo xác nhận xong, hoặc mở lại kèm lý do |
| Cùng ngày có người nghỉ          | Trả tên và ngày nghỉ của người cùng phòng, không trả loại nghỉ, lý do                        |
| Mã loại đơn                      | Mỗi loại một mã riêng, không trùng trong công ty. Đơn đã gửi giữ số cũ khi đổi mã            |
| Lý do được báo tin               | Lưu trên bước báo tin của loại đơn                                                           |

## Lượt 2: quyết toán tạm ứng, nhận hàng, tra cứu, bảng nghỉ

- **Một đơn tạm ứng chỉ có một quyết toán đang chạy hoặc đã xong.** Máy chủ phải giữ điều này cả khi hai người gửi cùng lúc. Quyết toán bị từ chối hoặc đã rút thì tạm ứng mở lại.
- **Quyền đọc kiểm ở máy chủ:** Tra cứu đơn chi tiền chỉ trả dữ liệu cho kế toán và người Xem toàn công ty. Nghỉ và làm thêm giờ chỉ trả cho Nhân sự. Quản trị hệ thống không đọc được cả hai.
- **Xuất Excel tạo ở máy chủ,** theo đúng quyền và bộ lọc, ghi nhật ký người xuất, số dòng, các cột.

| Trên màn hình                  | Cần thêm                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| Quyết toán tạm ứng             | Loại đơn gắn với đơn tạm ứng của chính người gửi. Máy chủ tự tính số đã ứng, đã chi, chênh lệch |
| Chi quá, thiếu số hóa đơn      | Bắt buộc lý do, kiểm lại lúc gửi                                                              |
| Hạn hoàn ứng                   | Nhắc theo lịch từ 7 ngày trước hạn và khi quá hạn. Mỗi đơn tối đa một lần nhắc mỗi ngày        |
| Xác nhận đã nhận hàng          | Bước giao cho người gửi. Lưu từng lần nhận, phần còn thiếu, ai xác nhận, lúc nào               |
| Đối chiếu khi thanh toán       | Tình trạng nhận hàng của đơn mua. Chưa nhận thì cảnh báo, không chặn, vì có thể là đặt cọc     |
| Nơi nhận tiền                  | Danh mục nhà cung cấp có mã riêng, để lọc và cộng không lệch vì gõ khác tên                    |
| Đã trả, đang chờ trả           | Chỉ cộng thanh toán và tạm ứng, không cộng đơn mua, để khỏi tính hai lần                       |
| Nghỉ và làm thêm giờ           | Cộng giờ theo tháng của ngày nghỉ, ngày làm thêm. Đơn vắt qua hai tháng thì tách theo từng ngày |
| Ghi vào bảng công nhiều đơn    | Xử lý từng đơn, trả kết quả từng đơn, đơn đã ghi rồi thì bỏ qua                                |
