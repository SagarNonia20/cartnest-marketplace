import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchProductById } from '../api/api';
import { formatINR } from '../utils/format';

// Module 2 & 4: Dynamic route /products/:id loaded via useParams() + useEffect + fetch()
const ProductDetailPage = ({ onAddToCart }) => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setQuantity(1);

    fetchProductById(id)
      .then((item) => {
        if (active) setProduct(item);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Product not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <div className="container page-section">
        <div className="state-box">Loading product details...</div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="container page-section">
        <div className="state-box error">
          <h2>{error || 'Product not found'}</h2>
          <Link to="/products" className="btn btn-primary">
            Back to Products
          </Link>
        </div>
      </div>
    );
  }

  const outOfStock = product.stock <= 0;
  const maxSelectable = Math.min(10, Math.max(1, product.stock));
  const quantityOptions = Array.from({ length: maxSelectable }, (_, index) => index + 1);

  const handleBuyNow = async () => {
    if (outOfStock) return;
    const added = await onAddToCart(product, quantity);
    if (added) {
      navigate('/cart');
    }
  };

  return (
    <div className="container page-section">
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/products">Products</Link>
        <span>/</span>
        <Link to={`/products?category=${encodeURIComponent(product.category)}`}>
          {product.category}
        </Link>
        <span>/</span>
        <span>{product.name}</span>
      </nav>

      <div className="detail-layout">
        <div className="detail-image-box">
          <img src={product.image} alt={product.name} />
        </div>

        <div className="detail-info-box">
          <span className="product-category">{product.category}</span>
          <h1>{product.name}</h1>

          <div className="detail-seller-tag">
            <span>Sold by:</span>
            <strong>{product.sellerName}</strong>
          </div>

          <hr className="divider" />

          <p className="detail-price">{formatINR(product.price)}</p>
          <p className="muted-text">
            Cash on Delivery available • Free delivery on orders ₹499+
          </p>

          <p className={outOfStock ? 'stock-out' : product.stock <= 5 ? 'stock-low' : 'stock-ok'}>
            {outOfStock
              ? 'Currently Out of Stock'
              : `Available Stock: ${product.stock} unit${product.stock === 1 ? '' : 's'}`}
          </p>

          <hr className="divider" />

          <h3>Product Description</h3>
          <p>{product.description}</p>

          <div className="detail-buy-row">
            <label className="qty-select-label">
              <span>Qty:</span>
              <select
                value={quantity}
                disabled={outOfStock}
                onChange={(e) => setQuantity(Number(e.target.value))}
              >
                {quantityOptions.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="btn btn-accent"
              disabled={outOfStock}
              onClick={() => onAddToCart(product, quantity)}
            >
              Add to Cart
            </button>

            <button
              type="button"
              className="btn btn-primary"
              disabled={outOfStock}
              onClick={handleBuyNow}
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductDetailPage;
