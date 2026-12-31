# Nguồn nghiên cứu, phiên bản và giấy phép

## JF.12d và JF.12e · Nền tảng cho nhiều nghiệp vụ

Đọc ngày 28/12/2026 theo yêu cầu tham khảo của owner. Chỉ rút khái niệm. Từ `D:\imart.zip`, agent đọc thêm danh sách tên thư mục và một tệp nhãn giao diện của phần workflow, thấy có nhóm quy trình, nhóm quản trị, tạo mới từ hồ sơ cũ, mẫu thông báo và kiểu hiển thị danh sách. Không chép mã hoặc văn bản.

| Nguồn | Dùng để |
| --- | --- |
| [intra-mart, nút duyệt động](https://document.intra-mart.jp/library/iap/public/im_workflow/im_workflow_specification/texts/detail_guide/master_definition/node/detail_guide_7.html) và [cách dùng](https://document.intra-mart.jp/library/iap/public/im_workflow/im_workflow_user_guide/texts/apply_guide/node/apply_guide_1.html) | Hiểu cách người gửi chọn người duyệt, cho phần JF.12g đề xuất |
| [DingTalk, các ô của form](https://help.dingtalk.io/approval/admin-controls) | Ô liên kết theo lựa chọn, ô tính, liên kết đơn |
| [DingTalk, duyệt theo điều kiện](https://help.dingtalk.io/approval/set-conditional-approval) | Đối chiếu thứ tự xét nhánh |
| [Tallyfy, ma trận thẩm quyền](https://tallyfy.com/delegation-of-authority-matrix-template/) | Mức duyệt riêng theo từng nghiệp vụ |

Hai trang của Lark và Feishu không đọc được nội dung nên không dùng. Các trang DingTalk không nói rõ ô ẩn có bị kiểm bắt buộc hoặc quyết định nhánh hay không. JinFlow tự chọn quy tắc chặt hơn, ghi trong [ARCHITECTURE](ARCHITECTURE.md#nhóm-nghiệp-vụ-mẫu-ô-hiện-theo-điều-kiện-và-tên-bước-jf12e).

## JF.12a · Tham khảo intra-mart theo chỉ dẫn của owner

Đọc ngày 28/12/2026 từ `D:\imart.zip` do owner cung cấp. Đây là phần mềm độc quyền và quyền sử dụng chưa được kiểm tra. Agent chỉ xem các tệp văn bản thuộc phần workflow, không giải nén ra đĩa, không dịch ngược tệp đã biên dịch, không mở cấu hình kết nối và dữ liệu có sẵn. Không có mã, văn bản, hình ảnh hoặc cấu trúc bảng nào được chép vào JinFlow.

| Khái niệm chung quan sát được | JinFlow làm gì |
| --- | --- |
| Tách nội dung đơn, tuyến duyệt và phiên bản | Đã có từ JF.5b, giữ một định nghĩa chung cho dễ dùng |
| Chọn nhánh theo quy tắc, khớp tất cả hoặc bất kỳ, rồi nhập lại | JF.12a, thêm nhánh "còn lại" bắt buộc để không có đơn rơi vào khoảng trống |
| Người duyệt theo người, phòng ban, chức vụ, nhóm, hoặc theo quan hệ với người gửi | JF.12a, trừ vai trò |
| Người chỉ xác nhận hoặc chỉ xem | JF.12c có người chỉ xem. Chưa có bước xác nhận đã đọc |
| Hạn xử lý, nhắc việc và xử lý tự động | JF.12c có hạn, nhắc và chuyển cấp. Không tự duyệt hoặc tự từ chối |
| Cho phép từng thao tác theo từng bước, chọn nơi trả về | Trả về cấp đã duyệt có từ JF.5c. Cấu hình theo bước chưa có trong kế hoạch |
| So sánh hai phiên bản | Để ở 12b |

## JF.2 · Design System và Application Shell

Đối chiếu ngày 24/12/2026. Dùng WCAG 2.2 AA làm mục tiêu, kiểm focus, reflow, tương phản và touch target. Tabs dùng phím mũi tên, Home/End và chỉ một tab nhận Tab theo ARIA APG. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [WAI-ARIA APG Tabs](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)

Modal và sheet dùng lớp native của `dialog`. Dropdown disclosure dùng Popover API, hỗ trợ dismiss khi Escape hoặc click bên ngoài. Giữ native semantics của form, link và table. [MDN dialog](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog) · [MDN Popover API](https://developer.mozilla.org/en-US/docs/Web/API/Popover_API)

Tailwind theme variables cung cấp token cho utilities. Vite thay `import.meta.env.DEV` tại build để loại nhánh đăng ký và import Showcase. [Tailwind theme variables](https://tailwindcss.com/docs/theme) · [Vite env and mode](https://vite.dev/guide/env-and-mode.html)

JF.2 giữ dependency trực tiếp, bắc cầu, lockfile và thông tin license đã ghi ở JF.1b. Nút tái sử dụng nguồn shadcn/ui theo MIT với notice giữ cùng frontend. `npm audit --json` ngày 24/12/2026 báo 0 advisory khớp trên 274 dependency label trong metadata. Rà soát phân phối production và image scan còn OPEN. [shadcn/ui MIT notice](apps/frontend/THIRD_PARTY_NOTICES/shadcn-ui-LICENSE.md) · [npm lockfile](apps/frontend/package-lock.json)

## JF.1b · Frontend và developer experience

Kiểm ngày 23–24/12/2026 trên Node 24.22.0 và npm 11.19.1. Pin React 19.3.1, React Router 7.18.8, TypeScript 6.0.3, Vite 8.4.5, Tailwind 4.3.5 và Lucide React 1.96.0. Typecheck, lint, Vitest 5.1.2 và build xác nhận bộ đã resolve trên Windows. [Vite](https://vite.dev/guide/) · [Vite server options](https://vite.dev/config/server-options.html) · [React Router](https://reactrouter.com/start/declarative/installation) · [Tailwind và Vite](https://tailwindcss.com/docs/installation/using-vite).

Nút dùng mẫu New York của registry shadcn/ui, giản lược cho use case hiện tại. Giữ MIT attribution và văn bản giấy phép. Rà soát metadata trực tiếp và bắc cầu cho 274 entry lockfile, gồm optional packages theo nền tảng. Tất cả có trường license. npm audit trả 0 advisory khớp, chỉ áp dụng cho snapshot đã tra cứu. Nghĩa vụ phân phối đầy đủ và scan image vẫn OPEN. [shadcn/ui Button](https://ui.shadcn.com/docs/components/button) · [MIT notice](apps/frontend/THIRD_PARTY_NOTICES/shadcn-ui-LICENSE.md) · [npm lockfile](apps/frontend/package-lock.json) · [npm audit](https://docs.npmjs.com/cli/v11/commands/npm-audit).

Docker dev pin digest đã đối chiếu trên Docker Hub. Cấu hình dùng health check, dependency startup order và build context allowlist. [Compose startup order](https://docs.docker.com/compose/how-tos/startup-order/) · [Docker build context](https://docs.docker.com/build/concepts/context/#dockerignore-files).

## JF.1a · Backend chính thức

Rà soát ngày 23/12/2026. Giữ baseline phát triển từ JF.0 gồm Spring Boot 4.1.4, Flowable OSS 8.0.0, PostgreSQL 17.12, Flyway 12.4.0, pgJDBC 42.7.15, Corretto 21.0.13.1.2 và Maven 3.9.16. Spring Security 7.1.4 và Spring Framework 7.0.12 do BOM resolve. Dùng Maven Wrapper 3.3.4 dạng only-script và pin checksum. Các phiên bản production còn OPEN. [BOM Spring Boot](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.4/spring-boot-dependencies-4.1.4.pom) · [Flowable OSS 8](https://github.com/flowable/flowable-engine/releases/tag/flowable-8.0.0) · [Apache Maven Wrapper](https://maven.apache.org/tools/wrapper/).

| Nguồn | Quyết định triển khai |
| --- | --- |
| [Springdoc compatibility](https://springdoc.org/#what-is-the-compatibility-matrix-of-springdoc-openapi-with-spring-boot) · [Release 3.2.1](https://github.com/springdoc/springdoc-openapi/releases/tag/v3.2.1) | Springdoc 3.2.1 nằm trong dải hỗ trợ Boot 4.1. Chỉ publish OpenAPI và Swagger UI local cho endpoint ứng dụng kỹ thuật. |
| [Spring Boot security](https://docs.spring.io/spring-boot/4.1/reference/web/spring-security.html) · [Actuator endpoints](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html) · [Structured logging](https://docs.spring.io/spring-boot/4.1/reference/features/logging.html) | Security chain riêng và loại bỏ default user. Health groups tách liveness khỏi tín hiệu DB. Console ECS và correlation ID do server cấp. |
| [PostgreSQL initdb](https://www.postgresql.org/docs/17/app-initdb.html) · [pg_ctl](https://www.postgresql.org/docs/17/app-pg-ctl.html) · [pg_hba.conf](https://www.postgresql.org/docs/17/auth-pg-hba-conf.html) | Cluster portable riêng cho app/test, SCRAM, loopback và role local phi superuser. PostgreSQL data nằm ngoài build. |
| [Flowable startup issue](https://github.com/flowable/flowable-engine/issues/4213) · [Flyway PostgreSQL](https://documentation.red-gate.com/flyway/reference/database-driver-reference/postgresql-database) | Dùng Flyway PostgreSQL module. Khởi tạo Engine sau Flyway để tránh schema đã có bảng trước migration đầu tiên. |

**Inventory và advisory.** Maven Dependency Plugin 3.10.0 lấy graph đã resolve, gồm compile, runtime và test. Kiểm OSV theo cặp artifact/version cho **157 artifact**, 15 trực tiếp và 142 bắc cầu. OSV trả **0 advisory khớp** trong lần tra cứu. Tọa độ đối chứng bên ngoài backend trả 8 advisory. Cột trống nghĩa là API không trả advisory cho tọa độ đó tại thời điểm kiểm tra. Đối chiếu thêm thông báo từ upstream đã ghi trong JF.0 và release note của springdoc. Plugin build bắc cầu, thư viện hệ điều hành, production SBOM và image scan là NOT VERIFIED. [Inventory JF.1a](docs/jf1a-dependencies.csv) · [OSV API](https://google.github.io/osv.dev/api/) · [PostgreSQL Security 17](https://www.postgresql.org/support/security/17/) · [Spring Boot 4.1.4](https://spring.io/blog/2026/12/17/spring-boot-4-1-4-available-now/).

**License.** Đối chiếu POM hoặc parent POM cho cả 157 artifact. Các starter Spring, Flowable OSS, Flyway OSS, springdoc và ArchUnit khai báo Apache-2.0. pgJDBC khai báo BSD-2-Clause. JUnit khai báo EPL-2.0 và chỉ có trong test. Maven đóng gói dependency runtime dưới dạng JAR lồng, giữ file license/notice bên trong JAR gốc. Tài liệu phân phối PostgreSQL native, bao gồm notice nhà cung cấp, giữ cùng toolchain ngoài repo. Các nghĩa vụ và notice tổng hợp cho release vẫn OPEN. [Flowable OSS LICENSE](https://github.com/flowable/flowable-engine/blob/flowable-8.0.0/LICENSE) · [springdoc LICENSE](https://github.com/springdoc/springdoc-openapi/blob/v3.2.1/LICENSE) · [PostgreSQL License](https://www.postgresql.org/about/licence/).

## JF.0 · Hồ sơ Spike

Kiểm tra ngày **23/12/2026**. Kết quả runtime thuộc cấu hình Spike. Dùng dữ liệu giả lập, chỉ đọc yêu cầu owner và các nguồn công khai chính thức cho quyết định thiết kế.

## Nguồn và quyết định

| Chủ đề | Nguồn và cách áp dụng |
| --- | --- |
| BPMN 2.0.2 | Dùng start/end event, user task, sequence flow và exclusive gateway để mô hình hóa lượt trả sửa/gửi lại. Thuộc tính assignee/candidate là extension Flowable, cần kiểm khi đổi engine. [OMG BPMN 2.0.2](https://www.omg.org/spec/BPMN/2.0.2) · [OMG XSD](https://www.omg.org/spec/BPMN/machine-readable). |
| Flowable OSS | Release notes ghép Flowable 8 với Spring Framework 7 và Spring Boot 4, không còn hỗ trợ Boot 3. API hỗ trợ query tenant, ghi lịch sử task và phiên bản định nghĩa. Dùng Java API sau adapter, tách authorization và business audit. [Release 8.0.0](https://github.com/flowable/flowable-engine/releases/tag/flowable-8.0.0) · [OSS Spring Boot](https://www.flowable.com/open-source/docs/bpmn/ch05a-Spring-Boot) · [History](https://www.flowable.com/open-source/docs/bpmn/ch10-History) · [TaskService 8.0](https://www.flowable.com/open-source/docs/all-javadocs/org/flowable/engine/TaskService.html). |
| Spring, PostgreSQL và Flyway | Dùng Boot BOM cho dependencies của Spike, một transaction manager JDBC và migration khởi tạo trước engine. Thêm module PostgreSQL của Flyway. Constraints ghép tenant. RLS đề xuất để kiểm tiếp. [Spring Boot 4.1 System Requirements](https://docs.spring.io/spring-boot/4.1/system-requirements.html) · [Boot 4.1.4 BOM](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.4/spring-boot-dependencies-4.1.4.pom) · [Flyway PostgreSQL](https://documentation.red-gate.com/flyway/reference/database-driver-reference/postgresql-database) · [PostgreSQL RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html). |
| Pháp luật Việt Nam | Luật 91, Nghị định 356 và cập nhật 392. Kiểm thêm Nghị định 330 về chế tài. Rà soát thay đổi và phạm vi pháp lý theo từng Pilot. Kết quả chi tiết và vấn đề OPEN ở [privacy checklist](docs/PRIVACY.md). [Luật 91](https://congbao.chinhphu.vn/van-ban/luat-so-91-2025-qh15-45578/57730.htm) · [Nghị định 356](https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-356-2025-nd-cp-468371.htm) · [Nghị định 392](https://congbao.chinhphu.vn/van-ban/nghi-dinh-so-392-2026-nd-cp-470847/69911.htm) · [Nghị định 330](https://vanban.chinhphu.vn/?docid=219266&pageid=27160). |
| Discovery và accessibility | Tài liệu do owner giao là nguồn nhu cầu ban đầu. Chưa có phỏng vấn hoặc tài liệu người dùng đã được cho phép. Tiêu chí accessibility đề xuất theo [WCAG 2.2](https://www.w3.org/TR/WCAG22/). |

## Phiên bản Spike và compatibility

| Thành phần | Phiên bản và kết quả đối chiếu |
| --- | --- |
| Flowable OSS | 8.0.0, BPMN process starter. Tài liệu upstream xác nhận Boot 4.x, bộ kiểm thử xác nhận tập hành vi với Boot 4.1.4. |
| Spring Boot và Spring Framework | 4.1.4 và 7.0.12. Chọn patch của dòng 4.1 còn được bảo trì, thay vì khóa theo dòng 4.0 đã kết thúc OSS support hoặc theo dòng 4.2 mới hơn. [Spring Boot 4.1.4](https://spring.io/blog/2026/12/17/spring-boot-4-1-4-available-now/) · [Spring Boot 4.0 OSS EOL](https://spring.io/blog/2026/12/17/spring-boot-4-0-11-available-now/). |
| Spring Security | 7.1.4 do BOM giải quyết. Core có mặt và guard dùng lỗi `AccessDeniedException`. Tích hợp authentication/session/filter của ứng dụng là NOT RUN. [Spring Security](https://docs.spring.io/spring-security/reference/index.html). |
| PostgreSQL và pgJDBC | Server 17.12 native, driver 42.7.15. Chọn major 17 được bảo trì, patch có security fixes. Runtime kết nối và chạy DDL/transaction. [PostgreSQL support](https://www.postgresql.org/support/versioning/) · [pgJDBC 42.7.15 POM](https://repo.maven.apache.org/maven2/org/postgresql/postgresql/42.7.15/postgresql-42.7.15.pom). |
| Flyway OSS | 12.4.0 cho core và module PostgreSQL. Migration app V1 trên PostgreSQL 17.12 thành công khi Flyway chạy trước Flowable, validation/restart trên cùng DB thành công. Engine DDL production và JPA NOT RUN. [Flyway module PostgreSQL](https://documentation.red-gate.com/flyway/reference/database-driver-reference/postgresql-database). |
| Java và Maven | Corretto 21.0.13.1.2 (runtime `21.0.13.1+2-LTS`) và Maven 3.9.16. Boot công bố Java từ 17 và Maven từ 3.6.3 cho dòng 4.1. Dùng gói Windows portable có checksum khớp nguồn tải. [Bằng chứng runtime](spikes/jf0-flowable/evidence/test-results.txt) · [Amazon Corretto 21](https://docs.aws.amazon.com/corretto/latest/corretto-21-ug/downloads-list.html) · [Maven 3.9.16](https://maven.apache.org/docs/3.9.16/release-notes.html). |

## Dependency security

Dùng Maven Dependency Plugin 3.10.0 lấy đầy đủ cây dependency project test đã resolve, rồi gọi OSV `/v1/querybatch` cho đúng group, artifact, version. Đối chiếu **115 artifact** (9 trực tiếp, 106 bắc cầu), **0 kết quả khớp** trên tập được hỏi. Lượt đối chứng ngoài Spike cho `log4j-core:2.14.1` trả 8 advisory. Ô trống trong cột `osv_matches` nghĩa là API không trả advisory cho artifact/phiên bản đó trong lần kiểm tra. [Inventory](spikes/jf0-flowable/evidence/dependencies.csv) · [OSV API](https://google.github.io/osv.dev/api/).

- Flowable upstream chưa công bố advisory trong GitHub Security của repo tại thời điểm tra cứu. Đối chiếu cùng kết quả OSV. [Flowable advisories](https://github.com/flowable/flowable-engine/security/advisories).
- Bản Boot 4.1.4 có bản vá được upstream công bố. Kiểm các advisory Spring Security tháng 12 theo artifact cụ thể, ví dụ CVE-2026-59458 có bản sửa 7.1.4 và liên quan module OAuth2 Resource Server, nằm ngoài tập Spike. [Boot 4.1.4 security notes](https://spring.io/blog/2026/12/17/spring-boot-4-1-4-available-now/) · [Spring Security CVE-2026-59458](https://spring.io/security/cve-2026-59458/).
- PostgreSQL 17.12 mang các bản vá PostgreSQL 17 liệt kê tại upstream. Xem cảnh báo driver tại pgJDBC và danh mục Maven riêng. [PostgreSQL security 17](https://www.postgresql.org/support/security/17/) · [pgJDBC advisories](https://pgjdbc.github.io/pgjdbcdocs/security/) · [Maven advisories](https://maven.apache.org/security.html).
- Oracle JDK 21.0.12.1 có sẵn ban đầu đã qua mốc cập nhật bảo mật do Oracle công bố. Lượt cuối dùng Corretto 21.0.13.1.2 đã cập nhật. Cây dependency Maven trước và sau khi đổi toolchain giống nhau. [Oracle JDK 21 release notes](https://www.oracle.com/java/technologies/javase/21all-relnotes.html) · [Corretto 21.0.13.1.2 upstream](https://github.com/corretto/corretto-21/releases/tag/21.0.13.1.2).
- Kết quả giới hạn ở advisory công khai và tập dependency đã resolve. Scan image Docker, OS, plugin Maven bắc cầu, JPA, frontend và production SBOM là NOT VERIFIED. Chạy lại kiểm tra khi chốt toolchain/production và tại các quality gate.

## Giấy phép

- Flowable OSS 8.0.0 áp dụng Apache-2.0 theo LICENSE tại tag. Spike dùng các artifact OSS từ Maven Central. Sản phẩm thương mại Flowable thuộc phạm vi giấy phép riêng. Spring/Boot/Security, Maven và các module Flyway OSS đã chọn dùng Apache-2.0 theo metadata và nguồn upstream. PostgreSQL dùng PostgreSQL License. pgJDBC dùng BSD-2-Clause. [Flowable OSS LICENSE](https://github.com/flowable/flowable-engine/blob/flowable-8.0.0/LICENSE) · [Flowable OSS upstream](https://www.flowable.com/open-source-code) · [Spring Boot LICENSE](https://github.com/spring-projects/spring-boot/blob/v4.1.4/LICENSE.txt) · [Flyway OSS](https://github.com/flyway/flyway/) · [PostgreSQL License](https://www.postgresql.org/about/licence/) · [pgJDBC License](https://jdbc.postgresql.org/about/license.html).
- Inventory lấy license từ POM và kế thừa parent POM nếu artifact chưa tự khai báo. Các nhóm bổ sung gồm BSD, MIT, EDL, EPL và các khai báo nhiều lựa chọn. Các giá trị ngăn bởi dấu `|` trong CSV là nguyên văn metadata, cần xác minh điều kiện thay thế và nội dung đi kèm khi phân phối. Dependency test nằm ngoài artifact ứng dụng. [Inventory license](spikes/jf0-flowable/evidence/dependencies.csv).
- Corretto là bản phân phối OpenJDK dùng GPLv2 với Classpath Exception và thông báo theo từng thành phần. Maven có LICENSE/NOTICE riêng trong bản phân phối. Cả hai được dùng làm công cụ local của Spike. [Amazon Corretto FAQ](https://aws.amazon.com/corretto/faqs/) · [Apache Maven LICENSE](https://maven.apache.org/project-info.html).
- Phân phối sản phẩm, bundle JDK/image hoặc dependency và tập LICENSE/NOTICE của bản phát hành vẫn OPEN. Đọc thông báo đi kèm từng artifact, giữ attribution và các điều khoản tương ứng khi có phương án đóng gói. Spike chỉ chạy nội bộ và tải dependency từ nguồn của chúng.
