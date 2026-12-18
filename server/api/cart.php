<?php
require_once __DIR__ . '/../config/db.php';

$buyer = requireRole('buyer');
$buyerId = $buyer['id'];
$method = $_SERVER['REQUEST_METHOD'];

/**
 * Fetch buyer's cart items joined with live product price, stock, and seller name.
 */
function loadBuyerCart(mysqli $conn, int $buyerId): array
{
    $stmt = mysqli_prepare(
        $conn,
        'SELECT ci.product_id, ci.quantity,
                p.name, p.category, p.image, p.price, p.stock, p.is_active,
                p.seller_id, COALESCE(u.shop_name, u.name) AS seller_name
         FROM cart_items ci
         INNER JOIN products p ON ci.product_id = p.id
         INNER JOIN users u ON p.seller_id = u.id
         WHERE ci.buyer_id = ?
         ORDER BY ci.id ASC'
    );
    mysqli_stmt_bind_param($stmt, 'i', $buyerId);
    mysqli_stmt_execute($stmt);
    $res = mysqli_stmt_get_result($stmt);

    $items = [];
    while ($row = mysqli_fetch_assoc($res)) {
        $items[] = [
            'productId' => (int)$row['product_id'],
            'sellerId' => (int)$row['seller_id'],
            'sellerName' => $row['seller_name'],
            'name' => $row['name'],
            'category' => $row['category'],
            'image' => $row['image'],
            'price' => (float)$row['price'],
            'stock' => (int)$row['stock'],
            'isActive' => (bool)$row['is_active'],
            'quantity' => (int)$row['quantity']
        ];
    }
    mysqli_stmt_close($stmt);

    return $items;
}

// GET /api/cart.php -> Load saved cart from MySQL
if ($method === 'GET') {
    sendJson(200, ['success' => true, 'items' => loadBuyerCart($conn, $buyerId)]);
}

// POST /api/cart.php -> Add item or merge guest cart items on login
if ($method === 'POST') {
    $input = readJsonBody();
    $batch = isset($input['items']) && is_array($input['items'])
        ? $input['items']
        : [['productId' => $input['productId'] ?? 0, 'quantity' => $input['quantity'] ?? 1]];

    foreach ($batch as $entry) {
        $productId = (int)($entry['productId'] ?? 0);
        $qty = max(1, (int)($entry['quantity'] ?? 1));
        if ($productId <= 0) {
            continue;
        }

        $pStmt = mysqli_prepare($conn, 'SELECT stock, is_active FROM products WHERE id = ? LIMIT 1');
        mysqli_stmt_bind_param($pStmt, 'i', $productId);
        mysqli_stmt_execute($pStmt);
        $prod = mysqli_fetch_assoc(mysqli_stmt_get_result($pStmt));
        mysqli_stmt_close($pStmt);

        if (!$prod || (int)$prod['is_active'] !== 1 || (int)$prod['stock'] <= 0) {
            if (!isset($input['items'])) {
                sendJson(409, ['success' => false, 'message' => 'This product is currently out of stock.']);
            }
            continue;
        }

        $maxStock = (int)$prod['stock'];
        $cappedQty = min($qty, $maxStock);

        $upStmt = mysqli_prepare(
            $conn,
            'INSERT INTO cart_items (buyer_id, product_id, quantity)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE quantity = LEAST(quantity + VALUES(quantity), ?)'
        );
        mysqli_stmt_bind_param($upStmt, 'iiii', $buyerId, $productId, $cappedQty, $maxStock);
        mysqli_stmt_execute($upStmt);
        mysqli_stmt_close($upStmt);
    }

    sendJson(200, ['success' => true, 'items' => loadBuyerCart($conn, $buyerId)]);
}

// PUT /api/cart.php -> Update exact quantity for one item
if ($method === 'PUT') {
    $input = readJsonBody();
    $productId = (int)($input['productId'] ?? 0);
    $quantity = (int)($input['quantity'] ?? 0);

    if ($productId <= 0) {
        sendJson(400, ['success' => false, 'message' => 'Valid product ID is required.']);
    }

    if ($quantity <= 0) {
        $delStmt = mysqli_prepare($conn, 'DELETE FROM cart_items WHERE buyer_id = ? AND product_id = ?');
        mysqli_stmt_bind_param($delStmt, 'ii', $buyerId, $productId);
        mysqli_stmt_execute($delStmt);
        mysqli_stmt_close($delStmt);
        sendJson(200, ['success' => true, 'items' => loadBuyerCart($conn, $buyerId)]);
    }

    $pStmt = mysqli_prepare($conn, 'SELECT stock, is_active FROM products WHERE id = ? LIMIT 1');
    mysqli_stmt_bind_param($pStmt, 'i', $productId);
    mysqli_stmt_execute($pStmt);
    $prod = mysqli_fetch_assoc(mysqli_stmt_get_result($pStmt));
    mysqli_stmt_close($pStmt);

    if (!$prod || (int)$prod['is_active'] !== 1 || (int)$prod['stock'] <= 0) {
        sendJson(409, ['success' => false, 'message' => 'Product is unavailable or out of stock.']);
    }

    $finalQty = min($quantity, (int)$prod['stock']);
    $updStmt = mysqli_prepare($conn, 'UPDATE cart_items SET quantity = ? WHERE buyer_id = ? AND product_id = ?');
    mysqli_stmt_bind_param($updStmt, 'iii', $finalQty, $buyerId, $productId);
    mysqli_stmt_execute($updStmt);
    mysqli_stmt_close($updStmt);

    sendJson(200, ['success' => true, 'items' => loadBuyerCart($conn, $buyerId)]);
}

// DELETE /api/cart.php?productId=1 -> Remove one item or clear cart
if ($method === 'DELETE') {
    $productId = (int)($_GET['productId'] ?? 0);

    if ($productId > 0) {
        $stmt = mysqli_prepare($conn, 'DELETE FROM cart_items WHERE buyer_id = ? AND product_id = ?');
        mysqli_stmt_bind_param($stmt, 'ii', $buyerId, $productId);
    } else {
        $stmt = mysqli_prepare($conn, 'DELETE FROM cart_items WHERE buyer_id = ?');
        mysqli_stmt_bind_param($stmt, 'i', $buyerId);
    }
    mysqli_stmt_execute($stmt);
    mysqli_stmt_close($stmt);

    sendJson(200, ['success' => true, 'items' => loadBuyerCart($conn, $buyerId)]);
}

sendJson(405, ['success' => false, 'message' => 'Method not allowed']);
