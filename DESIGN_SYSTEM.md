# JinFlow Office Productivity Design

## APPROVED

Modern Enterprise cho người dùng văn phòng. Xanh dương, Light Mode V1, mật độ vừa và compact mode cho bảng HR/Admin. Giữ logo workflow hiện tại. Desktop có header phía trên và một sidebar bên trái chia nhóm theo module. Mobile dùng điều hướng dưới cho chức năng chính và ưu tiên nhân viên, quản lý. Desktop ưu tiên HR/Admin. Responsive và accessibility là bắt buộc. Tiếng Việt trước với nền tảng i18n. Text luôn thể hiện trạng thái. Dùng ngôn ngữ văn phòng, một hành động chính mỗi màn hình. Trang chủ nghiệp vụ tương lai là Việc cần xử lý. Duyệt tối đa hai thao tác từ chi tiết, gồm xác nhận với kiểm tra quyền và kết quả. Shared Design System áp dụng toàn sản phẩm.

### Giá trị đã duyệt tại JF.2

Owner duyệt các giá trị trong bảng này ngày 24/12/2026.

| Nhóm token | Giá trị và cách dùng trong bản xem trước |
| --- | --- |
| Màu | Primary `#2563EB`, hover `#1D4ED8`, active `#1E40AF`, nền `#F8FAFC`, surface trắng, ink `#0F172A`. Surface-muted, border, control, ring, selected và disabled điều khiển các lớp và trạng thái tương tác. Info, success, warning và error có cặp chữ/nền riêng. |
| Typography | Segoe UI và system sans, chữ nội dung 16 px, chữ phụ 14 px, tiêu đề trang 24 px, tiêu đề mục 17 px. Trường nhập 16 px dưới 768 px để điện thoại không tự phóng to, 14 px từ 768 px. Dùng `rem` và cho phép chữ xuống dòng. |
| Spacing và kích thước | Lưới 4 px, vùng nội dung tối đa 1.200 px, form tối đa 576 px. Khoảng đệm trang 16/24/32 px trên mobile/tablet/desktop. Header 60 px, sidebar 224 px từ 1.024 px và 192 px từ 768 px. Header và sidebar bám màn hình từ 768 px, trừ khi cửa sổ thấp dưới 480 px. Dưới 768 px dùng thanh điều hướng tối thiểu 64 px cộng safe area. |
| Viền, bo góc, lớp và chuyển động | Bo góc 6/8/12 px cho control/panel/overlay, focus ring 2 px. Shadow giới hạn ở lớp nổi, điều hướng ở lớp 10, toast ở lớp 20, dialog dùng lớp native. Chuyển động ngắn 140 ms và hỗ trợ reduced motion. |
| Bảng | Comfortable tối thiểu 48 px, compact tối thiểu 36 px. Nút trong hàng dùng cỡ `small`, cao 32 px với chuột trên desktop và 44 px khi chạm. Hàng cao thêm theo nội dung, bảng rộng cuộn trong vùng có nhãn và có thể nhận focus. |

### Bổ sung đã duyệt tại JF.13

Riêng trang soạn loại đơn rộng tối đa 1.600 px, owner duyệt 28/12/2026 (JF13-R2). Trang bật độ rộng này bằng thuộc tính `data-wide`. Trang khác giữ 1.200 px.

## PROPOSED

Nhãn điều hướng, vị trí thao tác, ngôn ngữ trạng thái và hành vi với vai trò nghiệp vụ vẫn PROPOSED chờ discovery. Thu gọn sidebar và theme mở rộng vẫn OPEN. JF.3a đề xuất điều hướng theo vai trò, ô chọn Workspace, liên kết tài khoản và nút đăng xuất trên header. JF.3b đề xuất mục Tổ chức và Ủy quyền, đồng thời bỏ Trạng thái hệ thống khỏi thanh dưới trên điện thoại sau khi đăng nhập để giữ tối đa năm mục. Logo vẫn dẫn tới trang đó. JF.4 đề xuất một mục Đơn từ, bên trong có Cần tôi duyệt, Đơn của tôi và Quản trị đơn, nên quản trị Workspace vẫn có năm mục trên điện thoại. Dùng `ReasonDialog` cho xác nhận kèm lý do. Chọn người dùng `ColleaguePicker`, không dùng danh sách đầy đủ.

