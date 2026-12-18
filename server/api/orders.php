<?php
require_once __DIR__ . '/../config/db.php';

$buyer = requireRole('buyer');
$buyerId = $buyer['id'];
$method = $_SERVER['REQUEST_METHOD'];

// GET /api/orders.php -> Buyer views only their own orders and per-seller item statuses
if ($method === 'GET') {
    $orderStmt = mysqli_prepare(
        $conn,
        'SELECT id, order_number, delivery_name, phone, address, pin_code,
                payment_method, subtotal, shipping_fee, total_amount, created_at
         FROM orders
         WHERE buyer_id = ?
         ORDER BY id DESC'
    );
    mysqli_stmt_bind_param($orderStmt, 'i', $buyerId);
    mysqli_stmt_execute($orderStmt);
    $orderRes = mysqli_stmt_get_result($orderStmt);

    $orders = [];
    while ($orderRow = mysqli_fetch_assoc($orderRes)) {
        $oid = (int)$orderRow['id'];
        $itemStmt = mysqli_prepare(
            $conn,
            'SELECT oi.id, oi.product_id, oi.seller_id, oi.seller_name,
                    oi.product_name, oi.product_image, oi.unit_price, oi.quantity,
                    oi.line_total, oi.status,
                    COALESCE(p.is_active, 0) AS product_is_active
             FROM order_items oi
             LEFT JOIN products p ON oi.product_id = p.id
             WHERE oi.order_id = ?
             ORDER BY oi.id ASC'
        );
        mysqli_stmt_bind_param($itemStmt, 'i', $oid);
        mysqli_stmt_execute($itemStmt);
        $itemRes = mysqli_stmt_get_result($itemStmt);

        $items = [];
        while ($item = mysqli_fetch_assoc($itemRes)) {
            $items[] = [
                'id' => (int)$item['id'],
                'productId' => $item['product_id'] !== null ? (int)$item['product_id'] : null,
                'sellerId' => (int)$item['seller_id'],
                'sellerName' => $item['seller_name'],
                'productName' => $item['product_name'],
                'productImage' => $item['product_image'],
                'unitPrice' => (float)$item['unit_price'],
                'quantity' => (int)$item['quantity'],
                'lineTotal' => (float)$item['line_total'],
                'status' => $item['status'],
                'productIsActive' => (bool)$item['product_is_active']
            ];
        }
        mysqli_stmt_close($itemStmt);

        $orders[] = [
            'id' => $oid,
            'orderNumber' => $orderRow['order_number'],
            'deliveryName' => $orderRow['delivery_name'],
            'phone' => $orderRow['phone'],
            'address' => $orderRow['address'],
            'pinCode' => $orderRow['pin_code'],
            'paymentMethod' => $orderRow['payment_method'],
            'subtotal' => (float)$orderRow['subtotal'],
            'shippingFee' => (float)$orderRow['shipping_fee'],
            'totalAmount' => (float)$orderRow['total_amount'],
            'createdAt' => $orderRow['created_at'],
            'items' => $items
        ];
    }
    mysqli_stmt_close($orderStmt);

    sendJson(200, ['success' => true, 'orders' => $orders]);
}

