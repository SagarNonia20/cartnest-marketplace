import { Link } from 'react-router-dom';
import { formatINR } from '../utils/format';

// Module 1: CartItem built as an arrow function component with destructured props & callback functions
const CartItem = ({ item, onUpdateQty, onRemoveItem }) => {
  const {
    productId,
    name,
    image,
    price,
    quantity,
    stock,
    sellerName,
    isActive = true
  } = item;

  const lineTotal = price * quantity;
  const unavailable = !isActive || stock <= 0;

  return (
    <div className="cart-item-row">
      <Link to={`/products/${productId}`}>
        <img src={image} alt={name} className="cart-item-img" />
      </Link>

      <div className="cart-item-details">
        <Link to={`/products/${productId}`} className="product-title">
          {name}
        </Link>

        <p className="product-seller">Seller: {sellerName}</p>
        <p className="muted-text">Unit price: {formatINR(price)}</p>

        {unavailable ? (
          <p className="stock-out">
            {!isActive ? 'Listing removed by seller' : 'Currently out of stock'}
          </p>
        ) : (
          <p className={stock <= 5 ? 'stock-low' : 'stock-ok'}>
            {stock} unit{stock === 1 ? '' : 's'} available
          </p>
        )}

        <div className="cart-item-actions">
          <div className="qty-stepper">
            <button
              type="button"
              aria-label={`Decrease quantity of ${name}`}
              onClick={() => onUpdateQty(productId, quantity - 1)}
            >
              −
            </button>
            <span>{quantity}</span>
            <button
              type="button"
              aria-label={`Increase quantity of ${name}`}
              disabled={unavailable || quantity >= stock}
              onClick={() => onUpdateQty(productId, quantity + 1)}
            >
              +
            </button>
          </div>

          <button
            type="button"
            className="btn btn-danger"
            onClick={() => onRemoveItem(productId)}
          >
            Remove
          </button>
        </div>
      </div>

      <div className="cart-line-total">{formatINR(lineTotal)}</div>
    </div>
  );
};

export default CartItem;