| Thành phần | Quy chuẩn kiểm thử |
| --- | --- |
| Shell và navigation | Nhóm hiện tại dùng link trạng thái hệ thống và Showcase development. Giả thuyết nghiệp vụ cho desktop/mobile gồm Workspace, Việc cần xử lý và Đơn của tôi. Vị trí focus rõ sau đổi trang. |
| Buttons và form | Một nút primary, nút phụ rõ nghĩa. Nhãn trường cố định, mô tả ngắn, lỗi gần trường và tóm tắt lỗi khi gửi. Nút đang gửi biểu thị tiến độ, hỗ trợ bàn phím. |
| Table và compact | Tiêu đề rõ, nhãn sắp xếp, ngắt dòng hoặc hiển thị danh sách trên mobile. Compact để đọc nhiều hồ sơ theo lựa chọn người dùng. Vùng thao tác mobile đề xuất 44 px. |
| Nhãn trạng thái | Chờ duyệt, Cần chỉnh sửa, Đã duyệt, Đã từ chối. Màu bổ trợ cho chữ. |
| Modal và toast | Modal xác nhận giữ focus và trả focus khi đóng. Toast báo kết quả, lỗi quan trọng có thông báo bền trên màn hình, vùng live region phù hợp. |
| Loading, empty, error | Giữ chiều cao vùng tải. Empty có hướng hành động nếu có quyền. Lỗi có cách thử lại và thông báo xung đột khi hồ sơ vừa được người khác xử lý. |
| Accessibility, responsive, i18n | Đề xuất WCAG 2.2 AA, kiểm tra keyboard, screen reader, zoom và kích cỡ 360–1440 px. Dùng message keys, định dạng ngày theo locale và quy ước timezone của Workspace. |

## Áp dụng và mở rộng

1. Dùng `PageHeader`, `Section`, `Toolbar` và `Breadcrumb` từ `components/layout` để dựng trang. Dùng `Button` hoặc `IconButton` theo mức ưu tiên, dùng nhãn truy cập cho icon, và dùng `Field` để nối mô tả/lỗi với trường.
2. Dùng `DateInput` cho mọi trường ngày, định dạng cố định dd/mm/yyyy (**APPROVED** 24/12/2026), kèm gợi ý `ui.dateHint`. Kiểm tra bằng `parseDate` và gửi dữ liệu dạng yyyy-mm-dd. Dùng `Timeline` cho tiến trình duyệt và `DetailList` cho thông tin hồ sơ. `ConfirmationDialog` mặc định là thao tác rủi ro, đặt `confirmVariant="primary"` cho thao tác duyệt. Dùng `StatusBadge` kèm chữ, `Alert` cho phản hồi bền trên trang và `Toast` cho thông báo tạm. `Dialog`/`ConfirmationDialog` trả focus cho nút mở, `Sheet` dành cho nội dung bổ sung. Tooltip bổ trợ nhãn đã rõ. Dùng `Table` với caption, header đúng scope và density do người dùng chọn khi cần.
   Từ JF.13 phần A, chờ nghiệm thu: `TabLinks` cho các tab có địa chỉ riêng, `Segments` để đổi cách xem trong cùng một chỗ, `status` của `PageHeader` cho dòng trạng thái ngắn. Lớp `page-bar` giữ tiêu đề và tab trên cùng khi cuộn, `side-pane` giữ khung bên cạnh đứng yên. Hai cột chỉ dùng từ 1.180 px (`split:`). Hộp thoại mở từ `DropdownMenu` trả focus về nút của menu.
3. Dùng palette, typography và spacing từ `apps/frontend/src/styles/main.css`. Trước khi thêm primitive hoặc variant, kiểm tra API hiện có và minh họa trường hợp dùng trong Showcase. Kiểm tra keyboard, text zoom, kích thước chạm, contrast và trạng thái loading/trống/lỗi.
4. Tập trung nội dung dùng chung ở `i18n/ui.ts`. Feature sở hữu câu chữ riêng. Giữ tiếng Việt rõ nghĩa và thử nhãn dài. Đưa dữ liệu minh họa vào Showcase/dev hoặc test.
5. Dùng Lucide 20 px cho điều hướng và 16 px cho nút, trường, action bảng và phản hồi nhỏ. Trạng thái kỹ thuật có thể dùng icon 24 px khi cần điểm nhận biết. Giữ một primary action, tránh họa tiết và biểu đồ thiếu mục đích. Ghi rõ thành phần và màn hình chịu ảnh hưởng khi đề xuất đổi token hoặc Shell cho owner.

