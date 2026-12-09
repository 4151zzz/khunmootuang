<?php
require_once __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

$raw = file_get_contents('php://input');
$body = json_decode($raw, true);
if (!is_array($body)) {
    jsonResponse(['success' => false, 'error' => 'Invalid JSON body'], 400);
}

$username = strtolower(trim((string)($body['username'] ?? '')));
$password = (string)($body['password'] ?? '');

if ($username === '' || $password === '') {
    jsonResponse(['success' => false, 'error' => 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'], 400);
}

$teachers = loadTeachers();
if (count($teachers) === 0) {
    jsonResponse([
        'success' => false,
        'error' => 'ยังไม่มีบัญชีครูในระบบ กรุณาเพิ่มบัญชีครูที่หน้า index.php ของเซิร์ฟเวอร์ก่อน',
    ], 404);
}

foreach ($teachers as $t) {
    if (strtolower((string)($t['username'] ?? '')) === $username) {
        $hash = (string)($t['passwordHash'] ?? '');
        if ($hash !== '' && password_verify($password, $hash)) {
            jsonResponse([
                'success' => true,
                'teacher' => [
                    'id' => $t['id'],
                    'name' => $t['name'],
                    'username' => $t['username'],
                    'subject' => $t['subject'] ?? '',
                    'role' => $t['role'] ?? 'teacher',
                ],
            ]);
        }
        jsonResponse(['success' => false, 'error' => 'รหัสผ่านไม่ถูกต้อง'], 401);
    }
}

jsonResponse(['success' => false, 'error' => 'ไม่พบชื่อผู้ใช้นี้ในระบบ'], 401);
