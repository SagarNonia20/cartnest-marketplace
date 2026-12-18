import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatINR } from '../utils/format';
import CartItem from '../components/CartItem';

// Module 1 & 2: CartPage renders CartItem list using key={item.productId} and parent callbacks
const CartPage = ({
  user,
  cart,
  subtotal,
  shippingFee,
  totalAmount,
  onUpdateQty,
  onRemoveItem,
  onRefreshCart
}) => {
  const navigate = useNavigate();

  // Refresh live prices and stock from MySQL whenever the buyer visits the cart
  useEffect(() => {
    onRefreshCart();
  }, [onRefreshCart]);

  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const amountNeededForFreeDelivery = Math.max(0, 499 - subtotal);

  if (cart.length === 0) {
    return (
      <div className="container page-section">
        <div className="state-box">
          <h2>Your CartNest cart is empty</h2>
          <p className="muted-text">
            Add products from different sellers to your cart and place a Cash on Delivery order.
          </p>
          <Link to="/products" className="btn btn-accent">
            Browse Products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container page-section">
      <h1>
        Shopping Cart ({totalItemsCount} item{totalItemsCount === 1 ? '' : 's'})
      </h1>

      <div className="two-col-layout">
        <div className="cart-list">
          {cart.map((item) => (
            <CartItem
              key={item.productId}
              item={item}
              onUpdateQty={onUpdateQty}
              onRemoveItem={onRemoveItem}
            />
          ))}
        </div>

        <aside className="card-panel">
          <h2>Order Summary</h2>
          <hr className="divider" />

          <div className="summary-row">
            <span>Subtotal ({totalItemsCount} items)</span>
            <span>{formatINR(subtotal)}</span>
          </div>

          <div className="summary-row">
            <span>Delivery Charges</span>
            <span>{shippingFee === 0 ? 'FREE' : formatINR(shippingFee)}</span>
          </div>

          {amountNeededForFreeDelivery > 0 && (
            <p className="muted-text" style={{ marginBottom: '10px' }}>
              Add {formatINR(amountNeededForFreeDelivery)} more for FREE delivery.
            </p>
          )}

          <hr className="divider" />

          <div className="summary-row summary-total">
            <span>Final Amount</span>
            <span>{formatINR(totalAmount)}</span>
          </div>

          {user?.role === 'buyer' ? (
            <button
              type="button"
              className="btn btn-accent btn-full"
              onClick={() => navigate('/checkout')}
            >
              Proceed to Checkout
            </button>
          ) : (
            <Link to="/login" className="btn btn-primary btn-full">
              Log in as Buyer to Checkout
            </Link>
          )}

          <div style={{ marginTop: '10px', textAlign: 'center' }}>
            <Link to="/products" className="section-link">
              ← Continue Shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default CartPage;
