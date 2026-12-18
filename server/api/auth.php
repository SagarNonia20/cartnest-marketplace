<?php
require_once __DIR__ . '/../config/db.php';

$method = $_SERVER['REQUEST_METHOD'];

// GET /api/auth.php -> Check active PHP session user
if ($method === 'GET') {
    if (empty($_SESSION['user_id'])) {
        sendJson(200, ['success' => true, 'user' => null]);
    }

    $stmt = mysqli_prepare($conn, 'SELECT id, name, email, role, shop_name FROM users WHERE id = ? LIMIT 1');
    $uid = (int)$_SESSION['user_id'];
    mysqli_stmt_bind_param($stmt, 'i', $uid);
    mysqli_stmt_execute($stmt);
    $res = mysqli_stmt_get_result($stmt);
    $row = mysqli_fetch_assoc($res);
    mysqli_stmt_close($stmt);

    if (!$row) {
        $_SESSION = [];
        sendJson(200, ['success' => true, 'user' => null]);
    }

    sendJson(200, [
        'success' => true,
        'user' => [
            'id' => (int)$row['id'],
            'name' => $row['name'],
            'email' => $row['email'],
            'role' => $row['role'],
            'shopName' => $row['shop_name']
        ]
    ]);
}

if ($method !== 'POST') {
    sendJson(405, ['success' => false, 'message' => 'Method not allowed']);
}

$input = readJsonBody();
$action = $input['action'] ?? 'login';

// POST /api/auth.php (action = logout)
if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            time() - 42000,
            $params['path'],
            $params['domain'],
            $params['secure'],
            $params['httponly']
        );
    }
    session_destroy();
    sendJson(200, ['success' => true, 'message' => 'Logged out successfully.']);
}

// POST /api/auth.php (action = register)
if ($action === 'register') {
    $name = trim($input['name'] ?? '');
    $email = strtolower(trim($input['email'] ?? ''));
    $password = (string)($input['password'] ?? '');
    $role = trim($input['role'] ?? 'buyer');
    $shopName = trim($input['shopName'] ?? '');

    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        sendJson(400, [
            'success' => false,
            'message' => 'Provide your full name, a valid email address, and a password of at least 6 characters.'
        ]);
    }

    if (!in_array($role, ['buyer', 'seller'], true)) {
        sendJson(400, ['success' => false, 'message' => 'Account role must be buyer or seller.']);
    }

    if ($role === 'seller' && $shopName === '') {
        sendJson(400, ['success' => false, 'message' => 'Please enter your seller shop name.']);
    }

    // Check if email already exists
    $checkStmt = mysqli_prepare($conn, 'SELECT id FROM users WHERE email = ? LIMIT 1');
    mysqli_stmt_bind_param($checkStmt, 's', $email);
    mysqli_stmt_execute($checkStmt);
    $checkRes = mysqli_stmt_get_result($checkStmt);
    $exists = mysqli_fetch_assoc($checkRes);
    mysqli_stmt_close($checkStmt);

    if ($exists) {
        sendJson(409, ['success' => false, 'message' => 'An account with this email already exists.']);
    }

    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    $finalShopName = $role === 'seller' ? $shopName : null;

    $insStmt = mysqli_prepare(
        $conn,
        'INSERT INTO users (name, email, password_hash, role, shop_name) VALUES (?, ?, ?, ?, ?)'
    );
    mysqli_stmt_bind_param($insStmt, 'sssss', $name, $email, $passwordHash, $role, $finalShopName);

    if (!mysqli_stmt_execute($insStmt)) {
        mysqli_stmt_close($insStmt);
        sendJson(500, ['success' => false, 'message' => 'Could not create account.']);
    }

    $newId = (int)mysqli_insert_id($conn);
    mysqli_stmt_close($insStmt);

    session_regenerate_id(true);
    $_SESSION['user_id'] = $newId;
    $_SESSION['user_name'] = $name;
    $_SESSION['user_email'] = $email;
    $_SESSION['user_role'] = $role;
    $_SESSION['shop_name'] = $finalShopName;

    sendJson(201, [
        'success' => true,
        'user' => [
            'id' => $newId,
            'name' => $name,
            'email' => $email,
            'role' => $role,
            'shopName' => $finalShopName
        ]
    ]);
}

// POST /api/auth.php (action = login)
if ($action === 'login') {
    $email = strtolower(trim($input['email'] ?? ''));
    $password = (string)($input['password'] ?? '');

    if ($email === '' || $password === '') {
        sendJson(400, ['success' => false, 'message' => 'Email and password are required.']);
    }

    $stmt = mysqli_prepare(
        $conn,
        'SELECT id, name, email, password_hash, role, shop_name FROM users WHERE email = ? LIMIT 1'
    );
    mysqli_stmt_bind_param($stmt, 's', $email);
    mysqli_stmt_execute($stmt);
    $res = mysqli_stmt_get_result($stmt);
    $user = mysqli_fetch_assoc($res);
    mysqli_stmt_close($stmt);

    if (!$user || !password_verify($password, $user['password_hash'])) {
        sendJson(401, ['success' => false, 'message' => 'Invalid email or password.']);
    }

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$user['id'];
    $_SESSION['user_name'] = $user['name'];
    $_SESSION['user_email'] = $user['email'];
    $_SESSION['user_role'] = $user['role'];
    $_SESSION['shop_name'] = $user['shop_name'];

    sendJson(200, [
        'success' => true,
        'user' => [
            'id' => (int)$user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
            'shopName' => $user['shop_name']
        ]
    ]);
}

sendJson(400, ['success' => false, 'message' => 'Unsupported auth action.']);