Định hướng thuật ngữ **PROPOSED** gồm Công việc cho task, Quy trình hoặc Đơn tùy ngữ cảnh, Phê duyệt, Đang chờ, Từ chối và Không gian làm việc. Chỉ dùng thuật ngữ tenant trong tài liệu kỹ thuật. Owner xác nhận ngôn ngữ nghiệp vụ sau discovery.

## Wireframe tĩnh

Bản chạy thử của wireframe nằm ở `/dev/ui`, mục **Màn hình mẫu**, chỉ có trong development. Bố cục danh sách cạnh chi tiết, thứ tự nút và nhãn **Chờ cấp tiếp theo** là **PROPOSED**.

Nội dung là dữ liệu tổng hợp. Các trường được chọn để thử khả năng hiểu và thao tác.

```text
VIỆC CẦN XỬ LÝ             [Tạo đơn nghỉ phép]
Workspace Công ty mẫu      Việc cần xử lý | Đơn của tôi

Đơn nghỉ phép #018
Nhân viên A · 12–13/01/2027 · Chờ duyệt          [Xem]
```

```text
TẠO ĐƠN NGHỈ PHÉP
Từ ngày          [12/01/2027]
Đến ngày         [13/01/2027]
Ghi chú          [                           ] (nếu được cho phép)

[Hủy]                                      [Gửi đơn]
```

```text
ĐƠN NGHỈ PHÉP #018                             Chờ duyệt
Nhân viên A · Bộ phận mẫu · 12–13/01/2027
Tiến trình
  08:30 Nhân viên A gửi đơn
  Đang chờ quản lý xử lý

[Trả chỉnh sửa]       [Từ chối]              [Duyệt]

XÁC NHẬN DUYỆT
Duyệt đơn #018 cho kỳ nghỉ 12–13/01/2027?
[Quay lại]                                  [Xác nhận]
```

## Kiểm thử với 3–5 người dùng · NOT RUN

- Nhân viên dùng điện thoại để gửi đơn rồi tìm lại đơn và giải thích bước tiếp theo. Quản lý tìm đúng việc, xác nhận duyệt và chỉ ra kết quả. Cho quản lý trả một đơn mẫu để nhân viên sửa và gửi lại. HR dùng desktop để đối chiếu thông tin được phép xem và lịch sử.
- Trước mỗi nhiệm vụ, hỏi người dùng mong tìm tính năng trong mục nào và hiểu tên mục ra sao. Sau nhiệm vụ, hỏi bước tiếp theo là gì và yêu cầu HR tìm cùng một bản ghi ở comfortable và compact, ghi khác biệt về thời gian, nhầm hàng và khả năng đọc. Đối chiếu câu trả lời với giả thuyết điều hướng và cách diễn đạt trong wireframe JF.0.
- Người điều phối giao nhiệm vụ bằng ngôn ngữ nghiệp vụ, ghi hoàn thành độc lập/có hỗ trợ/thất bại, số thao tác từ chi tiết, chỗ dừng hoặc bấm nhầm, diễn giải nhãn và vướng mắc trên mobile. Lặp nhiệm vụ có trạng thái thay đổi để kiểm tra người dùng có nhận ra phản hồi.
- Ngưỡng đề xuất cho vòng nhỏ: ≥80% hoàn thành độc lập mỗi tác vụ chính, tất cả lượt duyệt thành công trong ≤2 thao tác từ chi tiết, ≥80% diễn giải đúng nhãn trạng thái và hoàn thành luồng mobile được giao. Báo cả tử số/mẫu số và quan sát định tính.
- Dùng mẫu ghi ngày, vai trò ẩn danh, thiết bị, tác vụ, kết quả, thao tác, lỗi/chỗ dừng và trích dẫn đã được đồng ý. Sau khi owner và người tham gia đồng ý, áp dụng các bước ở [REQUIREMENTS.md](REQUIREMENTS.md). Nguồn tiêu chí accessibility là [WCAG 2.2](https://www.w3.org/TR/WCAG22/).
