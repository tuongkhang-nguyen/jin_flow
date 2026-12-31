# Kế hoạch JF.13 · Trải nghiệm cho quản trị nghiệp vụ

Ngày lập 28/12/2026. Trạng thái: **APPROVED** 28/12/2026, gồm R1–R8 ở mục 3 theo phương án đề xuất. R5 thêm điều kiện: bước xử lý chỉ đặt sau bước duyệt cuối cùng. Phần 0 và A chờ owner nghiệm thu, [kết quả](../../PROGRESS.md#2026-12-28--jf13-phần-0-và-a).

Tài liệu này gộp ý kiến của owner sau khi dùng thử với phần rà soát dưới góc nhìn người quản trị nghiệp vụ (không phải IT). Đặt file này cùng [jf13-mockup.html](jf13-mockup.html) vào `docs/plans/`. Bản mẫu mở bằng trình duyệt, bấm được, có năm màn hình. Bản mẫu quyết định **bố cục và cách thao tác**, còn màu, chữ và thành phần thì lấy từ Design System của repo. Không chép mã HTML của bản mẫu vào ứng dụng.

## 1. Kết luận

Lõi duyệt của JinFlow đã tốt: rẽ nhánh, thời hạn, duyệt thay, chạy thử, phiên bản, khóa tranh chấp. Phần yếu là **người quản trị không nhìn thấy hệ quả của thứ mình đang cài** và **không tìm được thứ cần xử lý khi dữ liệu nhiều**. Vì vậy JF.13 làm lại màn hình trước, chỉ thêm ít khả năng mới vào lõi.

Bốn câu người quản trị phải trả lời được trong vài giây:

1. Đơn này nhân viên và người duyệt sẽ thấy như thế nào?
2. Đơn của người này, số tiền này, sẽ đi qua ai?
3. Có ai trong công ty không gửi được đơn này không?
4. Hôm nay đơn nào đang kẹt, kẹt ở ai, bao lâu rồi?

## 2. Hiện trạng đã kiểm

Cách kiểm: chạy frontend thật trong Chrome với API giả lập (236 thành viên, 187 đơn chờ), và đọc mã backend. Backend **chưa được chạy** trong lần rà soát này. Vitest hiện có: 112/112 PASS.

| # | Điều thấy được | Bằng chứng | Phần |
| --- | --- | --- | --- |
| H1 | Form thật không hiện khi đang soạn. Phần chạy thử nằm rất xa bên dưới | Mẫu Đề nghị thanh toán dài 6.525 px. Từ ô đầu tiên tới Chạy thử là khoảng 4.800 px, hơn 5 màn hình | A |
| H2 | Form trong Chạy thử không giống form thật | Chạy thử chỉ rộng nửa khung, nên bảng nhiều dòng hiện thành thẻ dọc. Nhân viên lại thấy bảng ngang | A |
| H3 | **Mất bản đang soạn.** Sửa rồi bấm Về danh sách, breadcrumb hoặc menu thì mất, không hỏi | Đã tái hiện. `TypePages.tsx` chỉ có `beforeunload`, không chặn chuyển trang trong ứng dụng | 0 |
| H4 | **Lưu nháp loại đơn mới rồi F5 thì quay về mẫu ban đầu** | Đã tái hiện. Lưu xong URL vẫn là `/types/new?template=…` | 0 |
| H5 | Sơ đồ có ba nhánh bị cắt nhánh thứ ba | Cần 802 px. Khung chỉ có 692 px ở màn hình 1366 và 766 px ở 1440 | D |
| H6 | Mọi thẻ trong sơ đồ trông như nhau, nhánh không có đường nối và chỗ nhập lại | `FlowEditor.tsx`, `StepCard` và `Fork` | D |
| H7 | Nhánh 2 ghi "từ 5.000.000 đồng", trong khi đơn từ 50 triệu đã vào nhánh 1. Không có cảnh báo nhánh không bao giờ tới được | Đọc `FormRules`, `flowDraft.ts` | D |
| H8 | Danh sách Cần tôi duyệt không cho biết số tiền, nội dung | `RequestController.Item` chỉ có tóm tắt cho đơn nghỉ phép | C |
| H9 | Dòng nào cũng có nhãn Chờ duyệt, nên nhãn không giúp phân biệt. Màn hình 1366 chỉ thấy 5 đơn | Ảnh chụp | C |
| H10 | Chi tiết đơn dồn một cột, tiến trình nằm dưới nội dung, nút duyệt ở cuối trang, bên phải để trống | Ảnh chụp | C |
| H11 | **Duyệt không kèm được ý kiến** | `Approvals.decide` trả `BAD_REQUEST` khi duyệt có `reason`. Ràng buộc `ck_approval_event_reason` (V7) cũng chặn | C |
| H12 | Thành viên, Tổ chức, Quản trị đơn, Nhật ký không có tìm kiếm, bộ lọc, sắp xếp. Trang cố định 50 dòng | Đếm control trên màn hình, `PageResult.SIZE` | B |
| H13 | Trang Thành viên không cho biết phòng ban, chức vụ, quản lý. Muốn sửa phải sang trang Tổ chức tìm lại người đó | `Memberships.Member` | B |
| H14 | Tìm đồng nghiệp phải gõ đúng dấu | `Assignments.search` dùng `lower`, gợi ý ghi "có dấu" | B |
| H15 | "Chờ từ" ở Quản trị đơn bị tính lại mỗi khi đổi người duyệt, nên che mất đơn chờ lâu | `Approvals.store` luôn đặt `updated_at = now()` | B |
| H16 | Quản trị chỉ xử lý từng đơn một. Người nghỉ việc đang giữ 30 đơn thì phải làm 30 lần | `ApprovalAdminController` | B |
| H17 | Bảy tab trộn việc cá nhân với việc quản trị | `SectionLinks` | B |
| H18 | Câu hướng dẫn sai: "đổi số cấp duyệt trong Quản trị đơn", thật ra nằm ở Chính sách nghỉ | `formCopy.ts`, `typeCopy.description` | 0 |

## 3. Owner cần chốt

Mỗi dòng có phương án đề xuất. Mục nào owner chưa trả lời thì chỉ dừng phần phụ thuộc vào nó, các phần khác vẫn làm. Ghi kết quả vào [DECISIONS](../ai/DECISIONS.md).

| Mã | Câu hỏi | Đề xuất | Cần cho |
| --- | --- | --- | --- |
| R1 | Tách menu thành **Của tôi** và **Quản trị**? Đây là đổi điều hướng đã duyệt ở JF.2 | Có. Quản trị gồm Vận hành đơn, Loại đơn, Thành viên và tổ chức, Chính sách nghỉ, Nhật ký. Trên điện thoại vẫn tối đa năm mục, phần quản trị gom vào một mục | B |
| R2 | Trang soạn loại đơn được rộng hơn 1.200 px? | Có, tối đa 1.600 px, chỉ riêng trang này | A, D |
| R3 | Quản trị có đọc được nội dung đơn không? | **Không**, giữ quy tắc DAILY. Màn hình Vận hành đơn không tìm và không lọc theo nội dung | B |
| R4 | Ý kiến khi duyệt: ai đọc được? | Mọi người đang đọc được đơn, gồm người gửi. Không bắt buộc, tối đa 500 ký tự | C |
| R5 | Thêm **bước xử lý** (làm việc, không phải duyệt)? | Có. Ví dụ duyệt mua hàng xong thì Mua hàng đặt hàng và bấm Đã xong | D |
| R6 | Ảnh thành viên: ai đổi, giữ tới khi nào? | Tự đổi ảnh của mình, quản trị đổi và xóa được. Thu hồi quyền thì xóa ảnh. Không bắt buộc, không có ảnh thì hiện chữ cái đầu | E |
| R7 | Quy mô để kiểm tra (Q4 của JF.11) | 1.000 người, 100 phòng ban, 50.000 đơn | B |
| R8 | Xuất danh sách đơn | CSV, chỉ các cột đang thấy trên màn hình, ghi nhật ký mỗi lần xuất | B |

## 4. Các phần và thứ tự

| Thứ tự | Phần | Vì sao ở vị trí này | Migration |
| --- | --- | --- | --- |
| 1 | **0** Sửa lỗi ngay | Đang làm mất công của người quản trị | Không |
| 2 | **A** Soạn form có xem trước | Điểm owner thấy khó nhất, chủ yếu là frontend | Không |
| 3 | **B** Danh sách quản trị | Thay phần Thành viên, Tổ chức, Quản trị đơn và Nhật ký của JF.11 | Có |
| 4 | **C** Danh sách đơn, chi tiết đơn, tiến trình | Người duyệt dùng hằng ngày | Có |
| 5 | **D** Sơ đồ tuyến duyệt | Cần khung trang của A | Có, nếu R5 là Có |
| 6 | **E** Ảnh thành viên | B và C đã dùng `Avatar` dạng chữ cái từ trước | Có |

Mỗi phần là một lượt nghiệm thu. Làm xong một phần thì dừng.

---

### Phần 0 · Sửa lỗi ngay

1. **H3.** Chuyển trang khi có thay đổi chưa lưu thì hỏi: Ở lại, Lưu rồi rời đi, Bỏ thay đổi. `useBlocker` của React Router cần data router, còn `main.tsx` đang dùng `BrowserRouter`. Chuyển sang `createBrowserRouter` với một route `*` bọc `SessionProvider` và `App`, giữ nguyên `<Routes>` bên trong. Test có màn hình soạn dùng `createMemoryRouter`.
2. **H4.** Lưu lần đầu xong thì thay URL thành `/types/{code}` bằng `replace`. Không tải lại trang, không mất lịch sử hoàn tác.
3. **H18.** Sửa câu hướng dẫn, có liên kết tới Chính sách nghỉ.

**Nghiệm thu:** ba cách rời trang (nút, breadcrumb, menu) và nút Back của trình duyệt đều hỏi. F5 sau khi lưu nháp mở đúng bản vừa lưu. Mỗi lỗi có một test, và test đó FAIL trên mã cũ.

---

### Phần A · Soạn loại đơn, vừa sửa vừa thấy đơn thật

Bản mẫu: màn hình **Loại đơn: soạn form**.

**Khung trang.** Chia trang dài thành bốn tab, mỗi tab có URL riêng: Thông tin chung, Form, Tuyến duyệt, Kiểm tra và phát hành. Tên loại đơn, trạng thái lưu, Hoàn tác, Làm lại và nút Kiểm tra và phát hành luôn nằm trên cùng. Hoàn tác dùng chung cho cả form và tuyến duyệt, như `History` hiện nay.

**Tab Form, hai cột.**

- **Trái, danh sách ô.** Mỗi ô là một dòng gọn: biểu tượng kiểu, tên, "Danh sách chọn · Bắt buộc". Chỉ ô đang chọn mới mở phần sửa.
- **Phải, đơn thực tế.** Đứng yên khi cuộn, đổi theo từng phím gõ. Dùng chính `FormFields` mà nhân viên dùng, không viết bản vẽ riêng. Khung đủ rộng để bảng hiện thành bảng ngang như thật.
- **Nối hai bên.** Bấm một ô bên phải thì mở đúng ô đó bên trái. Ô đang sửa được viền ở bên phải.
- **Ba góc nhìn:** Người gửi, Người duyệt, Điện thoại (khung 360 px). Góc nhìn Người duyệt dùng cùng thành phần với trang chi tiết đơn và có dữ liệu ví dụ.
- **Ô hiện theo điều kiện:** chọn thử giá trị ở form bên phải thì ô phụ thuộc hiện ra ngay. Danh sách bên trái ghi "Chỉ hỏi khi Cách trả là Chuyển khoản".
- **Thêm ô** bằng nút theo kiểu, có biểu tượng. Có Nhân bản ô.
- **Sắp xếp:** nút Lên, Xuống luôn có. Kéo thả là phần cộng thêm, dùng Pointer Events, không thêm thư viện. Nếu chưa làm kéo thả thì không hiện tay nắm.
- **Lựa chọn của danh sách:** nhập mỗi dòng một lựa chọn, dán được từ Excel. Dòng không đổi chữ phải giữ `id` cũ, vì câu trả lời đã lưu theo `id`. Đổi chữ một dòng thì vẫn giữ `id` của dòng đó.
- **Cột của bảng** sửa dạng lưới gọn, mỗi cột một dòng, thay cho mỗi cột một thẻ lớn.
- **Dưới 1.180 px:** một cột, có nút chuyển Sửa và Xem trước.

**Tự lưu.** Sau lần lưu đầu, tự lưu bản nháp khi ngừng gõ 2 giây, dùng API và `revision` hiện có. Hiện "Đã lưu lúc 14:32" hoặc "Chưa lưu được, thử lại". Gặp `STALE` thì dừng tự lưu và giữ nguyên nội dung trên màn hình. Loại đơn mới chưa có tên thì chưa tự lưu. Bản nháp người dùng không thấy, nên tự lưu là an toàn.

**Tab Kiểm tra và phát hành.** Danh sách việc cần sửa, bấm vào thì tới đúng ô hoặc đúng thẻ. Dưới đó là tóm tắt thay đổi so với bản đang dùng, viết bằng lời: "Thêm ô Mức độ gấp", "Bước 2 đổi từ Trưởng phòng sang Giám đốc". Lấy tóm tắt này làm nền cho JF.12b.

**Trang Loại đơn.** Tách thư viện mẫu sang trang Tạo loại đơn mới. Danh sách có tìm, lọc theo nhóm và trạng thái, thêm cột Đơn đang chạy và Phát hành gần nhất (ngày, người). Thêm **Nhân bản loại đơn**.

**Nghiệm thu**

- [ ] Ở 1366×768, sửa tên một ô và thấy ô đó đổi trên đơn mà không cuộn.
- [ ] Với cả 17 mẫu, xem trước ở góc nhìn Người gửi giống màn hình tạo đơn thật: cùng ô, cùng thứ tự, cùng kiểu hiện bảng.
- [ ] Gửi một đơn, sửa lựa chọn bằng cách nhập nhiều dòng rồi phát hành. Đơn cũ vẫn hiện đúng câu trả lời.
- [ ] Hai tab cùng sửa một loại đơn: tab sau được báo, không ghi đè, không mất chữ đã gõ.
- [ ] Dùng được toàn bộ bằng bàn phím.

---

### Phần B · Danh sách cho công ty đông người

Bản mẫu: màn hình **Vận hành đơn** và **Thành viên, tổ chức**. Phần này thực hiện "Nền chung" của [JF.11](jf10-jf12.md#jf11--giao-diện-cho-dữ-liệu-lớn), giữ nguyên các yêu cầu ở đó và bổ sung như sau.

**Nền chung**

- `DataList`: ô tìm, bộ lọc, sắp xếp, chọn nhiều dòng, phân trang 25/50/100, chuyển thành thẻ trên điện thoại. Trạng thái nằm trên URL. Dựng trên `Table` hiện có, không viết bảng thứ hai.
- `Avatar`: chữ cái đầu của họ và tên. Phần E chỉ thêm ảnh vào thành phần này.
- Mỗi dòng có tối đa một nút chính, thao tác khác vào menu **⋯**. Không lặp hai nút trên mọi dòng như hiện nay.
- **Tìm không cần dấu.** Không cần extension. Cột sau đã thử trên PostgreSQL 16 với tên có dấu dựng sẵn, dấu tổ hợp và chữ Đ, kết quả đúng. Tìm trong 20.000 dòng mất khoảng 2 ms. Cần kiểm lại trên 17.12:

  ```sql
  alter table user_account add column search_name text generated always as
    (translate(lower(regexp_replace(normalize(display_name, NFD),
      '[\u0300-\u036f]', '', 'g')), 'đĐ', 'dd')) stored;
  ```

  Chuỗi tìm được xử lý ở Java cho cùng kết quả với `fold()` của frontend, có test chung một bảng ví dụ. Thoát `%`, `_` và `\` trước khi dùng `like`. Áp dụng luôn cho `/colleagues` và bỏ chữ "có dấu" trong gợi ý.

**Thành viên và tổ chức**

- Một dòng có đủ: ảnh, tên, email, phòng ban, chức vụ, quản lý, vai trò, trạng thái.
- Lọc theo phòng ban (gồm phòng con), chức vụ, vai trò, trạng thái, và hai bộ lọc việc cần làm: **Chưa có phòng ban**, **Chưa có quản lý**. Tiêu đề trang cho biết số người của hai nhóm này.
- Bấm một người thì mở khung bên phải: ảnh, phân công, vai trò, số đơn đang giữ, các ủy quyền đang có. Sửa phân công, đổi vai trò và thu hồi quyền ngay tại đó.
- **Thu hồi quyền** phải báo trước: người này đang giữ bao nhiêu đơn, đang là trưởng phòng nào, quản lý của bao nhiêu người, có tên trong loại đơn nào. Cho chọn người nhận thay các đơn đang giữ.
- Thao tác nhiều người: phân công phòng ban, phân công quản lý. Mỗi người một kết quả.
- Cây phòng ban thu gọn được, có số người.
- **Backend:** dữ liệu này cần cả `identity` và `organization`. Đặt truy vấn ở module `organization`, vì `organization` đã phụ thuộc `identity` và `ModuleBoundaryTest` cấm vòng. Email chỉ trả về khi có `MEMBER_READ`.

**Vận hành đơn** (thay Quản trị đơn)

- Bốn ô số, bấm để lọc: Thiếu người duyệt, Quá hạn, Sắp hết hạn, Tất cả đang chờ.
- Tìm theo số đơn, người gửi, người duyệt. Lọc theo loại đơn, phòng ban người gửi, đang chờ ai, đã chờ bao lâu.
- **H15:** thêm `step_started_at` vào `approval_request`, chỉ đổi khi `moved` là true. Dữ liệu cũ lấy từ `updated_at`. Hiện "Đã chờ 6 ngày" theo cột này.
- Thao tác nhiều đơn: Đổi người duyệt, Tìm lại người duyệt, Nhắc người duyệt. Mỗi đơn một transaction và một kết quả, tối đa 50 đơn mỗi lần. Giữ mọi điều cấm của `reassign`: đơn của mình, chuyển cho mình, chuyển cho người gửi, trùng người duyệt.
- **Nhắc người duyệt** đi qua `Notifications`, tối đa một lần mỗi đơn mỗi ngày, có ghi nhật ký.
- Khung bên phải hiện tiến trình dạng rút gọn: bước, người, thời gian, đổi người. **Không** hiện câu trả lời và **không** hiện lý do trả đơn, từ chối hay ý kiến, vì đó là nội dung đơn (R3).
- Thêm mục **Đã xong** để tra cứu đơn đã kết thúc, cùng mức thông tin.

**Nhật ký:** lọc theo người, hành động, khoảng ngày.

**Nghiệm thu**

- [ ] Gõ "dang duc" ra "Đặng Đức …". Tìm một người trong 1.000 người dưới 10 giây, tính cả thời gian gõ.
- [ ] Mỗi danh sách trả lời dưới 500 ms ở phân vị 95 với dữ liệu R7. Lưu `EXPLAIN` của truy vấn chậm nhất.
- [ ] Đổi người duyệt cho 30 đơn, trong đó một đơn vừa được duyệt: 29 thành công, một đơn báo rõ lý do.
- [ ] Đổi người duyệt không làm "Đã chờ" quay về 0.
- [ ] API vận hành đơn không trả câu trả lời, lý do hoặc ý kiến. Có test kiểm nội dung JSON.
- [ ] Mỗi endpoint mới có dòng trong `PermissionsIT` và test khác Workspace.

---

### Phần C · Danh sách đơn, chi tiết đơn và tiến trình

Bản mẫu: màn hình **Việc cần xử lý**.

**Danh sách**

- Một dòng trả lời: đơn gì, của ai, **bao nhiêu tiền hoặc ngày nào**, còn bao lâu, đang ở bước mấy.
- Thay nhãn Chờ duyệt lặp lại bằng thời hạn: "Còn 20 giờ", "Quá hạn 5 giờ". Danh sách Đơn của tôi vẫn hiện trạng thái vì ở đó trạng thái khác nhau.
- Vạch tiến trình nhỏ cho số bước, luôn kèm chữ cho trình đọc màn hình.
- **Tóm tắt nội dung:** mỗi loại đơn chọn tối đa hai ô hiện trong danh sách. Thêm khóa tùy chọn `summary` vào `FormDefinition` với `NON_NULL`, nên bản phát hành cũ không đổi. Không chọn thì lấy ô tiền hoặc tổng bảng đầu tiên, rồi ô ngày đầu tiên. Backend tạo tóm tắt cho `inbox`, `mine`, `informed`, là những nơi người xem đã đọc được đơn. **Không** đưa vào `overview` và `pending-requests`.
- Từ 1.180 px: danh sách bên trái, đơn bên phải. Duyệt xong tự sang đơn kế tiếp. URL vẫn là `/requests/{id}`. Dưới mức đó, mở đơn thành trang riêng như hiện nay.
- Đơn của tôi có tab Đang chờ, Cần tôi sửa, Đã xong.
- Duyệt nhiều đơn (AP-15) để sau, khi đã có tóm tắt nội dung. Không để người dùng duyệt hàng loạt thứ họ chưa thấy.

**Chi tiết đơn**

- Hai cột: nội dung bên trái, tuyến duyệt bên phải. Số tiền chính nổi bật ở đầu. Nút Duyệt, Trả lại, Từ chối luôn nằm cuối màn hình, không phải cuộn tìm.
- Hiện phòng ban, chức vụ của người gửi.
- In đơn bằng CSS in: nội dung, tuyến duyệt, ý kiến, vừa khổ A4.

**Tiến trình duyệt** dùng một thành phần cho mọi nơi: tạo đơn, chi tiết, chạy thử, vận hành.

- Mỗi bước có ảnh, tên người, tên bước, thời gian xử lý ("duyệt sau 8 giờ") và ý kiến.
- Bước đang chờ nổi bật nhất. Bước chưa tới hiện **người dự kiến**, tính theo tổ chức hôm nay bằng `Approvals.names` và ghi rõ chữ "Dự kiến", vì người duyệt thật chỉ được chốt khi bước bắt đầu (OPEN-09).
- Nói lý do có bước: "vì đơn từ 50 triệu". `RouteStep` chưa lưu nhánh, nên thêm khóa tùy chọn ghi tên nhánh lúc gửi. Đơn cũ không có thì bỏ qua.
- Khi tạo đơn và chưa nhập số tiền, gộp các bước chưa chắc thành một dòng "Có thể thêm 1–2 bước tùy tổng tiền". Hiện nay cả ba nhánh hiện nối đuôi, trông như đơn phải qua hết.
- Lượt gửi cũ được thu gọn.

**Ý kiến khi duyệt (H11, R4).** Cho phép `reason` với `APPROVE`. Migration nới `ck_approval_event_reason` để `APPROVED` có hoặc không có lý do, các loại khác giữ nguyên. `replayed()` đã so lý do, cần thêm test gửi lại có ý kiến. Giữ câu nhắc không ghi thông tin sức khỏe hoặc riêng tư.

**Nghiệm thu**

- [ ] Biết số tiền của mọi đơn mua hàng mà không cần mở đơn.
- [ ] Ở 1366×768 thấy ít nhất 5 đơn và đơn đang mở cùng lúc. Nút Duyệt luôn nhìn thấy.
- [ ] Duyệt vẫn tối đa hai thao tác từ chi tiết, có xác nhận.
- [ ] Người dự kiến trùng với người thật khi tổ chức không đổi.
- [ ] Đơn và bản phát hành từ trước JF.13 hiện và chạy bình thường.
- [ ] Ở 360 px không cuộn ngang trang.

---

### Phần D · Sơ đồ tuyến duyệt dễ đọc, thử ngay trên sơ đồ

Bản mẫu: màn hình **Loại đơn: tuyến duyệt**. Giữ quyết định Q1: sơ đồ có khuôn, thêm bằng dấu **+**, không kéo thả tự do.

**Nhìn là hiểu**

- Mỗi loại thẻ có biểu tượng, màu và chữ riêng: Duyệt, Xử lý, Báo tin, Rẽ nhánh. Không chỉ dựa vào màu.
- Dòng đầu của thẻ là **tên bước**, sau đó mới là ai duyệt và thời hạn. Chưa đặt tên thì lấy cách tìm người làm tên.
- Đường nối vẽ thật: tách ra ở chỗ rẽ nhánh và nhập lại bên dưới. Điều kiện là nhãn nằm trên đường.
- Tiêu đề chỗ rẽ nói theo điều kiện ("Theo tổng thành tiền") thay cho "Rẽ nhánh 1".
- Ba nhánh vừa khung ở 1366 px mà không cuộn ngang. Nhiều hơn thì có nút Vừa khung, 100%.
- Dấu **+** mở bảng chọn có biểu tượng và một câu giải thích cho mỗi loại. Thẻ nhân bản được.

**Thử ngay trên sơ đồ** (thay khối Chạy thử ở cuối trang)

- Thanh trên sơ đồ: chọn người gửi và nhập các ô quyết định tuyến duyệt (`decidingFields`). Đường đi sáng lên, phần không đi qua mờ đi. API `simulation` đã trả kết quả theo thứ tự `stops`, nên nối được với thẻ mà không cần API mới.
- Một câu tóm tắt: "Đơn 78.600.000 đồng của An đi qua 3 người duyệt: …".
- Trong bảng sửa thẻ, dưới Ai duyệt, hiện "Với An Nhân viên, đó là Nhàn Trưởng nhóm".

**Kiểm tra với toàn công ty** (khả năng mới)

- Với từng bước, cho biết bao nhiêu người không có người duyệt và danh sách của họ, kèm liên kết tới trang Thành viên đã lọc sẵn: "231/236 người gửi được. 5 người chưa có quản lý".
- API đọc, cần `REQUEST_TYPE_MANAGE` và `ORGANIZATION_READ`, chỉ chạy khi bấm nút. Đọc tổ chức theo lô, không gọi truy vấn cho từng người từng bước. Đo với 1.000 người và 10 bước, mục tiêu dưới 5 giây.
- Kết quả là cảnh báo, không chặn phát hành.

**Cảnh báo khi đặt nhánh (H7)**

- Hiện mức thực tế: nhánh thứ hai ghi "Từ 5 đến dưới 50 triệu" khi nhánh trước đã lấy từ 50 triệu.
- Báo nhánh không bao giờ tới được, ví dụ nhánh 1 "từ 5 triệu", nhánh 2 "từ 50 triệu". Bản đầu chỉ xét nhánh có một điều kiện trên cùng một ô số. Trường hợp khác không kết luận.
- Quy tắc này chỉ để cảnh báo, nên chỉ cần ở frontend.

**Khi tổ chức thay đổi.** Ngừng dùng chức vụ hoặc phòng ban, hay thu hồi người đang có tên trong loại đơn, thì hiện danh sách loại đơn bị ảnh hưởng trước khi xác nhận. Đây là giới hạn đã ghi trong ARCHITECTURE mục JF.5b.

**Bước xử lý (R5)**

- Dùng cho việc sau khi duyệt: đặt hàng, chi tiền, cấp máy, đóng dấu. Người nhận bấm **Đã xong** (kèm ý kiến) hoặc **Trả lại**. Không có Từ chối.
- Thêm khóa tùy chọn vào `RouteStep`, không có thì là bước duyệt. Dùng lại BPMN chung, `approval_slot`, thời hạn và chuyển cấp hiện có. Không gọi Flowable ngoài `ApprovalEngine`.
- Bản đầu chỉ cho đặt **sau bước duyệt cuối cùng** của tuyến. Mọi đường đi vẫn phải có ít nhất một bước duyệt, bước xử lý không tính.
- Người gửi thấy "Đã duyệt, đang xử lý". Trạng thái lưu vẫn là `PENDING`, phần này là cách hiển thị. Rà mọi nơi hiểu `PENDING` là chưa duyệt: đếm số, thông báo, rút đơn.
- Đơn nghỉ phép không có bước này, vì số ngày phép tính theo lúc đơn được duyệt.

**Nghiệm thu**

- [ ] Nhìn sơ đồ mẫu mua hàng, người chưa dùng JinFlow nói đúng đơn 78 triệu và đơn 900 nghìn đi qua ai.
- [ ] Đường sáng trên sơ đồ, câu tóm tắt và đơn gửi thật cho cùng danh sách người.
- [ ] Mọi thao tác trên sơ đồ làm được bằng bàn phím và có tên cho trình đọc màn hình.
- [ ] Không phát hành được tuyến chỉ có bước xử lý.
- [ ] Đơn và bản phát hành trước JF.13 chạy không đổi.

---

### Phần E · Ảnh thành viên

- Chọn ảnh, cắt vuông, thu còn 256×256 ở trình duyệt rồi gửi. Không thêm thư viện.
- Backend chỉ nhận JPEG, PNG, tối đa 200 KB và 1.024 px mỗi chiều. Kiểm kích thước từ phần đầu file **trước khi** giải mã toàn bộ. Đọc bằng `ImageIO` rồi ghi lại thành JPEG, nên metadata và vị trí chụp bị bỏ. Không tin tên file và `Content-Type` do trình duyệt gửi.
- Lưu trong PostgreSQL, bảng `member_photo` khóa theo `(tenant_id, membership_id)`. Ảnh thuộc từng Workspace vì tài khoản dùng chung nhiều Workspace. Bản sao lưu hiện có chứa luôn ảnh.
- Đọc ảnh cần là thành viên đang hoạt động của cùng Workspace. Dùng `ETag`, `Cache-Control: private` và `nosniff`. CSP hiện tại (`img-src 'self' data:`) đã đủ, không nới.
- Danh sách chỉ trả phiên bản ảnh, không nhúng ảnh. Lỗi hoặc không có ảnh thì hiện chữ cái đầu.
- Cập nhật [PRIVACY](../PRIVACY.md). Phần này không mở tệp đính kèm, OPEN-03 vẫn giữ nguyên.

**Nghiệm thu:** file đổi đuôi, ảnh hỏng, ảnh quá lớn và ảnh có kích thước giả đều bị từ chối. Người khác Workspace nhận 404. Ảnh có GPS thì sau khi lưu không còn. Thu hồi quyền thì ảnh bị xóa.

## 5. Để sau, theo thứ tự nên làm

| Việc | Vì sao đáng làm | Ghi chú |
| --- | --- | --- |
| Người duyệt điền thêm ô ở bước của mình | Kế toán ghi mã chi phí, Mua hàng ghi nhà cung cấp. Đây là nhu cầu lớn nhất còn thiếu trong lõi | Cần owner quyết định ô nào được sửa ở bước nào. Đơn cần lưu ai điền gì |
| Chọn ai gửi được từng loại đơn, giao quản trị theo nhóm | Từng phòng tự lo đơn của mình | JF.12f, chờ Q2 |
| Người gửi chọn người duyệt trong danh sách cho phép | Hợp công ty ít cấp bậc | JF.12g |
| Xem và khôi phục bản phát hành cũ | Dùng tóm tắt thay đổi của phần A | JF.12b |
| Tệp đính kèm | Báo giá, hóa đơn. Thiếu phần này thì đơn mua hàng và thanh toán vẫn phải gửi file bên ngoài | OPEN-03, cần quyết định lưu trữ và quét file |
| Báo cáo nghẽn: bước nào chậm, loại nào hay bị trả | Biết quy trình nào cần sửa | Cần `step_started_at` của phần B |
| Nhập nhân viên từ CSV | Công ty đông người | OPEN-06, đã mô tả ở JF.11 |

## 6. Ràng buộc khi làm

- Theo [AGENTS.md](../../AGENTS.md). Không thêm dependency, không commit, không sửa V1–V13. Migration mới bắt đầu từ V14, mỗi phần một file.
- Chạy được trên máy công ty: Windows native, không Docker, không quyền Administrator, dữ liệu ở `JINFLOW_LOCAL_HOME`. Sao lưu trước khi nâng database.
- `FormDefinition` và `RouteStep` chỉ **thêm** khóa tùy chọn. Quy tắc có ở cả `FormRules` và `forms.ts` thì sửa cả hai, rồi chạy lại `templates.json` và `TemplatesTest`.
- Mọi đổi trạng thái đơn qua `Approvals.store`. Lọc và đếm trong SQL, không lọc sau khi đọc.
- Câu chữ dùng lời văn phòng: bước, người duyệt, nhánh, báo tin. Không dùng node, gateway, assignee, scope trên màn hình.
- `FlowEditor.tsx` (57 KB) và `RequestPages.tsx` (53 KB) đã lớn. Khi sửa phần nào thì tách phần đó thành file riêng, không tách hàng loạt.
- Sau mỗi phần: chạy test, lint, typecheck, xem ở 360, 1366 và 1440 px, cập nhật PROGRESS, CURRENT_STATE, HANDOVER. Ghi đúng PASS, FAIL, NOT RUN.

## 7. Câu mở đầu cho Claude Code

> Đọc CLAUDE.md, AGENTS.md, docs/ai/CURRENT_STATE.md, docs/ai/HANDOVER.md, rồi docs/plans/jf13-trai-nghiem-quan-tri.md. Mở docs/plans/jf13-mockup.html để xem bố cục. Đối chiếu mục 2 với mã hiện tại và báo điểm nào không còn đúng. Hỏi tôi các mục R1–R8 trong một lượt, kèm phương án đề xuất, và ghi câu trả lời vào DECISIONS. Sau đó tôi mở phần 0 và phần A. Làm phần 0 trước, chạy test, rồi làm phần A. Xong phần A thì dừng để tôi nghiệm thu, chưa làm phần B.
