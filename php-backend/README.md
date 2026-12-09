# คู่มือติดตั้ง PHP Backend ร่วมกับ คุณหมูทวง V.2 🐷

โฟลเดอร์ `php-backend/` นี้ช่วยให้คุณนำ **PHP Server** ที่มีอยู่มาทำหน้าที่แทนส่วนที่หนักที่สุดของระบบได้ทันที:
1. **`upload.php`** — เก็บไฟล์รูป/PDF ที่นักเรียนส่งการบ้านลงโฟลเดอร์ `uploads/` บนเซิร์ฟเวอร์ของคุณ (ลดขนาดข้อมูลใน Firestore เหลือแค่ลิงก์ URL สั้นๆ)
2. **`line-push.php`** — ตัวกลางยิง LINE Push / Multicast / Broadcast API แทน Node.js/Vercel
3. **`line-webhook.php`** — ตัวรับ Webhook จาก LINE OA (ทักทายเพื่อนใหม่, แจ้ง `Group ID`, ตอบคำถาม)

---

## ขั้นตอนการติดตั้ง (ทำครั้งเดียว)

1. อัปโหลดโฟลเดอร์ `php-backend/` ทั้งโฟลเดอร์ขึ้นเว็บโฮสติ้ง PHP ของคุณ (เช่น `https://yourdomain.com/khunmoo-api/`)
2. ตรวจสอบสิทธิ์โฟลเดอร์ `uploads/` ให้ PHP เขียนไฟล์ได้ (`chmod 755` หรือ `777` ตามโฮสต์)
3. เปิดหน้าเว็บ **คุณหมูทวง V.2** ➔ กดปุ่ม **ตั้งค่า (⚙️)** ➔ ใส่ URL ในช่อง **PHP Server URL** เช่น:
   ```
   https://yourdomain.com/khunmoo-api
   ```
   *(ไม่ต้องใส่ `/` ต่อท้าย)*
4. กด **บันทึกการตั้งค่า** — หลังจากนี้:
   - เวลานักเรียนแนบรูปส่งการบ้าน ระบบจะอัปโหลดไปเก็บที่ `${phpApiBaseUrl}/upload.php` อัตโนมัติ (ถ้าเซิร์ฟเวอร์มีปัญหา ระบบจะ fallback กลับไปบีบอัดลง Firestore ให้อัตโนมัติ ไม่พังแน่นอน)
   - เวลายิง LINE Push API ระบบจะวิ่งผ่าน `${phpApiBaseUrl}/line-push.php` บนเซิร์ฟเวอร์ PHP ของคุณทันที
5. *(ทางเลือก)* หากต้องการใช้ Webhook ตอบแชท LINE อัตโนมัติด้วย PHP ให้ใส่ `LINE_CHANNEL_ACCESS_TOKEN` และ `LINE_CHANNEL_SECRET` ใน `config.php` แล้วนำลิงก์ `https://yourdomain.com/khunmoo-api/line-webhook.php` ไปใส่ใน LINE Developers Console
