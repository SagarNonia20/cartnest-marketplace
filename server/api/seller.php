<?php
require_once __DIR__ . '/../config/db.php';

$seller = requireRole('seller');
$sellerId = $seller['id'];
$method = $_SERVER['REQUEST_METHOD'];

// GET /api/seller.php -> Seller dashboard KPIs, own products, and own order portions
if ($method === 'GET') {
    // 1. Active listings count
    $stmt1 = mysqli_prepare($conn, 'SELECT COUNT(*) AS cnt FROM products WHERE seller_id = ? AND is_active = 1');
    mysqli_stmt_bind_param($stmt1, 'i', $sellerId);
    mysqli_stmt_execute($stmt1);
    $activeListings = (int)(mysqli_fetch_assoc(mysqli_stmt_get_result($stmt1))['cnt'] ?? 0);
    mysqli_stmt_close($stmt1);

    // 2. Low-stock items count (stock <= 5)
    $stmt2 = mysqli_prepare($conn, 'SELECT COUNT(*) AS cnt FROM products WHERE seller_id = ? AND is_active = 1 AND stock <= 5');
    mysqli_stmt_bind_param($stmt2, 'i', $sellerId);
    mysqli_stmt_execute($stmt2);
    $lowStockCount = (int)(mysqli_fetch_assoc(mysqli_stmt_get_result($stmt2))['cnt'] ?? 0);
    mysqli_stmt_close($stmt2);

    // 3. Pending orders count (orders where this seller still has non-Delivered items)
    $stmt3 = mysqli_prepare(
        $conn,
        "SELECT COUNT(DISTINCT order_id) AS cnt
         FROM order_items
         WHERE seller_id = ? AND status != 'Delivered'"
    );
    mysqli_stmt_bind_param($stmt3, 'i', $sellerId);
    mysqli_stmt_execute($stmt3);
    $pendingOrdersCount = (int)(mysqli_fetch_assoc(mysqli_stmt_get_result($stmt3))['cnt'] ?? 0);
    mysqli_stmt_close($stmt3);

    // 4. Delivered sales in ₹ calculated from MySQL order_items
    $stmt4 = mysqli_prepare(
        $conn,
        "SELECT COALESCE(SUM(line_total), 0) AS total
         FROM order_items
         WHERE seller_id = ? AND status = 'Delivered'"
    );
    mysqli_stmt_bind_param($stmt4, 'i', $sellerId);
    mysqli_stmt_execute($stmt4);
    $deliveredSales = (float)(mysqli_fetch_assoc(mysqli_stmt_get_result($stmt4))['total'] ?? 0);
    mysqli_stmt_close($stmt4);

    // 5. Seller's own active products
    $prodStmt = mysqli_prepare(
        $conn,
        'SELECT p.id, p.seller_id, COALESCE(u.shop_name, u.name) AS seller_name,
                p.name, p.category, p.description, p.image, p.price, p.stock, p.is_active, p.created_at
         FROM products p
         INNER JOIN users u ON p.seller_id = u.id
         WHERE p.seller_id = ? AND p.is_active = 1
         ORDER BY p.id DESC'
    );
    mysqli_stmt_bind_param($prodStmt, 'i', $sellerId);
    mysqli_stmt_execute($prodStmt);
    $prodRes = mysqli_stmt_get_result($prodStmt);

    $products = [];
    while ($p = mysqli_fetch_assoc($prodRes)) {
        $products[] = [
            'id' => (int)$p['id'],
            'sellerId' => (int)$p['seller_id'],
            'sellerName' => $p['seller_name'],
            'name' => $p['name'],
            'category' => $p['category'],
            'description' => $p['description'],
            'image' => $p['image'],
            'price' => (float)$p['price'],
            'stock' => (int)$p['stock'],
            'createdAt' => $p['created_at']
        ];
    }
    mysqli_stmt_close($prodStmt);

    // 6. Seller's own portion of orders ONLY (never shows other sellers' items)
    $ordStmt = mysqli_prepare(
        $conn,
        'SELECT o.id AS order_id, o.order_number, o.delivery_name, o.phone,
                o.address, o.pin_code, o.payment_method, o.created_at,
                oi.id AS item_id, oi.product_id, oi.product_name, oi.product_image,
                oi.unit_price, oi.quantity, oi.line_total, oi.status
         FROM order_items oi
         INNER JOIN orders o ON oi.order_id = o.id
         WHERE oi.seller_id = ?
         ORDER BY o.id DESC, oi.id ASC'
    );
    mysqli_stmt_bind_param($ordStmt, 'i', $sellerId);
    mysqli_stmt_execute($ordStmt);
    $ordRes = mysqli_stmt_get_result($ordStmt);

    $groupedOrders = [];
    while ($row = mysqli_fetch_assoc($ordRes)) {
        $oid = (int)$row['order_id'];
        if (!isset($groupedOrders[$oid])) {
            $groupedOrders[$oid] = [
                'orderId' => $oid,
                'orderNumber' => $row['order_number'],
                'deliveryName' => $row['delivery_name'],
                'phone' => $row['phone'],
                'address' => $row['address'],
                'pinCode' => $row['pin_code'],
                'paymentMethod' => $row['payment_method'],
                'createdAt' => $row['created_at'],
                'status' => $row['status'],
                'sellerSubtotal' => 0.0,
                'items' => []
            ];
        }

        $lineTotal = (float)$row['line_total'];
        $groupedOrders[$oid]['sellerSubtotal'] = round($groupedOrders[$oid]['sellerSubtotal'] + $lineTotal, 2);
        $groupedOrders[$oid]['items'][] = [
            'id' => (int)$row['item_id'],
            'productId' => $row['product_id'] !== null ? (int)$row['product_id'] : null,
            'productName' => $row['product_name'],
            'productImage' => $row['product_image'],
            'unitPrice' => (float)$row['unit_price'],
            'quantity' => (int)$row['quantity'],
            'lineTotal' => $lineTotal,
            'status' => $row['status']
        ];
    }
    mysqli_stmt_close($ordStmt);

    sendJson(200, [
        'success' => true,
        'stats' => [
            'activeListings' => $activeListings,
            'lowStockCount' => $lowStockCount,
            'pendingOrdersCount' => $pendingOrdersCount,
            'deliveredSales' => round($deliveredSales, 2)
        ],
        'products' => $products,
        'orders' => array_values($groupedOrders)
    ]);
}

