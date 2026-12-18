<?php
require_once __DIR__ . '/../config/db.php';

$method = $_SERVER['REQUEST_METHOD'];

function formatProductRow(array $row): array
{
    return [
        'id' => (int)$row['id'],
        'sellerId' => (int)$row['seller_id'],
        'sellerName' => $row['seller_name'],
        'name' => $row['name'],
        'category' => $row['category'],
        'description' => $row['description'],
        'image' => $row['image'],
        'price' => (float)$row['price'],
        'stock' => (int)$row['stock'],
        'isActive' => (bool)$row['is_active'],
        'createdAt' => $row['created_at']
    ];
}

function validateProductInput(array $input): array
{
    $name = trim($input['name'] ?? '');
    $category = trim($input['category'] ?? '');
    $description = trim($input['description'] ?? '');
    $image = trim($input['image'] ?? '');
    $price = $input['price'] ?? null;
    $stock = $input['stock'] ?? null;

    if ($name === '' || mb_strlen($name) < 3) {
        sendJson(400, ['success' => false, 'message' => 'Product name must be at least 3 characters.']);
    }
    if ($category === '') {
        sendJson(400, ['success' => false, 'message' => 'Please select a category.']);
    }
    if ($description === '' || mb_strlen($description) < 10) {
        sendJson(400, ['success' => false, 'message' => 'Description must be at least 10 characters.']);
    }
    if ($image === '' || (!str_starts_with($image, '/images/') && !preg_match('/^https?:\/\//i', $image))) {
        sendJson(400, ['success' => false, 'message' => 'Provide a valid image path (/images/...) or http(s) URL.']);
    }
    if (!is_numeric($price) || (float)$price <= 0) {
        sendJson(400, ['success' => false, 'message' => 'Price must be greater than ₹0.']);
    }
    if (!is_numeric($stock) || (int)$stock < 0) {
        sendJson(400, ['success' => false, 'message' => 'Stock quantity cannot be negative.']);
    }

    return [
        'name' => $name,
        'category' => $category,
        'description' => $description,
        'image' => $image,
        'price' => round((float)$price, 2),
        'stock' => (int)$stock
    ];
}

