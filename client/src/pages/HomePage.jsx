import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchProducts } from '../api/api';
import { CATEGORIES } from '../utils/format';
import ProductCard from '../components/ProductCard';

const HomePage = ({ onAddToCart }) => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    fetchProducts()
      .then((list) => {
        if (active) setProducts(list);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const featuredProducts = products.slice(0, 12);

  return (
    <div className="container page-section">
      <section className="hero-card">
        <span className="hero-pill">Indian Multi-Seller Storefront</span>
        <h1>Shop Smart Across Verified Indian Sellers</h1>
        <p>
          Explore Electronics, Fashion, Home &amp; Kitchen, and Books from independent
          sellers in one cart. Pay securely on delivery across Indian PIN codes.
        </p>
        <div className="hero-actions">
          <Link to="/products" className="btn btn-accent">
            Browse All Products
          </Link>
          <Link to="/login" className="btn btn-outline">
            Buyer &amp; Seller Demo Login
          </Link>
        </div>
      </section>

      <section className="journey-strip" aria-label="Shopping journey">
        <div className="journey-step">
          <strong>1. Browse &amp; Filter</strong>
          <p className="muted-text">Search by name, filter by category &amp; price, and sort.</p>
        </div>
        <div className="journey-step">
          <strong>2. Multi-Seller Cart</strong>
          <p className="muted-text">Combine items from Seller A and Seller B in one cart.</p>
        </div>
        <div className="journey-step">
          <strong>3. Cash on Delivery</strong>
          <p className="muted-text">Validate 6-digit PIN code &amp; reserve live MySQL stock.</p>
        </div>
        <div className="journey-step">
          <strong>4. Track Each Seller</strong>
          <p className="muted-text">Placed → Packed → Shipped → Delivered updates per seller.</p>
        </div>
      </section>

      <section>
        <div className="section-heading">
          <h2>Shop by Category</h2>
          <Link to="/products" className="section-link">
            View catalogue →
          </Link>
        </div>

        <div className="category-cards">
          {CATEGORIES.filter((cat) => cat !== 'All').map((category) => (
            <Link
              key={category}
              to={`/products?category=${encodeURIComponent(category)}`}
              className="category-card"
            >
              <strong>{category}</strong>
              <span>Explore items →</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <div className="section-heading">
          <h2>Featured Products</h2>
          <Link to="/products" className="section-link">
            See all products →
          </Link>
        </div>

        {loading && <div className="state-box">Loading products from MySQL...</div>}
        {error && <div className="state-box error">{error}</div>}

        {!loading && !error && featuredProducts.length === 0 && (
          <div className="state-box">No products available yet.</div>
        )}

        {!loading && !error && featuredProducts.length > 0 && (
          <div className="products-grid">
            {featuredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default HomePage;
