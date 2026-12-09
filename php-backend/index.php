<?php
require_once __DIR__ . '/config.php';

// JSON health check if requested explicitly or via API client
if (isset($_GET['format']) && $_GET['format'] === 'json') {
    jsonResponse([
        'status' => 'ok',
        'service' => 'KhunMooTuang PHP Backend',
        'teacherCount' => count(loadTeachers()),
        'endpoints' => [
            'upload' => getBaseUrl() . '/upload.php',
            'delete' => getBaseUrl() . '/delete.php',
            'linePush' => getBaseUrl() . '/line-push.php',
            'lineWebhook' => getBaseUrl() . '/line-webhook.php',
            'teacherAuth' => getBaseUrl() . '/teacher-auth.php',
        ],
    ]);
}

session_start();
$isAdmin = !empty($_SESSION['khunmoo_admin_unlocked']);
$flashMsg = '';
$flashType = 'success';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';

    if ($action === 'unlock') {
        $pin = trim((string)($_POST['pin'] ?? ''));
        if (hash_equals((string)TEACHER_ADMIN_PIN, $pin)) {
            $_SESSION['khunmoo_admin_unlocked'] = true;
            $isAdmin = true;
        } else {
            $flashMsg = 'รหัส PIN ผู้ดูแลระบบไม่ถูกต้อง';
            $flashType = 'error';
        }
    } elseif ($action === 'logout_admin') {
        unset($_SESSION['khunmoo_admin_unlocked']);
        $isAdmin = false;
    } elseif ($isAdmin && $action === 'add_teacher') {
        $name = trim((string)($_POST['name'] ?? ''));
        $username = strtolower(trim((string)($_POST['username'] ?? '')));
        $password = (string)($_POST['password'] ?? '');
        $subject = trim((string)($_POST['subject'] ?? ''));

        if ($name === '' || $username === '' || $password === '') {
            $flashMsg = 'กรุณากรอกชื่อครู, ชื่อผู้ใช้ และรหัสผ่านให้ครบ';
            $flashType = 'error';
        } elseif (!preg_match('/^[a-z0-9._-]+$/', $username)) {
            $flashMsg = 'ชื่อผู้ใช้ใช้ได้เฉพาะตัวอักษรอังกฤษพิมพ์เล็ก ตัวเลข . _ - เท่านั้น';
            $flashType = 'error';
        } else {
            $teachers = loadTeachers();
            $exists = false;
            foreach ($teachers as $t) {
                if (strtolower($t['username']) === $username) {
                    $exists = true;
                    break;
                }
            }
            if ($exists) {
                $flashMsg = "มีชื่อผู้ใช้ '{$username}' อยู่ในระบบแล้ว";
                $flashType = 'error';
            } else {
                $teachers[] = [
                    'id' => 'tch-' . time() . '-' . bin2hex(random_bytes(3)),
                    'name' => $name,
                    'username' => $username,
                    'subject' => $subject,
                    'role' => 'teacher',
                    'passwordHash' => password_hash($password, PASSWORD_DEFAULT),
                    'createdAt' => date('Y-m-d H:i:s'),
                ];
                if (saveTeachers($teachers)) {
                    $flashMsg = "เพิ่มบัญชีครู \"{$name}\" ({$username}) เรียบร้อยแล้ว!";
                    $flashType = 'success';
                } else {
                    $flashMsg = 'บันทึกไฟล์ data/teachers.json ไม่สำเร็จ กรุณาตรวจสอบสิทธิ์โฟลเดอร์';
                    $flashType = 'error';
                }
            }
        }
    } elseif ($isAdmin && $action === 'delete_teacher') {
        $id = (string)($_POST['id'] ?? '');
        $teachers = array_values(array_filter(loadTeachers(), fn($t) => ($t['id'] ?? '') !== $id));
        if (saveTeachers($teachers)) {
            $flashMsg = 'ลบบัญชีครูเรียบร้อยแล้ว';
            $flashType = 'success';
        } else {
            $flashMsg = 'ไม่สามารถอัปเดตไฟล์ข้อมูลได้';
            $flashType = 'error';
        }
    }
}

