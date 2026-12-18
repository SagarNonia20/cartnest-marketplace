<?php
/**
 * CartNest Database & Session Bootstrap (PHP + MySQLi)
 *
 * Uses MySQLi procedural functions with prepared statements,
 * PHP sessions for authentication, and JSON responses.
 */

// 1. Configure CORS for local development (Vite on localhost:5173 or XAMPP Apache)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (preg_match('/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/', $origin)) {
    header("Access-Control-Allow-Origin: $origin");
    header('Access-Control-Allow-Credentials: true');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');
header('Content-Type: application/json; charset=UTF-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}

// 2. Start PHP session cleanly so browser cookies track logged-in buyer/seller
if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.cookie_httponly', '1');
    ini_set('session.cookie_samesite', 'Lax');
    session_start();
}

// 3. Connect to MySQL using MySQLi (matches default Windows XAMPP settings)
$dbHost = getenv('CARTNEST_DB_HOST') ?: '127.0.0.1';
$dbUser = getenv('CARTNEST_DB_USER') ?: 'root';
$dbPass = getenv('CARTNEST_DB_PASS') ?: '';
$dbName = getenv('CARTNEST_DB_NAME') ?: 'cartnest_db';
$dbPort = (int)(getenv('CARTNEST_DB_PORT') ?: 3306);

mysqli_report(MYSQLI_REPORT_OFF);
$conn = @mysqli_connect($dbHost, $dbUser, $dbPass, $dbName, $dbPort);

if (!$conn) {
    sendJson(500, [
        'success' => false,
        'message' => 'Could not connect to MySQL database. Make sure MySQL is running and database.sql is imported.'
    ]);
}

mysqli_set_charset($conn, 'utf8mb4');

/**
 * Send a JSON response and stop script execution.
 */
function sendJson(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit();
}

/**
 * Read and decode JSON request body safely.
 */
function readJsonBody(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Require a logged-in user session and return user array.
 */
function requireLogin(): array
{
    if (empty($_SESSION['user_id']) || empty($_SESSION['user_role'])) {
        sendJson(401, [
            'success' => false,
            'message' => 'Please log in first to continue.'
        ]);
    }

    return [
        'id' => (int)$_SESSION['user_id'],
        'name' => $_SESSION['user_name'] ?? '',
        'email' => $_SESSION['user_email'] ?? '',
        'role' => $_SESSION['user_role'] ?? 'buyer',
        'shopName' => $_SESSION['shop_name'] ?? null
    ];
}

/**
 * Require a specific user role ('buyer' or 'seller').
 */
function requireRole(string $requiredRole): array
{
    $user = requireLogin();
    if ($user['role'] !== $requiredRole) {
        sendJson(403, [
            'success' => false,
            'message' => "Access denied. This action requires a {$requiredRole} account."
        ]);
    }
    return $user;
}