// GET /api/products.php or GET /api/products.php?id=1
if ($method === 'GET') {
    if (isset($_GET['id']) && $_GET['id'] !== '') {
        $id = (int)$_GET['id'];
        $stmt = mysqli_prepare(
            $conn,
            'SELECT p.id, p.seller_id, COALESCE(u.shop_name, u.name) AS seller_name,
                    p.name, p.category, p.description, p.image, p.price, p.stock, p.is_active, p.created_at
             FROM products p
             INNER JOIN users u ON p.seller_id = u.id
             WHERE p.id = ? AND p.is_active = 1
             LIMIT 1'
        );
        mysqli_stmt_bind_param($stmt, 'i', $id);
        mysqli_stmt_execute($stmt);
        $res = mysqli_stmt_get_result($stmt);
        $row = mysqli_fetch_assoc($res);
        mysqli_stmt_close($stmt);

        if (!$row) {
            sendJson(404, ['success' => false, 'message' => 'Product not found.']);
        }

        sendJson(200, ['success' => true, 'product' => formatProductRow($row)]);
    }

    $q = trim($_GET['q'] ?? '');
    $category = trim($_GET['category'] ?? '');
    $minPrice = isset($_GET['minPrice']) && $_GET['minPrice'] !== '' ? (float)$_GET['minPrice'] : null;
    $maxPrice = isset($_GET['maxPrice']) && $_GET['maxPrice'] !== '' ? (float)$_GET['maxPrice'] : null;
    $sort = trim($_GET['sort'] ?? 'newest');

    $where = ['p.is_active = 1'];
    $types = '';
    $params = [];

    if ($q !== '') {
        $where[] = '(p.name LIKE ? OR p.category LIKE ? OR p.description LIKE ? OR COALESCE(u.shop_name, u.name) LIKE ?)';
        $like = '%' . $q . '%';
        $types .= 'ssss';
        array_push($params, $like, $like, $like, $like);
    }

    if ($category !== '' && $category !== 'All') {
        $where[] = 'p.category = ?';
        $types .= 's';
        $params[] = $category;
    }

    if ($minPrice !== null) {
        $where[] = 'p.price >= ?';
        $types .= 'd';
        $params[] = $minPrice;
    }

    if ($maxPrice !== null) {
        $where[] = 'p.price <= ?';
        $types .= 'd';
        $params[] = $maxPrice;
    }

    $orderBy = 'ORDER BY p.id ASC';
    if ($sort === 'price_asc') {
        $orderBy = 'ORDER BY p.price ASC, p.id ASC';
    } elseif ($sort === 'price_desc') {
        $orderBy = 'ORDER BY p.price DESC, p.id ASC';
    } elseif ($sort === 'newest') {
        $orderBy = 'ORDER BY p.created_at DESC, p.id DESC';
    }

    $sql = 'SELECT p.id, p.seller_id, COALESCE(u.shop_name, u.name) AS seller_name,
                   p.name, p.category, p.description, p.image, p.price, p.stock, p.is_active, p.created_at
            FROM products p
            INNER JOIN users u ON p.seller_id = u.id
            WHERE ' . implode(' AND ', $where) . ' ' . $orderBy;

    $stmt = mysqli_prepare($conn, $sql);
    if ($types !== '') {
        mysqli_stmt_bind_param($stmt, $types, ...$params);
    }
    mysqli_stmt_execute($stmt);
    $res = mysqli_stmt_get_result($stmt);

    $products = [];
    while ($row = mysqli_fetch_assoc($res)) {
        $products[] = formatProductRow($row);
    }
    mysqli_stmt_close($stmt);

    sendJson(200, ['success' => true, 'products' => $products]);
}

// POST /api/products.php -> Create a new listing (Seller only)
if ($method === 'POST') {
    $seller = requireRole('seller');
    $data = validateProductInput(readJsonBody());

    $stmt = mysqli_prepare(
        $conn,
        'INSERT INTO products (seller_id, name, category, description, image, price, stock)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    mysqli_stmt_bind_param(
        $stmt,
        'issssdi',
        $seller['id'],
        $data['name'],
        $data['category'],
        $data['description'],
        $data['image'],
        $data['price'],
        $data['stock']
    );

    if (!mysqli_stmt_execute($stmt)) {
        mysqli_stmt_close($stmt);
        sendJson(500, ['success' => false, 'message' => 'Failed to create product listing.']);
    }

    $newId = (int)mysqli_insert_id($conn);
    mysqli_stmt_close($stmt);

    $getStmt = mysqli_prepare(
        $conn,
        'SELECT p.id, p.seller_id, COALESCE(u.shop_name, u.name) AS seller_name,
                p.name, p.category, p.description, p.image, p.price, p.stock, p.is_active, p.created_at
         FROM products p
         INNER JOIN users u ON p.seller_id = u.id
         WHERE p.id = ? LIMIT 1'
    );
    mysqli_stmt_bind_param($getStmt, 'i', $newId);
    mysqli_stmt_execute($getStmt);
    $created = mysqli_fetch_assoc(mysqli_stmt_get_result($getStmt));
    mysqli_stmt_close($getStmt);

    sendJson(201, ['success' => true, 'product' => formatProductRow($created)]);
}

