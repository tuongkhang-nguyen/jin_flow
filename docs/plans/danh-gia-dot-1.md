# Đánh giá đợt 1, bản phác thảo JinFlow

Thử và sửa ngày 29 và 30/12/2026, bằng Edge do script điều khiển, không phải nhân viên thật. Nguồn: **[Đã thử]** hoặc **[Giả định]**.

## 1. Kết luận

**Chốt được đợt 1 về giao diện.** Cả mười góp ý và các lỗi nghiệm thu độc lập đã sửa, mọi lượt kiểm lại đều đạt. Còn chờ người dùng, điện thoại và máy in thật.

**Lượt đầu bỏ sót bốn lỗi, nay đã sửa:**

- Trang tệp đính kèm bị vỡ trong PDF, con dấu đứt đôi. Lượt đầu chỉ đếm số trang nên ghi "Đạt" là sai.
- Trên điện thoại, tờ A4 bị cắt nửa bên phải.
- Đơn chi tiền: người duyệt thay đã tham gia ở bước khác thì bước giám đốc bị bỏ qua.
- Người đã duyệt đơn vẫn có thể được giao chuyển tiền hoặc đặt hàng.

## 2. Mười ba tình huống, kết quả lượt đầu

| Tình huống | Kết quả | Bấm | Ghi chú |
| --- | --- | --- | --- |
| 1. Xin nghỉ | Đạt, cả 390 px | 9 | Ra 2 ngày, rồi 1,5 ngày |
| 2. Chặn đơn sai | Đạt cả 4 ca | 1–5 | Ngày sai mà báo thiếu ô |
| 3. Đơn nháp | Đạt | 9 | Lưu xong phải tự tìm mục "Nháp" |
| 4. Trả lại, chép, đổi ngày | Đạt | 3–8 | Gửi lại xong thì mất dấu lần trả lại, đã sửa |
| 5. Đơn #128 | Đạt, cả 390 px | 5 | Thấy ngay ai, lý do, số tiền; chưa thấy tên hàng |
| 6. Duyệt nhiều đơn | Đạt | 6 | 4 đơn bị khóa, ghi "Cần mở xem" |
| 7. Ủy quyền | Đạt | 6 | Ô ký ghi "GIÁM ĐỐC", dưới là tên trưởng phòng |
| 8. Chi 3 triệu | Đạt cả 7 ca | 16–24 | Có ca Giám đốc, Chủ tịch chuyển tiền, đã sửa |
| 9. Mua, chi ngoài ngân sách | Đạt | 14–17 | Đều qua Kế toán trưởng và Giám đốc |
| 10. Vượt đơn mua | Đạt | 9 | Người duyệt thấy "Vượt 500.000 đồng" |
| 11. Cần làm | Đạt | 2, 4 | Người gửi thấy lý do và ngày dự kiến |
| 12. Bản in | **Không đạt**, nay đạt | 2 | Lượt đầu ghi nhầm là đạt, xem mục 1 |
| 13. Tạo loại đơn | Đạt | 22 | Dễ bí ở "Rẽ nhánh", "Số tự lấy", "Ai xử lý" |

### Kiểm lại lượt 1, đều [Đã thử]

| Mục | Kết quả | Thấy gì |
| --- | --- | --- |
| 1. PDF #126, #123 | Đạt | Xem từng trang: dấu tròn, đủ mép dưới. Ở 390 px thấy trọn bề ngang tờ giấy |
| 2. Duyệt thay, 60 triệu | Đạt | Bấm duyệt tới cuối, đúng cả ba ca. Lộ thêm một lỗi và đã sửa: chưa ai được giao mà vẫn bấm được "Đã làm xong" |
| 3. Bản ký tay | Đạt | Chưa gắn bản ký thì "Đã làm xong" bị khóa. "Cần gắn lại" bắt ghi lý do |
| 4. Trùng hóa đơn, chung đơn mua | Đạt | Cảnh báo và bắt ghi lý do. Đơn sau trừ 6.000.000 đồng đang chờ |
| 5. Trả lại rồi gửi lại | Đạt | Đủ hai lượt, giữ ngày tạo, đánh dấu đúng ô đã sửa |
| 6. Đã xử lý | Đạt | Đơn vừa duyệt hiện ngay, cả duyệt hàng loạt. Chỉ xem và in |

### Kiểm lại các lượt sau, đều [Đã thử]

Các lượt trước đạt: phép năm, nộp hộ quá phép, giấy tờ nghỉ ốm, ô ký duyệt thay, người duyệt không thấy số phép, thời gian nghỉ chọn bằng danh sách, bước chi tiền phải xác nhận, màn hình "Ai duyệt" làm lại (thêm Kế toán trưởng 2 thao tác, Giám đốc từ 20 triệu 5 thao tác). Lượt chốt ngày 30/12/2026:

