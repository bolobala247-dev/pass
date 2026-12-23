# Pass

**Tiếng Việt** | [English](README.en.md)

Kho mật khẩu cá nhân chạy trên trình duyệt, cài được lên màn hình chính điện thoại và dùng được khi mất mạng. Mật khẩu được mã hóa và chỉ nằm trên máy của bạn.

## Chạy thử trên máy tính

```bash
npm start
```

Mở http://localhost:8080. Dữ liệu ở địa chỉ này tách biệt với dữ liệu trên điện thoại.

## Chuyển sang máy khác

1. Máy cũ: **Cài đặt → Xuất file sao lưu**, cất file vào iCloud Drive hoặc Google Drive.
2. Máy mới: mở app, chọn **Tôi có file sao lưu từ máy cũ**, chọn file và nhập mật khẩu chính.

Hai máy chưa tự đồng bộ. Nếu sửa ở cả hai nơi, dùng **Cài đặt → Nhập file sao lưu** để gộp.

## Mở khóa bằng Face ID / vân tay

Bật trong **Cài đặt → Face ID / vân tay**. iPhone cần iOS 18 trở lên. Chức năng này chỉ có tác dụng trên máy đã bật, không nằm trong file sao lưu, và phải bật lại sau khi đổi mật khẩu chính. Ai biết mật mã mở máy cũng có thể mở được kho.

## Điều cần nhớ

- Quên mật khẩu chính thì không lấy lại được dữ liệu.
- Xóa app hoặc xóa dữ liệu trình duyệt là mất kho trên máy đó. Hãy sao lưu thường xuyên.
- Không đưa file `pass-backup-*` lên GitHub.
- Mật khẩu đã sao chép nằm trong bộ nhớ tạm của máy, app không tự xóa.
- App chưa được bên thứ ba kiểm định bảo mật.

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
- `js/model.js`: quy tắc đổi mật khẩu, lịch sử, nhắc hạn, gộp kho.
- `js/generator.js`: gợi ý mật khẩu.
- `js/app.js`, `js/ui.js`: màn hình.
- `js/vendor/argon2.umd.min.js`: thư viện hash-wasm 4.13.0 (giấy phép MIT).