// PUT /api/products.php -> Update an existing listing (Owner seller only)
if ($method === 'PUT') {
    $seller = requireRole('seller');
    $input = readJsonBody();
    $productId = (int)($input['id'] ?? 0);

    if ($productId <= 0) {
        sendJson(400, ['success' => false, 'message' => 'Valid product ID is required.']);
    }

    // Verify ownership before editing
    $checkStmt = mysqli_prepare($conn, 'SELECT seller_id, is_active FROM products WHERE id = ? LIMIT 1');
    mysqli_stmt_bind_param($checkStmt, 'i', $productId);
    mysqli_stmt_execute($checkStmt);
    $existing = mysqli_fetch_assoc(mysqli_stmt_get_result($checkStmt));
    mysqli_stmt_close($checkStmt);

    if (!$existing || (int)$existing['is_active'] !== 1) {
        sendJson(404, ['success' => false, 'message' => 'Product not found.']);
    }
    if ((int)$existing['seller_id'] !== $seller['id']) {
        sendJson(403, ['success' => false, 'message' => 'Forbidden: you can only edit your own products.']);
    }

    $data = validateProductInput($input);

    $updStmt = mysqli_prepare(
        $conn,
        'UPDATE products
         SET name = ?, category = ?, description = ?, image = ?, price = ?, stock = ?
         WHERE id = ? AND seller_id = ?'
    );
    mysqli_stmt_bind_param(
        $updStmt,
        'ssssdiii',
        $data['name'],
        $data['category'],
        $data['description'],
        $data['image'],
        $data['price'],
        $data['stock'],
        $productId,
        $seller['id']
    );

    if (!mysqli_stmt_execute($updStmt)) {
        mysqli_stmt_close($updStmt);
        sendJson(500, ['success' => false, 'message' => 'Failed to update product.']);
    }
    mysqli_stmt_close($updStmt);

    $getStmt = mysqli_prepare(
        $conn,
        'SELECT p.id, p.seller_id, COALESCE(u.shop_name, u.name) AS seller_name,
                p.name, p.category, p.description, p.image, p.price, p.stock, p.is_active, p.created_at
         FROM products p
         INNER JOIN users u ON p.seller_id = u.id
         WHERE p.id = ? LIMIT 1'
    );
    mysqli_stmt_bind_param($getStmt, 'i', $productId);
    mysqli_stmt_execute($getStmt);
    $updated = mysqli_fetch_assoc(mysqli_stmt_get_result($getStmt));
    mysqli_stmt_close($getStmt);

    sendJson(200, ['success' => true, 'product' => formatProductRow($updated)]);
}

// DELETE /api/products.php?id=1 -> Remove listing (Owner seller only; preserves past order snapshots)
if ($method === 'DELETE') {
    $seller = requireRole('seller');
    $body = readJsonBody();
    $productId = (int)($_GET['id'] ?? ($body['id'] ?? 0));

    if ($productId <= 0) {
        sendJson(400, ['success' => false, 'message' => 'Valid product ID is required.']);
    }

    $checkStmt = mysqli_prepare($conn, 'SELECT seller_id, is_active FROM products WHERE id = ? LIMIT 1');
    mysqli_stmt_bind_param($checkStmt, 'i', $productId);
    mysqli_stmt_execute($checkStmt);
    $existing = mysqli_fetch_assoc(mysqli_stmt_get_result($checkStmt));
    mysqli_stmt_close($checkStmt);

    if (!$existing || (int)$existing['is_active'] !== 1) {
        sendJson(404, ['success' => false, 'message' => 'Product not found.']);
    }
    if ((int)$existing['seller_id'] !== $seller['id']) {
        sendJson(403, ['success' => false, 'message' => 'Forbidden: you can only remove your own products.']);
    }

    // Soft delete keeps foreign keys safe while hiding listing from storefront
    $delStmt = mysqli_prepare($conn, 'UPDATE products SET is_active = 0 WHERE id = ? AND seller_id = ?');
    mysqli_stmt_bind_param($delStmt, 'ii', $productId, $seller['id']);
    mysqli_stmt_execute($delStmt);
    mysqli_stmt_close($delStmt);

    sendJson(200, ['success' => true, 'message' => 'Product listing removed. Past order details remain preserved.']);
}

sendJson(405, ['success' => false, 'message' => 'Method not allowed']);
