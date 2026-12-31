# ADR 0001 · Shared database và shared schema theo tenant

**APPROVED** theo phạm vi owner giao JF.0.

## Quyết định

Dùng một PostgreSQL database và một schema chung cho dữ liệu ứng dụng. Workspace là ranh giới tenant và dữ liệu tenant-scoped mang `tenant_id`. Super Admin tạo Workspace trong MVP.

## Hệ quả

Một bộ migration và một môi trường local giảm chi phí vận hành ban đầu so với schema hoặc database riêng cho từng tenant. Truy vấn, constraints và từng luồng đọc/ghi đều phải thực thi ranh giới tenant. Cần kiểm soát ảnh hưởng của tenant có tải lớn và chuẩn bị quy trình export, xóa, phục hồi dữ liệu theo tenant trên hạ tầng dùng chung. Cơ chế RLS, cấu hình pool và policy phục hồi vẫn PROPOSED, theo [kiến trúc](../../ARCHITECTURE.md).
