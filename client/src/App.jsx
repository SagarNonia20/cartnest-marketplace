import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import {
  addToSavedCart,
  fetchProducts,
  fetchSavedCart,
  fetchSessionUser,
  logoutUser,
  mergeSavedCart,
  removeSavedCartItem,
  updateSavedCartQty
} from './api/api';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import StatusMessage from './components/StatusMessage';
import ProtectedRoute from './components/ProtectedRoute';
import SellerLayout from './components/SellerLayout';
import HomePage from './pages/HomePage';
import ProductsPage from './pages/ProductsPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import OrdersPage from './pages/OrdersPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SellerDashboardPage from './pages/seller/SellerDashboardPage';
import SellerProductsPage from './pages/seller/SellerProductsPage';
import SellerOrdersPage from './pages/seller/SellerOrdersPage';

const GUEST_CART_KEY = 'cartnest_guest_cart';

function readGuestCart() {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

// Module 2: Root App holds shared cart + user state and passes callbacks down to child components
function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [cart, setCart] = useState(() => readGuestCart());
  const [searchQuery, setSearchQuery] = useState('');
  const [banner, setBanner] = useState({ text: '', type: 'success' });

  const showMessage = useCallback((text, type = 'success') => {
    setBanner({ text, type });
  }, []);

  // Auto-hide feedback banner after 5 seconds
  useEffect(() => {
    if (!banner.text) return undefined;
    const timer = setTimeout(() => {
      setBanner({ text: '', type: 'success' });
    }, 5000);
    return () => clearTimeout(timer);
  }, [banner]);

  // Restore PHP session and buyer's saved cart on page load / refresh
  useEffect(() => {
    let active = true;

    async function loadSessionAndCart() {
      try {
        const sessionUser = await fetchSessionUser();
        if (!active) return;
        setUser(sessionUser);

        if (sessionUser?.role === 'buyer') {
          const savedItems = await fetchSavedCart();
          if (active) setCart(savedItems);
        } else if (sessionUser?.role === 'seller') {
          if (active) setCart([]);
        }
      } catch {
        // Keep guest localStorage cart if PHP server is temporarily unreachable
      } finally {
        if (active) setAuthReady(true);
      }
    }

    loadSessionAndCart();
    return () => {
      active = false;
    };
  }, []);

  // Persist guest cart across refreshes when not signed in
  useEffect(() => {
    if (!user) {
      localStorage.setItem(GUEST_CART_KEY, JSON.stringify(cart));
    }
  }, [cart, user]);

  // Refresh cart items from MySQL so seller price or stock updates immediately appear in cart
  const handleRefreshCart = useCallback(async () => {
    try {
      if (user?.role === 'buyer') {
        const freshItems = await fetchSavedCart();
        setCart(freshItems);
        return;
      }

      const guestItems = readGuestCart();
      if (guestItems.length === 0) return;
      const latestProducts = await fetchProducts();
      const byId = new Map(latestProducts.map((p) => [p.id, p]));

      const synced = guestItems.map((item) => {
        const live = byId.get(item.productId);
        if (!live) {
          return { ...item, isActive: false, stock: 0 };
        }
        return {
          ...item,
          name: live.name,
          price: live.price,
          stock: live.stock,
          image: live.image,
          sellerName: live.sellerName,
          isActive: true
        };
      });
      setCart(synced);
    } catch {
      // Preserve current cart state if refresh request fails
    }
  }, [user]);

  const handleAuthSuccess = async (loggedInUser) => {
    setUser(loggedInUser);

    if (loggedInUser.role === 'buyer') {
      const guestItems = readGuestCart();
      try {
        let items;
        if (guestItems.length > 0) {
          items = await mergeSavedCart(
            guestItems.map((i) => ({ productId: i.productId, quantity: i.quantity }))
          );
          localStorage.removeItem(GUEST_CART_KEY);
        } else {
          items = await fetchSavedCart();
        }
        setCart(items);
      } catch {
        // Keep current cart if sync fails
      }
    } else {
      setCart([]);
    }

    showMessage(`Welcome, ${loggedInUser.name}!`);
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
    } catch {
      // Clear local session state even if request fails
    }
    setUser(null);
    setCart(readGuestCart());
    showMessage('Logged out successfully.');
  };

  const handleAddToCart = async (product, quantity = 1) => {
    if (user?.role === 'seller') {
      showMessage('Seller accounts cannot buy items. Log in as a Buyer to shop.', 'error');
      return false;
    }

    if (!product || product.stock <= 0) {
      showMessage('Sorry, this item is currently out of stock.', 'error');
      return false;
    }

    if (user?.role === 'buyer') {
      try {
        const updatedCart = await addToSavedCart(product.id, quantity);
        setCart(updatedCart);
        showMessage(`Added "${product.name}" to your cart.`);
        return true;
      } catch (err) {
        showMessage(err.message || 'Could not add item to cart.', 'error');
        return false;
      }
    }

    setCart((prevCart) => {
      const existing = prevCart.find((item) => item.productId === product.id);
      if (existing) {
        const nextQty = Math.min(existing.quantity + quantity, product.stock);
        return prevCart.map((item) =>
          item.productId === product.id ? { ...item, quantity: nextQty } : item
        );
      }
      return [
        ...prevCart,
        {
          productId: product.id,
          sellerId: product.sellerId,
          sellerName: product.sellerName,
          name: product.name,
          category: product.category,
          image: product.image,
          price: product.price,
          stock: product.stock,
          isActive: true,
          quantity: Math.min(quantity, product.stock)
        }
      ];
    });

    showMessage(`Added "${product.name}" to cart.`);
    return true;
  };

  const handleUpdateQty = async (productId, nextQty) => {
    if (nextQty <= 0) {
      await handleRemoveItem(productId);
      return;
    }

    if (user?.role === 'buyer') {
      try {
        const updatedCart = await updateSavedCartQty(productId, nextQty);
        setCart(updatedCart);
      } catch (err) {
        showMessage(err.message || 'Could not update quantity.', 'error');
      }
      return;
    }

    setCart((prevCart) =>
      prevCart.map((item) =>
        item.productId === productId
          ? { ...item, quantity: Math.min(nextQty, Math.max(1, item.stock || 1)) }
          : item
      )
    );
  };

  const handleRemoveItem = async (productId) => {
    if (user?.role === 'buyer') {
      try {
        const updatedCart = await removeSavedCartItem(productId);
        setCart(updatedCart);
        showMessage('Item removed from cart.');
      } catch (err) {
        showMessage(err.message || 'Could not remove item.', 'error');
      }
      return;
    }

    setCart((prevCart) => prevCart.filter((item) => item.productId !== productId));
    showMessage('Item removed from cart.');
  };

  const handleOrderSuccess = (result) => {
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
    showMessage(`Order #${result.orderNumber} placed successfully!`);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shippingFee = subtotal === 0 || subtotal >= 499 ? 0 : 40;
  const totalAmount = subtotal + shippingFee;

  return (
    <BrowserRouter>
      <div className="app-shell">
        <Navbar
          user={user}
          cartCount={cartCount}
          onSearch={setSearchQuery}
          onLogout={handleLogout}
        />

        <main className="main-area">
          <StatusMessage
            message={banner.text}
            type={banner.type}
            onClose={() => setBanner({ text: '', type: 'success' })}
          />

          <Routes>
            <Route path="/" element={<HomePage onAddToCart={handleAddToCart} />} />

            <Route
              path="/products"
              element={
                <ProductsPage
                  searchQuery={searchQuery}
                  onSearch={setSearchQuery}
                  onAddToCart={handleAddToCart}
                />
              }
            />

            {/* Module 2: Dynamic product detail route */}
            <Route
              path="/products/:id"
              element={<ProductDetailPage onAddToCart={handleAddToCart} />}
            />

            <Route
              path="/cart"
              element={
                <CartPage
                  user={user}
                  cart={cart}
                  subtotal={subtotal}
                  shippingFee={shippingFee}
                  totalAmount={totalAmount}
                  onUpdateQty={handleUpdateQty}
                  onRemoveItem={handleRemoveItem}
                  onRefreshCart={handleRefreshCart}
                />
              }
            />

            <Route
              path="/checkout"
              element={
                <ProtectedRoute user={user} authReady={authReady} requiredRole="buyer">
                  <CheckoutPage
                    user={user}
                    cart={cart}
                    subtotal={subtotal}
                    shippingFee={shippingFee}
                    totalAmount={totalAmount}
                    onRefreshCart={handleRefreshCart}
                    onOrderSuccess={handleOrderSuccess}
                    onShowMessage={showMessage}
                  />
                </ProtectedRoute>
              }
            />

            <Route
              path="/orders"
              element={
                <ProtectedRoute user={user} authReady={authReady} requiredRole="buyer">
                  <OrdersPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/login"
              element={
                <LoginPage
                  onAuthSuccess={handleAuthSuccess}
                  onShowMessage={showMessage}
                />
              }
            />

            <Route
              path="/register"
              element={
                <RegisterPage
                  onAuthSuccess={handleAuthSuccess}
                  onShowMessage={showMessage}
                />
              }
            />

            {/* Module 2: Nested Seller Routes */}
            <Route
              path="/seller"
              element={
                <ProtectedRoute user={user} authReady={authReady} requiredRole="seller">
                  <SellerLayout user={user} />
                </ProtectedRoute>
              }
            >
              <Route index element={<SellerDashboardPage />} />
              <Route
                path="products"
                element={<SellerProductsPage onShowMessage={showMessage} />}
              />
              <Route
                path="orders"
                element={<SellerOrdersPage onShowMessage={showMessage} />}
              />
            </Route>

            <Route
              path="*"
              element={
                <div className="container page-section">
                  <div className="state-box">
                    <h2>404 — Page Not Found</h2>
                    <p className="muted-text">The page you requested does not exist.</p>
                    <Link to="/" className="btn btn-accent">
                      Return Home
                    </Link>
                  </div>
                </div>
              }
            />
          </Routes>
        </main>

        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