// POST /api/orders.php -> Atomic COD checkout with MySQL transaction & row locking
if ($method === 'POST') {
    $input = readJsonBody();
    $deliveryName = trim($input['deliveryName'] ?? '');
    $phone = trim($input['phone'] ?? '');
    $address = trim($input['address'] ?? '');
    $pinCode = trim($input['pinCode'] ?? '');
    $rawItems = $input['items'] ?? [];

    if ($deliveryName === '' || mb_strlen($deliveryName) < 2) {
        sendJson(400, ['success' => false, 'message' => 'Please enter the recipient delivery name.']);
    }
    if (!preg_match('/^[6-9][0-9]{9}$/', $phone)) {
        sendJson(400, ['success' => false, 'message' => 'Enter a valid 10-digit Indian mobile number starting with 6-9.']);
    }
    if ($address === '' || mb_strlen($address) < 5) {
        sendJson(400, ['success' => false, 'message' => 'Please enter a complete delivery address.']);
    }
    if (!preg_match('/^[1-9][0-9]{5}$/', $pinCode)) {
        sendJson(400, ['success' => false, 'message' => 'Enter a valid 6-digit Indian PIN code (cannot start with 0).']);
    }
    if (!is_array($rawItems) || count($rawItems) === 0) {
        sendJson(400, ['success' => false, 'message' => 'Your cart is empty.']);
    }

    // Aggregate quantities by productId and sort ascending to avoid lock deadlocks
    $requestedMap = [];
    foreach ($rawItems as $entry) {
        $pid = (int)($entry['productId'] ?? 0);
        $qty = (int)($entry['quantity'] ?? 0);
        if ($pid <= 0 || $qty <= 0) {
            sendJson(400, ['success' => false, 'message' => 'Invalid product quantity in cart.']);
        }
        $requestedMap[$pid] = ($requestedMap[$pid] ?? 0) + $qty;
    }
    ksort($requestedMap);

    // Start database transaction so stock validation, deduction & order creation are atomic
    mysqli_begin_transaction($conn);

    try {
        $lockStmt = mysqli_prepare(
            $conn,
            'SELECT p.id, p.seller_id, COALESCE(u.shop_name, u.name) AS seller_name,
                    p.name, p.image, p.price, p.stock, p.is_active
             FROM products p
             INNER JOIN users u ON p.seller_id = u.id
             WHERE p.id = ?
             FOR UPDATE'
        );

        $resolvedItems = [];
        $unavailableMessages = [];
        $unavailableDetails = [];
        $subtotal = 0.0;

        foreach ($requestedMap as $pid => $qty) {
            mysqli_stmt_bind_param($lockStmt, 'i', $pid);
            mysqli_stmt_execute($lockStmt);
            $prod = mysqli_fetch_assoc(mysqli_stmt_get_result($lockStmt));

            if (!$prod || (int)$prod['is_active'] !== 1) {
                $label = $prod ? $prod['name'] : "Product #$pid";
                $unavailableMessages[] = "\"{$label}\" is no longer available";
                $unavailableDetails[] = ['productId' => $pid, 'name' => $label, 'availableStock' => 0];
                continue;
            }

            $availableStock = (int)$prod['stock'];
            if ($availableStock < $qty) {
                if ($availableStock <= 0) {
                    $unavailableMessages[] = "\"{$prod['name']}\" is out of stock";
                } else {
                    $unavailableMessages[] = "\"{$prod['name']}\" has only {$availableStock} unit(s) left (requested {$qty})";
                }
                $unavailableDetails[] = [
                    'productId' => $pid,
                    'name' => $prod['name'],
                    'availableStock' => $availableStock
                ];
                continue;
            }

            // Use price currently stored in MySQL (never trust client price)
            $unitPrice = round((float)$prod['price'], 2);
            $lineTotal = round($unitPrice * $qty, 2);
            $subtotal += $lineTotal;

            $resolvedItems[] = [
                'productId' => (int)$prod['id'],
                'sellerId' => (int)$prod['seller_id'],
                'sellerName' => $prod['seller_name'],
                'productName' => $prod['name'],
                'productImage' => $prod['image'],
                'unitPrice' => $unitPrice,
                'quantity' => $qty,
                'lineTotal' => $lineTotal
            ];
        }
        mysqli_stmt_close($lockStmt);

        // If any item is sold out or insufficient, rollback and keep buyer's cart untouched
        if (count($unavailableMessages) > 0) {
            mysqli_rollback($conn);
            sendJson(409, [
                'success' => false,
                'message' => 'Cannot place order because ' . implode('; ', $unavailableMessages) . '. Your cart has been kept so you can update quantities.',
                'unavailableItems' => $unavailableDetails
            ]);
        }

        $subtotal = round($subtotal, 2);
        $shippingFee = $subtotal >= 499 ? 0.00 : 40.00;
        $totalAmount = round($subtotal + $shippingFee, 2);
        $paymentMethod = 'Cash on Delivery';

        // Deduct stock safely with stock >= qty guard
        $stockStmt = mysqli_prepare(
            $conn,
            'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ? AND is_active = 1'
        );
        foreach ($resolvedItems as $item) {
            mysqli_stmt_bind_param($stockStmt, 'iii', $item['quantity'], $item['productId'], $item['quantity']);
            mysqli_stmt_execute($stockStmt);
            if (mysqli_stmt_affected_rows($stockStmt) !== 1) {
                mysqli_stmt_close($stockStmt);
                mysqli_rollback($conn);
                sendJson(409, [
                    'success' => false,
                    'message' => "\"{$item['productName']}\" just sold out. Your cart has been kept."
                ]);
            }
        }
        mysqli_stmt_close($stockStmt);

        // Insert order row with temporary unique number, then assign readable CN-100X
        $tempNumber = 'TMP-' . bin2hex(random_bytes(6));
        $insOrderStmt = mysqli_prepare(
            $conn,
            'INSERT INTO orders (order_number, buyer_id, delivery_name, phone, address, pin_code, payment_method, subtotal, shipping_fee, total_amount)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        mysqli_stmt_bind_param(
            $insOrderStmt,
            'sisssssddd',
            $tempNumber,
            $buyerId,
            $deliveryName,
            $phone,
            $address,
            $pinCode,
            $paymentMethod,
            $subtotal,
            $shippingFee,
            $totalAmount
        );
        if (!mysqli_stmt_execute($insOrderStmt)) {
            mysqli_stmt_close($insOrderStmt);
            mysqli_rollback($conn);
            sendJson(500, ['success' => false, 'message' => 'Could not save order.']);
        }
        $orderId = (int)mysqli_insert_id($conn);
        mysqli_stmt_close($insOrderStmt);

        $orderNumber = 'CN-' . (1000 + $orderId);
        $numStmt = mysqli_prepare($conn, 'UPDATE orders SET order_number = ? WHERE id = ?');
        mysqli_stmt_bind_param($numStmt, 'si', $orderNumber, $orderId);
        mysqli_stmt_execute($numStmt);
        mysqli_stmt_close($numStmt);

        // Insert each seller item with price & product snapshot
        $insItemStmt = mysqli_prepare(
            $conn,
            "INSERT INTO order_items (order_id, product_id, seller_id, seller_name, product_name, product_image, unit_price, quantity, line_total, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Placed')"
        );
        foreach ($resolvedItems as $item) {
            mysqli_stmt_bind_param(
                $insItemStmt,
                'iiisssdid',
                $orderId,
                $item['productId'],
                $item['sellerId'],
                $item['sellerName'],
                $item['productName'],
                $item['productImage'],
                $item['unitPrice'],
                $item['quantity'],
                $item['lineTotal']
            );
            if (!mysqli_stmt_execute($insItemStmt)) {
                mysqli_stmt_close($insItemStmt);
                mysqli_rollback($conn);
                sendJson(500, ['success' => false, 'message' => 'Could not save order items.']);
            }
        }
        mysqli_stmt_close($insItemStmt);

        // Clear buyer's persisted cart after order commits cleanly
        $clearCartStmt = mysqli_prepare($conn, 'DELETE FROM cart_items WHERE buyer_id = ?');
        mysqli_stmt_bind_param($clearCartStmt, 'i', $buyerId);
        mysqli_stmt_execute($clearCartStmt);
        mysqli_stmt_close($clearCartStmt);

        mysqli_commit($conn);

        sendJson(201, [
            'success' => true,
            'orderId' => $orderId,
            'orderNumber' => $orderNumber,
            'totalAmount' => $totalAmount
        ]);
    } catch (Throwable $e) {
        mysqli_rollback($conn);
        sendJson(500, ['success' => false, 'message' => 'Checkout failed due to a server error. Please try again.']);
    }
}

sendJson(405, ['success' => false, 'message' => 'Method not allowed']);
