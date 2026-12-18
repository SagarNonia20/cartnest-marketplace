import { Link } from 'react-router-dom';
import { formatINR } from '../utils/format';

// Module 1: Arrow function component using JSX, props, destructuring, and arrow event handlers
const ProductCard = ({ product, onAddToCart }) => {
  const { id, name, category, price, stock, image, sellerName } = product;
  const outOfStock = stock <= 0;

  let stockLabel = `In Stock (${stock} left)`;
  let stockClass = 'stock-ok';
  if (outOfStock) {
    stockLabel = 'Out of Stock';
    stockClass = 'stock-out';
  } else if (stock <= 5) {
    stockLabel = `Only ${stock} left in stock`;
    stockClass = 'stock-low';
  }

  return (
    <article className="product-card">
      <Link to={`/products/${id}`} className="product-thumb-link">
        <img src={image} alt={name} className="product-thumb" />
      </Link>

      <div className="product-body">
        <span className="product-category">{category}</span>

        <Link to={`/products/${id}`} className="product-title">
          {name}
        </Link>

        <p className="product-seller">Sold by {sellerName}</p>

        <p className="product-price">{formatINR(price)}</p>

        <p className={stockClass}>{stockLabel}</p>

        <div className="product-card-actions">
          <button
            type="button"
            className="btn btn-accent btn-full"
            disabled={outOfStock}
            onClick={() => onAddToCart(product, 1)}
          >
            {outOfStock ? 'Unavailable' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </article>
  );
};

export default ProductCard;
