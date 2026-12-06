# Lịch nha khoa (Dental Visit Tracker)

App nhỏ theo dõi lịch khám nha khoa định kỳ (mặc định 3 tuần/lần) và tiền điều trị.

- Lần khám tiếp theo = lần khám gần nhất + 3 tuần (hoặc ngày phòng khám hẹn riêng).
- Ghi mỗi lần khám: ngày, số tiền đóng, ghi chú. Ghi riêng khoản đóng tiền không đi khám.
- Tổng chi phí, đã đóng, còn lại, ước tính số lần và ngày đóng xong.
- Lịch tháng, lịch hẹn dự kiến, xuất CSV, sao lưu/khôi phục.
- Lưu trữ: mở trong Claude → cloud của tài khoản Claude (đồng bộ các máy); nơi khác → trình duyệt (localStorage).

```bash
npm install
npm run dev          # chạy thử
npm test             # kiểm thử logic
npm run build:demo   # 1 file HTML duy nhất (dist-demo/index.html)
npm run build:pages  # bản cho GitHub Pages (thư mục docs/)
```