// PUT /api/seller.php -> Update only this seller's portion of an order (Placed -> Packed -> Shipped -> Delivered)
if ($method === 'PUT') {
    $input = readJsonBody();
    $orderId = (int)($input['orderId'] ?? 0);
    $nextStatus = trim($input['status'] ?? '');

    $stages = [
        'Placed' => 0,
        'Packed' => 1,
        'Shipped' => 2,
        'Delivered' => 3
    ];

    if ($orderId <= 0 || !array_key_exists($nextStatus, $stages)) {
        sendJson(400, ['success' => false, 'message' => 'Provide a valid orderId and status (Placed, Packed, Shipped, or Delivered).']);
    }

    // Verify ownership: ensure this seller actually owns items in this order
    $checkStmt = mysqli_prepare(
        $conn,
        'SELECT status FROM order_items WHERE order_id = ? AND seller_id = ? LIMIT 1'
    );
    mysqli_stmt_bind_param($checkStmt, 'ii', $orderId, $sellerId);
    mysqli_stmt_execute($checkStmt);
    $existing = mysqli_fetch_assoc(mysqli_stmt_get_result($checkStmt));
    mysqli_stmt_close($checkStmt);

    if (!$existing) {
        sendJson(403, ['success' => false, 'message' => 'Forbidden: this order does not contain your items.']);
    }

    $currentStage = $stages[$existing['status']] ?? 0;
    $nextStage = $stages[$nextStatus];
    if ($nextStage < $currentStage) {
        sendJson(400, ['success' => false, 'message' => 'Order status cannot move backwards.']);
    }

    $updStmt = mysqli_prepare(
        $conn,
        'UPDATE order_items SET status = ? WHERE order_id = ? AND seller_id = ?'
    );
    mysqli_stmt_bind_param($updStmt, 'sii', $nextStatus, $orderId, $sellerId);
    mysqli_stmt_execute($updStmt);
    mysqli_stmt_close($updStmt);

    sendJson(200, [
        'success' => true,
        'orderId' => $orderId,
        'status' => $nextStatus
    ]);
}

sendJson(405, ['success' => false, 'message' => 'Method not allowed']);