$teachers = loadTeachers();
header('Content-Type: text/html; charset=utf-8');
?>
<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>จัดการบัญชีครู - คุณหมูทวง V.2</title>
  <style>
    * { box-sizing: border-box; font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, sans-serif; }
    body { margin: 0; background: #f1f5f9; color: #1e293b; padding: 24px 16px; }
    .wrap { max-width: 760px; margin: 0 auto; }
    .card { background: #fff; border-radius: 20px; padding: 24px; box-shadow: 0 10px 25px -10px rgba(15,23,42,.15); border: 1px solid #e2e8f0; margin-bottom: 20px; }
    .header { background: linear-gradient(135deg, #f43f5e, #f59e0b); color: #fff; border-radius: 20px; padding: 22px 24px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
    .header h1 { margin: 0; font-size: 20px; }
    .header p { margin: 4px 0 0; font-size: 13px; opacity: .92; }
    label { display: block; font-size: 12px; font-weight: 700; color: #475569; margin-bottom: 6px; }
    input { width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 12px; font-size: 14px; outline: none; }
    input:focus { border-color: #f43f5e; box-shadow: 0 0 0 3px rgba(244,63,94,.15); }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; }
    .btn { border: 0; border-radius: 12px; padding: 10px 18px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .btn-primary { background: #0f172a; color: #fff; }
    .btn-primary:hover { background: #1e293b; }
    .btn-danger { background: #ffe4e6; color: #be123c; padding: 6px 12px; font-size: 12px; }
    .btn-light { background: rgba(255,255,255,.2); color: #fff; border: 1px solid rgba(255,255,255,.35); }
    .alert { padding: 12px 14px; border-radius: 12px; font-size: 13px; font-weight: 600; margin-bottom: 16px; }
    .alert-success { background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; }
    .alert-error { background: #ffe4e6; color: #9f1239; border: 1px solid #fecdd3; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #f1f5f9; }
    th { color: #64748b; font-size: 12px; }
    .badge { display: inline-block; background: #f1f5f9; color: #334155; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div>
        <h1>🐷 ระบบจัดการบัญชีคุณครู (คุณหมูทวง V.2)</h1>
        <p>เพิ่ม ลบ และจัดการบัญชีเข้าสู่ระบบสำหรับคุณครูหลายคน</p>
      </div>
      <?php if ($isAdmin): ?>
        <form method="post" style="margin:0;">
          <input type="hidden" name="action" value="logout_admin" />
          <button type="submit" class="btn btn-light">ล็อกหน้าจัดการ</button>
        </form>
      <?php endif; ?>
    </div>

    <?php if ($flashMsg !== ''): ?>
      <div class="alert <?= $flashType === 'success' ? 'alert-success' : 'alert-error' ?>">
        <?= htmlspecialchars($flashMsg, ENT_QUOTES, 'UTF-8') ?>
      </div>
    <?php endif; ?>

    <?php if (!$isAdmin): ?>
      <div class="card" style="max-width:420px;margin:24px auto;">
        <h2 style="margin:0 0 8px;font-size:17px;">🔐 ยืนยันรหัสผู้ดูแลระบบ</h2>
        <p style="margin:0 0 16px;font-size:12px;color:#64748b;">
          กรอก Admin PIN เพื่อจัดการรายชื่อครู (ค่าเริ่มต้นคือ <code>1234</code> สามารถเปลี่ยนได้ใน <code>config.php</code>)
        </p>
        <form method="post">
          <input type="hidden" name="action" value="unlock" />
          <label>Admin PIN</label>
          <input type="password" name="pin" placeholder="กรอก PIN..." required autofocus style="margin-bottom:14px;" />
          <button type="submit" class="btn btn-primary" style="width:100%;">เข้าสู่หน้าจัดการครู</button>
        </form>
      </div>
    <?php else: ?>
      <div class="card">
        <h2 style="margin:0 0 14px;font-size:16px;">➕ เพิ่มบัญชีคุณครูใหม่</h2>
        <form method="post">
          <input type="hidden" name="action" value="add_teacher" />
          <div class="grid">
            <div>
              <label>ชื่อ-นามสกุลครู</label>
              <input type="text" name="name" placeholder="เช่น ครูสมชาย ใจดี" required />
            </div>
            <div>
              <label>วิชาที่สอน (ไม่บังคับ)</label>
              <input type="text" name="subject" placeholder="เช่น วิทยาการคำนวณ" />
            </div>
            <div>
              <label>ชื่อผู้ใช้ (Username สำหรับ Login)</label>
              <input type="text" name="username" placeholder="เช่น somchai" required />
            </div>
            <div>
              <label>รหัสผ่าน (Password)</label>
              <input type="password" name="password" placeholder="ตั้งรหัสผ่าน..." required />
            </div>
          </div>
          <div style="margin-top:16px;text-align:right;">
            <button type="submit" class="btn btn-primary">+ เพิ่มคุณครูเข้าระบบ</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h2 style="margin:0 0 12px;font-size:16px;">👩‍🏫 รายชื่อคุณครูในระบบ (<?= count($teachers) ?> คน)</h2>
        <?php if (count($teachers) === 0): ?>
          <p style="font-size:13px;color:#64748b;margin:0;">ยังไม่มีบัญชีครู กรุณาเพิ่มบัญชีครูด้านบนก่อนใช้งานหน้า Login</p>
        <?php else: ?>
          <div style="overflow-x:auto;">
            <table>
              <thead>
                <tr>
                  <th>ชื่อครู</th>
                  <th>Username</th>
                  <th>วิชา</th>
                  <th>วันที่เพิ่ม</th>
                  <th style="text-align:right;">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                <?php foreach ($teachers as $t): ?>
                  <tr>
                    <td><strong><?= htmlspecialchars($t['name'] ?? '', ENT_QUOTES, 'UTF-8') ?></strong></td>
                    <td><span class="badge"><?= htmlspecialchars($t['username'] ?? '', ENT_QUOTES, 'UTF-8') ?></span></td>
                    <td><?= htmlspecialchars(($t['subject'] ?? '') ?: '-', ENT_QUOTES, 'UTF-8') ?></td>
                    <td style="color:#64748b;font-size:12px;"><?= htmlspecialchars($t['createdAt'] ?? '', ENT_QUOTES, 'UTF-8') ?></td>
                    <td style="text-align:right;">
                      <form method="post" style="margin:0;" onsubmit="return confirm('ยืนยันลบบัญชีครูท่านนี้?');">
                        <input type="hidden" name="action" value="delete_teacher" />
                        <input type="hidden" name="id" value="<?= htmlspecialchars($t['id'] ?? '', ENT_QUOTES, 'UTF-8') ?>" />
                        <button type="submit" class="btn btn-danger">ลบ</button>
                      </form>
                    </td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    <?php endif; ?>
  </div>
</body>
</html>
