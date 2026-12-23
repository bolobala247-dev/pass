# Pass

[English](README.md) | **Tiếng Việt**

Kho mật khẩu cá nhân chạy trên trình duyệt, cài được lên màn hình chính điện thoại và dùng được khi mất mạng. Mật khẩu được mã hóa và chỉ nằm trên máy của bạn.

Giao diện mặc định là tiếng Anh. Đổi sang tiếng Việt ở màn hình mở khóa hoặc trong **Settings → Language**. Tên nút dưới đây theo giao diện tiếng Việt.

Khi thêm mật khẩu chỉ cần tên app, tên đăng nhập và mật khẩu. Nhiều tài khoản của cùng một app được gom dưới tên app. Ô tìm kiếm ưu tiên khớp tên app, rồi tới tên đăng nhập.

Bấm **?** ở danh sách, hoặc **Hướng dẫn sử dụng** ở màn hình mở khóa, để xem hướng dẫn từng bước.

App tự cập nhật khi được mở. Muốn kiểm tra bằng tay, dùng **Cài đặt → Kiểm tra bản mới**.

Mục **Quy định mật khẩu** dùng để chỉnh cách app gợi ý mật khẩu.

Trên iPad và máy tính, danh sách nằm bên trái và nội dung mở bên phải. Điện thoại hiện từng màn hình một.

## Chạy thử trên máy tính

```bash
npm start
```

Mở http://localhost:8080. Dữ liệu ở địa chỉ này tách biệt với dữ liệu trên điện thoại.

## Chuyển sang máy khác

1. Máy cũ: **Cài đặt → Xuất file sao lưu**, cất file vào iCloud Drive hoặc Google Drive.
2. Máy mới: mở app, chọn **Tôi có file sao lưu từ máy cũ**, chọn file và nhập mật khẩu chính.

Sau đó, để các máy khớp nhau, dùng **Đồng bộ** (bên dưới) hoặc gộp tay bằng **Cài đặt → Nhập file sao lưu**.

## Đồng bộ qua Google Drive

Các nút này chỉ hiện khi đã điền Client ID của Google trong `js/config.js`. Xem [hướng dẫn cài đặt](docs/google-drive.vi.md).

- **Đồng bộ**: gộp bản mới nhất của các máy khác vào kho này, rồi tải kho đã gộp và mã hóa lên thư mục `Pass backup`. Mỗi máy giữ 3 bản mới nhất, bản cũ hơn vào thùng rác của Drive.
  - Máy thứ hai phải bắt đầu bằng **Khôi phục từ Google Drive** để hai máy dùng chung một kho và mật khẩu chính. Kho tạo riêng thì không đồng bộ được.
  - Bấm Đồng bộ trên từng máy. Mục nào sửa sau thì được giữ, mật khẩu còn lại vào lịch sử. Đồng hồ các máy cần đúng giờ.
  - Đổi mật khẩu chính thì các máy khác ngừng đồng bộ. Hãy đồng bộ chúng trước. Đổi xong, đồng bộ máy này, rồi trên từng máy khác dùng **Quên mật khẩu chính?** để xóa dữ liệu cũ và khôi phục từ Google Drive.
- **Khôi phục từ Google Drive**: hiện trên máy mới, khi chưa tạo kho.

App chỉ thấy các file do chính nó tạo. Mã truy cập Google chỉ nằm trong bộ nhớ, không được lưu lại. App không tự sao lưu ngầm.

## Mở khóa bằng Face ID / vân tay

Bật trong **Cài đặt → Face ID / vân tay**. iPhone cần iOS 18 trở lên. Chức năng này chỉ có tác dụng trên máy đã bật, không nằm trong file sao lưu, và phải bật lại sau khi đổi mật khẩu chính. Ai biết mật mã mở máy cũng có thể mở được kho.

## Điều cần nhớ

- Quên mật khẩu chính thì không lấy lại được dữ liệu.
- Xóa app hoặc xóa dữ liệu trình duyệt là mất kho trên máy đó. Hãy sao lưu thường xuyên.
- Không đưa file `pass-backup-*` lên GitHub.
- Mật khẩu đã sao chép nằm trong bộ nhớ tạm của máy, app không tự xóa.
- App chưa được bên thứ ba kiểm định bảo mật.

Xem thêm [chính sách quyền riêng tư](https://bolobala247-dev.github.io/pass/privacy.html).

## Khi sửa code

Sau khi sửa file nào của app, chạy hai lệnh dưới. Lệnh đầu cập nhật phiên bản trong `sw.js`, nếu quên thì điện thoại đã cài sẽ không nhận bản mới.

```bash
npm run stamp
```

```bash
npm test
```

## Kỹ thuật

- `js/crypto.js`: Argon2id (64 MiB, 3 vòng) tạo khóa, AES-256-GCM mã hóa.
- `js/store.js`: ghi bản mã hóa vào IndexedDB.
- `js/session.js`: phiên đang mở khóa, ghi tuần tự, gộp khi hai tab cùng sửa.
- `js/biometric.js`: Face ID/vân tay qua passkey (WebAuthn PRF), bọc khóa của kho.
- `js/drive.js`: đăng nhập, tải lên, dọn bản cũ và tải về từ Google Drive. `js/config.js` chứa Client ID.
- `js/model.js`: quy tắc đổi mật khẩu, lịch sử, gộp kho.
- `js/generator.js`: gợi ý mật khẩu.
- `js/app.js`, `js/ui.js`: màn hình. `js/i18n.js`: bản tiếng Việt, tra theo câu tiếng Anh. `js/guide.js`: hướng dẫn trong app, hai ngôn ngữ.
- `js/vendor/argon2.umd.min.js`: thư viện hash-wasm 4.13.0 (giấy phép MIT).
