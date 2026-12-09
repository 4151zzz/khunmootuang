/**
 * Google Apps Script สำหรับรับไฟล์รูปการบ้านจาก "คุณหมูทวง V.2" ไปเก็บใน Google Drive ของคุณครูฟรี
 *
 * วิธีติดตั้ง (ทำครั้งเดียว):
 * 1. เปิด https://script.google.com/ ➔ กด "โปรเจกต์ใหม่" (New project)
 * 2. ลบโค้ดเดิมออก แล้ววางโค้ดนี้ทั้งหมดลงไป ➔ กดบันทึก (Ctrl+S)
 * 3. กด "ทำให้ใช้งานได้" (Deploy) ➔ "การทำให้ใช้งานได้รายการใหม่" (New deployment)
 * 4. เลือกประเภทเป็น "เว็บแอป" (Web app):
 *    - ดำเนินการในฐานะ (Execute as): ฉัน (Me)
 *    - ผู้ที่มีสิทธิ์เข้าถึง (Who has access): ทุกคน (Anyone)
 * 5. กด "ทำให้ใช้งานได้" (Deploy) ➔ อนุญาตสิทธิ์ Google Drive ➔ คัดลอก Web App URL (https://script.google.com/macros/s/.../exec)
 * 6. นำ URL ไปวางในช่อง "Google Drive Apps Script URL" ในหน้าตั้งค่า (⚙️) ของคุณหมูทวง
 */

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var base64Data = data.base64;
    var mimeType = data.mimeType || 'image/jpeg';
    var filename = data.filename || ('homework_' + new Date().getTime() + '.jpg');

    if (!base64Data) {
      return jsonOut({ success: false, error: 'Missing base64 data' });
    }

    var rootFolderName = 'KhunMooTuang_Uploads';
    var rootFolders = DriveApp.getFoldersByName(rootFolderName);
    var rootFolder = rootFolders.hasNext() ? rootFolders.next() : DriveApp.createFolder(rootFolderName);

    var monthName = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM');
    var subFolders = rootFolder.getFoldersByName(monthName);
    var targetFolder = subFolders.hasNext() ? subFolders.next() : rootFolder.createFolder(monthName);

    var decoded = Utilities.base64Decode(base64Data);
    var blob = Utilities.newBlob(decoded, mimeType, filename);
    var file = targetFolder.createFile(blob);

    // Allow viewing in teacher/student portal
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    var fileId = file.getId();

    return jsonOut({
      success: true,
      fileId: fileId,
      url: 'https://lh3.googleusercontent.com/d/' + fileId,
      viewUrl: file.getUrl()
    });
  } catch (err) {
    return jsonOut({ success: false, error: err.toString() });
  }
}

function doGet() {
  return jsonOut({ status: 'ok', service: 'KhunMooTuang Google Drive Uploader' });
}

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
