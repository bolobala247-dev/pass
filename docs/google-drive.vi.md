# Cài đặt Google Drive

[English](google-drive.md) | **Tiếng Việt**

Google cần Client ID để biết app nào đang xin đăng nhập. Mã này miễn phí và không phải bí mật. Tên menu có thể thay đổi đôi chút theo thời gian.

1. **Tạo project.** Mở https://console.cloud.google.com, đăng nhập và tạo project tên `Pass`. Nhớ chọn đúng project này.
2. **Bật Drive API.** Mở https://console.cloud.google.com/apis/library/drive.googleapis.com và bấm **Enable**.
3. **Khai báo màn hình đăng nhập.** Vào **Google Auth platform → Branding → Get started**. Nhập tên app `Pass` và email của bạn, chọn **External** ở phần Audience, rồi bấm **Create**.
4. **Cho phép tài khoản của bạn.** Vào **Audience**, ở phần **Test users** thêm tài khoản Google sẽ chứa bản sao lưu.
5. **Tạo Client ID.** Vào **Clients → Create client**, chọn **Web application**. Ở **Authorized redirect URIs**, thêm đúng hai địa chỉ sau, có cả dấu `/` ở cuối:
   - `https://bolobala247-dev.github.io/pass/`
   - `http://localhost:8080/`
6. **Chép Client ID**, dạng `….apps.googleusercontent.com`, vào `js/config.js`. App không dùng **Client secret**. Đừng bao giờ đưa mã đó vào code.
7. Chạy `npm run stamp`, rồi `npm test`.

Nếu bạn tự đưa một bản khác lên mạng, hãy thay địa chỉ đầu tiên bằng địa chỉ của bạn.

## Lỗi hay gặp

- `redirect_uri_mismatch`: địa chỉ ở bước 5 chưa khớp hoàn toàn.
- `access_denied` dù bạn không bấm hủy: tài khoản chưa có trong **Test users** ở bước 4.
- "Chưa bật Google Drive API" (tiếng Anh: "The Google Drive API is not enabled"): làm lại bước 2 và chờ vài phút.

## Ghi chú thiết kế

Google khuyên dùng thư viện JavaScript của họ để đăng nhập. Pass chuyển sang trang đăng nhập của Google rồi quay lại, để không có code tải từ mạng chạy cạnh kho đang mở. Mỗi lần đăng nhập có một mã `state` dùng một lần, mã truy cập được xóa ngay khỏi thanh địa chỉ và chỉ có quyền với các file do Pass tạo.
