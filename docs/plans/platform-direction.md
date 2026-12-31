# Định hướng nền tảng: mỗi doanh nghiệp một cách làm

Ngày lập 28/12/2026. Trạng thái: **PROPOSED**. Owner yêu cầu JinFlow không dừng ở nhân sự, để doanh nghiệp tự do dùng, áp dụng riêng cho từng nghiệp vụ và văn hóa của mình. Tài liệu này ghi điều đã học, nguyên tắc rút ra và thứ tự đề xuất. Chưa phase nào dưới đây được mở, trừ JF.12d và JF.12e đã triển khai.

## Điều học được

| Quan sát | Nguồn | JinFlow |
| --- | --- | --- |
| Loại đơn xếp theo nhóm, mỗi nhóm có thể có người quản trị riêng | Tên các phần trong nhãn giao diện intra-mart, [ghi chú](../../RESEARCH_SOURCES.md#jf12d-và-jf12e--nền-tảng-cho-nhiều-nghiệp-vụ) | Nhóm nghiệp vụ có từ JF.12e. Quản trị theo nhóm chờ Q2 |
| Người gửi hoặc người duyệt trước chọn người duyệt cho bước sau. Quản trị giới hạn được danh sách | [intra-mart, nút duyệt động](https://document.intra-mart.jp/library/iap/public/im_workflow/im_workflow_specification/texts/detail_guide/master_definition/node/detail_guide_7.html) · [cách chọn](https://document.intra-mart.jp/library/iap/public/im_workflow/im_workflow_user_guide/texts/apply_guide/node/apply_guide_1.html) | Chưa có, đề xuất JF.12g |
| Chọn một giá trị thì hiện thêm ô liên quan | [DingTalk, các ô của form](https://help.dingtalk.io/approval/admin-controls) | JF.12e |
| Xét nhánh từ trái sang, nhánh đầu tiên đúng thì đi | [DingTalk, duyệt theo điều kiện](https://help.dingtalk.io/approval/set-conditional-approval) | JF.12a làm giống vậy |
| Đơn mới liên kết một đơn cũ mà người gửi xem được | [DingTalk, các ô của form](https://help.dingtalk.io/approval/admin-controls) | Chưa có, đề xuất JF.12h |
| Mỗi nghiệp vụ có bảng phân quyền duyệt riêng theo mức tiền. Mức thay đổi theo thời gian nên cần phiên bản | [Tallyfy, ma trận thẩm quyền](https://tallyfy.com/delegation-of-authority-matrix-template/) | Nhánh theo mức và bản phát hành đã có. Bảng thẩm quyền dùng chung nhiều loại đơn chưa có |

Phần lớn bài so sánh phần mềm tìm được là bài của nhà cung cấp, nên không dùng làm bằng chứng về nhu cầu. Nhu cầu thật vẫn cần phỏng vấn người dùng và quy trình ở Q5 trong [kế hoạch JF.12](jf10-jf12.md#cần-owner-xác-nhận-trước-khi-viết-mã).

## Nguyên tắc

1. **Lõi không biết nghiệp vụ.** Lõi duyệt chỉ biết người, bước, hạn và quyền. Thanh toán, hợp đồng hay sự cố là cấu hình, không phải mã.
2. **Mẫu là điểm bắt đầu, không phải khuôn.** Mẫu nào cũng sửa được mọi thứ và chạy được ngay với sơ đồ tổ chức.
3. **Nói bằng lời của công ty.** Tên nhóm, tên bước, tên ô và mô tả do công ty đặt.
4. **Bật từng nghiệp vụ một.** Phòng này dùng trước, phòng khác dùng sau, không ảnh hưởng nhau.
5. **Tự do nhưng không hỏng.** Không cấu hình nào tạo được đơn không có người duyệt, người tự duyệt đơn của mình, hoặc làm lộ dữ liệu giữa các công ty.
6. **Hệ thống không quyết định thay người.** Quá hạn thì nhắc và chuyển, không tự duyệt.

## Thứ tự đề xuất

| Phần | Nội dung | Vì sao | Cần gì từ owner |
| --- | --- | --- | --- |
| JF.12f | Chọn ai gửi được từng loại đơn. Giao quản trị theo nhóm nghiệp vụ, ví dụ Kế toán tự quản đơn của Kế toán | Từng phòng tự chủ mà không cần quyền toàn công ty | Q2 |
| JF.12g | Ô chọn người và phòng ban. Người gửi chọn người duyệt trong danh sách cho phép | Hợp công ty linh hoạt, ít cấp bậc | Có cho người gửi chọn người duyệt không |
| JF.12h | Tạo đơn từ đơn cũ, liên kết đơn đã duyệt, đặt mã số đơn theo cách của công ty | Thanh toán dẫn về đơn mua hàng | Người duyệt đơn mới có được đọc đơn liên kết không |
| JF.12b | Xem và so sánh các bản phát hành | Biết ai đổi gì trong quy trình | Không |
| JF.11 | Tìm, lọc, duyệt nhiều đơn, xuất dữ liệu | Dùng được khi có hàng nghìn đơn | Q4 |
| Sau Pilot | Gọi hệ thống khác khi đơn được duyệt, báo qua email hoặc ứng dụng chat, tệp đính kèm | Nối vào phần mềm kế toán, kho sẵn có | OPEN-03, OPEN-05 |

JF.12f thay phần "đối tượng gửi đơn" và "giao quyền từng phần" của JF.10c. Màn hình tự đặt vai trò vẫn ở JF.10c.

## Chưa làm và chưa chứng minh

- Chưa có doanh nghiệp hoặc người dùng thật nào thử các mẫu. Mức tiền và số cấp trong mẫu là ví dụ.
- Mẫu chỉ là đơn phê duyệt. Hạch toán, tồn kho, tính lương và chi tiền nằm ngoài phạm vi.
