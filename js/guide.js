// Nội dung màn hình hướng dẫn. Tên nút viết trong [ ] theo câu tiếng Anh, khi hiện sẽ tự đổi theo ngôn ngữ (có test bắt sai tên).
// steps: làm lần lượt; notes: điều cần biết.
export const GUIDE = {
  en: [
    { title: 'Get started', steps: [
      'Choose a master password of at least 12 characters. Four or five unrelated words are easy to remember.',
      'Enter it twice, tick the box, then tap [Create vault].',
      'Tap [Add password] to save your first app.',
    ], notes: [
      'The master password opens everything else. If you forget it, nobody can recover your data.',
      'On a phone, open the browser menu and choose Add to Home Screen to use Pass like an app. It also works offline.',
    ] },
    { title: 'Add and find passwords', steps: [
      'Tap [Add password], then enter the app name, username and password.',
      'Need a new password? Tap [Suggest password]. Open [Password rules] to set the length and characters.',
      'Tap [Save].',
    ], notes: [
      'In the list, tap [Show] to see a password or [Copy] to paste it into another app.',
      'Search by app name or username. Accounts for the same app are grouped together.',
      'If you leave while typing, your entry is kept. Tap [Continue] in the list to finish it.',
    ] },
    { title: 'Change a password', steps: [
      'Open the entry and tap [Change password].',
      'Pick a suggestion or type your own, then tap [Use and copy this password].',
      'Open that app or website and change the password there. Pass keeps both the old and the new one meanwhile.',
      'Come back and tap [I changed it].',
    ], notes: [
      'If the app refuses the new password, tap [It was rejected, choose another].',
      'Earlier passwords stay in the entry, under Old passwords.',
    ] },
    { title: 'Unlock with Face ID or fingerprint', steps: [
      'Open [Settings] and find [Face ID / fingerprint].',
      'Enter your master password and tap [Continue].',
      'Tap [Scan Face ID / fingerprint] and follow your device’s steps. Some devices ask you to scan twice.',
      'Next time, tap [Unlock with Face ID / fingerprint].',
    ], notes: [
      'It uses Face ID or Touch ID on iPhone, iPad and Mac, Windows Hello on Windows, and the fingerprint or screen lock on Android. An up-to-date system and browser are needed. If a Samsung phone fails with Samsung Pass, save the passkey in Google Password Manager instead.',
      'Turn it on separately on each device, and again after you change the master password.',
      'Anyone who knows your device passcode may also be able to open the vault.',
    ] },
    { title: 'Use Pass on several devices', steps: [
      'On the first device, tap [Sync] and sign in to Google. If Pass asks, unlock again and the sync continues.',
      'On the second device, do not create a new vault. Choose [Restore from Google Drive] and enter the same master password.',
      'After making changes, tap [Sync] on the device you changed, then on the others.',
    ], notes: [
      'Sync does not run by itself. If two devices changed the same entry, the latest edit wins and the other password goes to its history.',
      'Only the encrypted vault is uploaded. Pass can only see files it created in your Drive.',
    ] },
    { title: 'Back up and restore with a file', steps: [
      'Open [Settings] and tap [Export backup file]. Keep the file somewhere other than this device.',
      'On a new device, choose [I have a backup file], pick the file and enter its master password.',
      'If the device already has a vault, use [Import backup file] in [Settings] to merge the two.',
    ], notes: [
      'Clearing browser data or deleting the app erases the vault on that device. Back up often.',
    ] },
    { title: 'Change the master password', steps: [
      'Tap [Sync] on all your devices first.',
      'Open [Settings], then [Change master password], and enter the current and new ones.',
      'Tap [Sync] again on this device, and turn Face ID or fingerprint back on.',
      'On each other device, tap [Forgot master password?], erase the old data, then choose [Restore from Google Drive].',
    ], notes: [
      'Old backups still open with the old master password.',
    ] },
    { title: 'Common problems', notes: [
      'Forgot the master password: it cannot be recovered. If you have a backup and know its master password, tap [Forgot master password?], erase the data and restore the backup.',
      'Pass locks by itself: change the time in [Settings], under [Lock when idle].',
      'Sync says another device uses a different vault: that device was set up separately. Export a backup file there, erase its data, choose [Restore from Google Drive], then import the file.',
      'You still see an old version: open [Settings] and tap [Check for updates]. Do not reinstall the app or clear browser data, that can erase the vault.',
      'Copied passwords stay on the clipboard. Copy something else when you are done on a shared device.',
    ] },
  ],
  vi: [
    { title: 'Bắt đầu', steps: [
      'Đặt mật khẩu chính dài ít nhất 12 ký tự. Bốn, năm từ không liên quan nhau sẽ dễ nhớ.',
      'Nhập hai lần, đánh dấu vào ô xác nhận rồi bấm [Create vault].',
      'Bấm [Add password] để lưu app đầu tiên.',
    ], notes: [
      'Mật khẩu chính mở được mọi thứ còn lại. Nếu quên, không ai lấy lại dữ liệu giúp bạn được.',
      'Trên điện thoại, mở menu của trình duyệt và chọn Thêm vào màn hình chính để dùng Pass như một app. Mất mạng vẫn dùng được.',
    ] },
    { title: 'Thêm và tìm mật khẩu', steps: [
      'Bấm [Add password], nhập tên app, tên đăng nhập và mật khẩu.',
      'Cần mật khẩu mới thì bấm [Suggest password]. Mở [Password rules] để chỉnh độ dài và loại ký tự.',
      'Bấm [Save].',
    ], notes: [
      'Trong danh sách, bấm [Show] để xem mật khẩu hoặc [Copy] để dán sang app khác.',
      'Tìm theo tên app hoặc tên đăng nhập. Các tài khoản của cùng một app được gom lại với nhau.',
      'Đang nhập mà rời đi thì nội dung vẫn được giữ. Bấm [Continue] trong danh sách để làm tiếp.',
    ] },
    { title: 'Đổi mật khẩu của một app', steps: [
      'Mở mục đó và bấm [Change password].',
      'Chọn mật khẩu được gợi ý hoặc tự nhập, rồi bấm [Use and copy this password].',
      'Mở app hoặc trang web đó và đổi mật khẩu. Trong lúc này Pass giữ cả mật khẩu cũ lẫn mới.',
      'Quay lại Pass và bấm [I changed it].',
    ], notes: [
      'Nếu app kia không nhận mật khẩu mới, bấm [It was rejected, choose another].',
      'Các mật khẩu trước đây vẫn nằm trong mục đó, ở phần Mật khẩu cũ.',
    ] },
    { title: 'Mở khóa bằng Face ID hoặc vân tay', steps: [
      'Mở [Settings], tìm phần [Face ID / fingerprint].',
      'Nhập mật khẩu chính và bấm [Continue].',
      'Bấm [Scan Face ID / fingerprint] rồi làm theo hướng dẫn của máy. Một số máy cần quét hai lần.',
      'Lần sau, bấm [Unlock with Face ID / fingerprint].',
    ], notes: [
      'App dùng Face ID hoặc Touch ID trên iPhone, iPad và Mac, Windows Hello trên Windows, vân tay hoặc khóa màn hình trên Android. Hệ điều hành và trình duyệt cần là bản mới. Nếu máy Samsung lưu vào Samsung Pass không được, hãy lưu passkey vào Trình quản lý mật khẩu của Google.',
      'Phải bật riêng trên từng máy, và bật lại sau khi đổi mật khẩu chính.',
      'Ai biết mật mã mở máy cũng có thể mở được kho.',
    ] },
    { title: 'Dùng Pass trên nhiều máy', steps: [
      'Trên máy thứ nhất, bấm [Sync] và đăng nhập Google. Nếu Pass yêu cầu, mở khóa lại, việc đồng bộ sẽ chạy tiếp.',
      'Trên máy thứ hai, đừng tạo kho mới. Chọn [Restore from Google Drive] và nhập đúng mật khẩu chính đó.',
      'Sau khi thay đổi, bấm [Sync] trên máy vừa sửa, rồi trên các máy còn lại.',
    ], notes: [
      'App không tự đồng bộ. Nếu hai máy cùng sửa một mục, bản sửa sau được giữ, mật khẩu còn lại vào lịch sử.',
      'Chỉ kho đã mã hóa được tải lên. Pass chỉ thấy các file do chính nó tạo trong Drive của bạn.',
    ] },
    { title: 'Sao lưu và khôi phục bằng file', steps: [
      'Mở [Settings], bấm [Export backup file]. Cất file ở nơi khác, không để trên máy này.',
      'Trên máy mới, chọn [I have a backup file], chọn file và nhập mật khẩu chính của file đó.',
      'Nếu máy đã có kho, dùng [Import backup file] trong [Settings] để gộp hai bên.',
    ], notes: [
      'Xóa dữ liệu trình duyệt hoặc xóa app là mất kho trên máy đó. Hãy sao lưu thường xuyên.',
    ] },
    { title: 'Đổi mật khẩu chính', steps: [
      'Bấm [Sync] trên tất cả các máy trước.',
      'Mở [Settings], chọn [Change master password], nhập mật khẩu hiện tại và mật khẩu mới.',
      'Bấm [Sync] lần nữa trên máy này, rồi bật lại Face ID hoặc vân tay.',
      'Trên từng máy khác, bấm [Forgot master password?], xóa dữ liệu cũ, rồi chọn [Restore from Google Drive].',
    ], notes: [
      'Các bản sao lưu cũ vẫn mở bằng mật khẩu chính cũ.',
    ] },
    { title: 'Lỗi hay gặp', notes: [
      'Quên mật khẩu chính: không lấy lại được. Nếu có bản sao lưu và nhớ mật khẩu chính của bản đó, bấm [Forgot master password?], xóa dữ liệu rồi khôi phục.',
      'Pass tự khóa: đổi thời gian trong [Settings], phần [Lock when idle].',
      'Đồng bộ báo máy khác dùng kho khác: máy đó đã tạo kho riêng. Trên máy đó, xuất file sao lưu, xóa dữ liệu, chọn [Restore from Google Drive], rồi nhập file vừa xuất.',
      'Vẫn thấy bản cũ: mở [Settings], bấm [Check for updates]. Đừng cài lại app hay xóa dữ liệu trình duyệt vì có thể mất kho.',
      'Mật khẩu đã sao chép vẫn nằm trong bộ nhớ tạm. Trên máy dùng chung, hãy sao chép nội dung khác khi xong việc.',
    ] },
  ],
};
