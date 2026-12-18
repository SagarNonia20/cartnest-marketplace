import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { placeOrder } from '../api/api';
import { formatINR } from '../utils/format';

// Module 3: Controlled checkout form with useState, onChange, onSubmit, preventDefault(), and validation
const CheckoutPage = ({
  user,
  cart,
  subtotal,
  shippingFee,
  totalAmount,
  onRefreshCart,
  onOrderSuccess,
  onShowMessage
}) => {
  const navigate = useNavigate();

  const [deliveryName, setDeliveryName] = useState(user?.name || '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    onRefreshCart();
  }, [onRefreshCart]);

  if (cart.length === 0) {
    return (
      <div className="container page-section">
        <div className="state-box">
          <h2>Your cart is empty</h2>
          <p className="muted-text">Add products before proceeding to checkout.</p>
          <Link to="/products" className="btn btn-accent">
            Shop Products
          </Link>
        </div>
      </div>
    );
  }

  const validateFields = () => {
    const nextErrors = {};

    if (!deliveryName.trim() || deliveryName.trim().length < 2) {
      nextErrors.deliveryName = 'Enter the recipient delivery name (at least 2 characters).';
    }
    if (!/^[6-9][0-9]{9}$/.test(phone.trim())) {
      nextErrors.phone = 'Enter a valid 10-digit Indian mobile number starting with 6-9.';
    }
    if (!address.trim() || address.trim().length < 5) {
      nextErrors.address = 'Enter your house number, street, city, and state.';
    }
    if (!/^[1-9][0-9]{5}$/.test(pinCode.trim())) {
      nextErrors.pinCode = 'Enter a valid 6-digit Indian PIN code (cannot start with 0).';
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleFillDemoAddress = () => {
    setDeliveryName(user?.name || 'Sagar Kumar');
    setPhone('9876543210');
    setPinCode('700125');
    setAddress('Hostel Block B, Ramkrishnapur Road, Barasat, Kolkata, West Bengal');
    setErrors({});
    setServerError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');

    if (!validateFields()) {
      onShowMessage('Please fix the highlighted delivery fields.', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const result = await placeOrder({
        deliveryName: deliveryName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        pinCode: pinCode.trim(),
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity
        }))
      });

      onOrderSuccess(result);
      navigate(`/orders?placed=${encodeURIComponent(result.orderNumber)}`);
    } catch (err) {
      // Keep cart intact and show which item is unavailable if stock ran out
      setServerError(err.message || 'Could not place order.');
      onShowMessage(err.message || 'Order failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container page-section">
      <div className="catalog-top">
        <div>
          <h1>Checkout — Cash on Delivery</h1>
          <p className="muted-text">
            Enter your delivery details and review the final order summary before placing your order.
          </p>
        </div>

        <button type="button" className="btn btn-outline" onClick={handleFillDemoAddress}>
          Fill Sample Address
        </button>
      </div>

      {serverError && (
        <div className="status-banner error" role="alert" style={{ marginBottom: '16px' }}>
          <span>{serverError}</span>
        </div>
      )}

      <div className="two-col-layout">
        <form className="card-panel form-stack" onSubmit={handleSubmit} noValidate>
          <h2>Delivery Details</h2>

          <label className="form-field">
            <span>Delivery Name</span>
            <input
              type="text"
              value={deliveryName}
              onChange={(e) => setDeliveryName(e.target.value)}
              placeholder="e.g. Sagar Kumar"
            />
            {errors.deliveryName && <span className="field-error">{errors.deliveryName}</span>}
          </label>

          <div className="form-grid-two">
            <label className="form-field">
              <span>Mobile Number (10 digits)</span>
              <input
                type="tel"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="9876543210"
              />
              {errors.phone && <span className="field-error">{errors.phone}</span>}
            </label>

            <label className="form-field">
              <span>PIN Code (6 digits)</span>
              <input
                type="text"
                maxLength={6}
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
                placeholder="700125"
              />
              {errors.pinCode && <span className="field-error">{errors.pinCode}</span>}
            </label>
          </div>

          <label className="form-field">
            <span>Complete Delivery Address</span>
            <textarea
              rows={3}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/Hostel No., Street, City, State"
            />
            {errors.address && <span className="field-error">{errors.address}</span>}
          </label>

          <div className="cod-box">
            <strong>Payment Method: Cash on Delivery (COD)</strong>
            <p>Pay {formatINR(totalAmount)} in cash when your order arrives at your doorstep.</p>
          </div>

          <button type="submit" className="btn btn-accent btn-full" disabled={submitting}>
            {submitting ? 'Placing Order...' : 'Place order'}
          </button>
        </form>

        <aside className="card-panel">
          <h2>Final Order Summary</h2>
          <hr className="divider" />

          <div className="form-stack" style={{ gap: '10px' }}>
            {cart.map((item) => (
              <div key={item.productId} className="summary-row" style={{ marginBottom: 0 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {item.name} × {item.quantity}
                  </div>
                  <div className="muted-text" style={{ fontSize: '0.8rem' }}>
                    Seller: {item.sellerName}
                  </div>
                </div>
                <strong>{formatINR(item.price * item.quantity)}</strong>
              </div>
            ))}
          </div>

          <hr className="divider" />

          <div className="summary-row">
            <span>Items Subtotal</span>
            <span>{formatINR(subtotal)}</span>
          </div>

          <div className="summary-row">
            <span>Delivery Charges</span>
            <span>{shippingFee === 0 ? 'FREE' : formatINR(shippingFee)}</span>
          </div>

          <hr className="divider" />

          <div className="summary-row summary-total">
            <span>Total Payable (COD)</span>
            <span>{formatINR(totalAmount)}</span>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default CheckoutPage;