| Mục | Kết quả | Thấy gì |
| --- | --- | --- |
| 1. Mua 0 đồng, cần ngày 01/01/2020 | Đạt | Không gửi được, ô ngày và bảng tiền báo lỗi riêng |
| 2. Làm thêm giờ | Đạt | 90 giờ và ngày 20/12 bị chặn. Ngày 27/12, 3 giờ gửi được khi có lý do trễ |
| 3. Tạm ứng | Đạt | "Phải từ Ngày cần tiền, 20/01/2027, trở đi" |
| 4. Mua 4,4 triệu | Đạt | Vượt ngân sách Đào tạo: bắt ghi lý do, có Giám đốc. Ngân sách còn đủ: không có Giám đốc |
| 5. Giang nhờ Mai, tối đa 100 triệu | Đạt | 60 triệu: Mai duyệt thay. 120 triệu: Đinh Công Thành. An và Quân không có trong danh sách |
| 6. Đặt cùng một phòng | Đạt | 10:00 bị chặn, 10:30 gửi được. Hủy đơn đầu thì đặt lại được |
| 7. Xin đóng dấu | Đạt | Người duyệt mở được tệp, tệp nằm trong "In những gì" |
| 8. Trọn luồng 18 loại đơn | Đạt | Đều tới bước cuối. Hợp đồng thử bằng in ra ký tay vì chưa nối chữ ký số |

## 3. Sáu vai trước khi sửa (ô không ghi [Đã thử] là [Giả định])

| Vai | Dùng ngay | Còn quay lại giấy, Excel, Zalo | Điều khiến họ từ chối |
| --- | --- | --- | --- |
| Văn phòng | Gần được | In đơn thanh toán ký tay [Đã thử] | Duyệt trên máy rồi vẫn ký giấy |
| Công nhân | Chưa | Nhắn Zalo cho tổ trưởng | Phải có tài khoản riêng |
| Trưởng phòng | Gần được | Tự ghi lại đơn đã duyệt | Duyệt xong không tìm lại được đơn [Đã thử] |
| Kế toán | Chưa | Excel dò hóa đơn trùng | Trùng hóa đơn mà không ai báo [Đã thử] |
| Nhân sự | Chưa | Giấy khám bệnh | Đơn nghỉ ốm không gắn được tệp [Đã thử] |
| Giám đốc | Gần được | Zalo khi có đơn gấp | Bị giao việc chuyển tiền [Đã thử] |

- **Chứng từ:** [Điều 19 Luật Kế toán 2015](https://caselaw.vn/van-ban-phap-luat/115612-luat-ke-toan-so-88-2015-qh13-ngay-20-11-2015-cua-quoc-hoi) yêu cầu chứng từ chi tiền được người duyệt chi và kế toán trưởng ký trước khi thực hiện. Chưa đối chiếu bản sửa đổi, cần kế toán hoặc pháp chế xác nhận.
- **Duyệt thay:** luôn ghi tên người bấm, trước đây nhờ được cả nhân viên, không giới hạn số tiền [Đã thử]. Nay chỉ nhờ được người quản trị cho phép, có thể đặt mức tối đa mỗi đơn.
- **Lương, sức khỏe:** nay từng ô chọn được ai xem [Đã thử], nhưng mới ẩn trên màn hình, máy chủ phải tự bỏ trước khi gửi. Luật về dữ liệu sức khỏe: chưa xác minh.
- **Chưa vẽ, không phải thiếu:** gỡ đơn kẹt (đợt 2), thông báo đơn gấp (đợt 3).

## 4. Mười góp ý, vấn đề đều [Đã thử]

**Đã sửa cả mười:** 1 ký tay sau khi chuyển tiền, 2 trả tiền hai lần, 3 mất lịch sử khi gửi lại, 4 không xem lại được đơn đã duyệt, 5 câu "Bước kế toán vẫn luôn có" sai, nay còn chặn phát hành, 6 đơn nghỉ ốm không gắn được giấy tờ, 7 giám đốc bị giao chuyển tiền, 8 ô ký duyệt thay ghi nhầm chức danh, 9 câu hỏi chưa trả lời vẫn duyệt mà không nhắc, 10 đoạn văn bị cắt.

## 5. Có thể bỏ bớt

Khung "Tình hình thanh toán" khi không có đơn mua, câu "Kiểm tra lại trước khi duyệt".

## 6. Câu cần hỏi người thật

1. **Kế toán trưởng:** đơn thanh toán có phải chứng từ kế toán, có bắt buộc ký tay không? Trùng hóa đơn thì chặn hay cảnh báo?
2. **Kế toán thanh toán:** khi bạn vắng hoặc tự xin tiền, ai chuyển khoản thay? **Giám đốc:** người duyệt thay nên giới hạn bao nhiêu tiền mỗi đơn?
3. **Nhân sự:** nghỉ ốm cần giấy gì, ai được xem? Xưởng làm theo ca tính giờ nghỉ thế nào, đơn nghỉ qua hai năm trừ phép năm nào?
4. **Tổ trưởng xưởng:** công nhân tự gửi đơn hay nhờ nộp hộ? **Trưởng phòng:** đơn gấp buổi tối thì báo bằng cách nào?

## 7. Chưa thử được

Người dùng, điện thoại, máy in thật và tên tệp PDF gợi ý (trình duyệt chạy ẩn); đơn cần ký số (chưa nối nhà cung cấp). Bản in mới xem kỹ bằng mắt ở đơn thanh toán và đơn nghỉ phép.
