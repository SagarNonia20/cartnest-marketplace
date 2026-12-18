import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchProducts } from '../api/api';
import { CATEGORIES } from '../utils/format';
import ProductCard from '../components/ProductCard';

// Module 4: Uses useEffect and fetch() to load products with loading, empty, and error states
const ProductsPage = ({ searchQuery, onSearch, onAddToCart }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCategory = searchParams.get('category') || 'All';

  const [keyword, setKeyword] = useState(searchQuery);
  const [category, setCategory] = useState(initialCategory);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('');

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setKeyword(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const paramCat = searchParams.get('category') || 'All';
    setCategory(paramCat);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    fetchProducts({
      q: searchQuery,
      category,
      minPrice,
      maxPrice,
      sort
    })
      .then((list) => {
        if (active) setProducts(list);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [searchQuery, category, minPrice, maxPrice, sort]);

  const handleSearchFormSubmit = (e) => {
    e.preventDefault();
    onSearch(keyword.trim());
  };

  const handleCategoryChange = (nextCategory) => {
    setCategory(nextCategory);
    if (nextCategory === 'All') {
      setSearchParams({});
    } else {
      setSearchParams({ category: nextCategory });
    }
  };

  const handlePricePreset = (preset) => {
    if (preset === 'under1000') {
      setMinPrice('');
      setMaxPrice('1000');
    } else if (preset === '1000to5000') {
      setMinPrice('1000');
      setMaxPrice('5000');
    } else if (preset === 'above5000') {
      setMinPrice('5000');
      setMaxPrice('');
    } else {
      setMinPrice('');
      setMaxPrice('');
    }
  };

  const handleResetFilters = () => {
    setKeyword('');
    setCategory('All');
    setMinPrice('');
    setMaxPrice('');
    setSort('');
    setSearchParams({});
    onSearch('');
  };

  return (
    <div className="container page-section">
      <div className="catalog-top">
        <div>
          <h1>{category === 'All' ? 'All Products' : category}</h1>
          <p className="muted-text">
            {loading
              ? 'Loading catalogue...'
              : `Showing ${products.length} product${products.length === 1 ? '' : 's'}`}
            {searchQuery ? ` for "${searchQuery}"` : ''}
          </p>
        </div>

        <button type="button" className="btn btn-outline" onClick={handleResetFilters}>
          Reset Filters
        </button>
      </div>

      {/* Controlled Search, Category, Price Range, and Sort Controls */}
      <form className="filter-bar" onSubmit={handleSearchFormSubmit}>
        <label className="filter-group filter-search">
          <span>Search by Name</span>
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Type product name or seller..."
          />
        </label>

        <label className="filter-group">
          <span>Category</span>
          <select value={category} onChange={(e) => handleCategoryChange(e.target.value)}>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <label className="filter-group">
          <span>Price Range</span>
          <select
            value={
              minPrice === '' && maxPrice === '1000'
                ? 'under1000'
                : minPrice === '1000' && maxPrice === '5000'
                  ? '1000to5000'
                  : minPrice === '5000' && maxPrice === ''
                    ? 'above5000'
                    : 'all'
            }
            onChange={(e) => handlePricePreset(e.target.value)}
          >
            <option value="all">Any Price</option>
            <option value="under1000">Under ₹1,000</option>
            <option value="1000to5000">₹1,000 – ₹5,000</option>
            <option value="above5000">Above ₹5,000</option>
          </select>
        </label>

        <label className="filter-group" style={{ minWidth: '110px' }}>
          <span>Min ₹</span>
          <input
            type="number"
            min="0"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="0"
          />
        </label>

        <label className="filter-group" style={{ minWidth: '110px' }}>
          <span>Max ₹</span>
          <input
            type="number"
            min="0"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Any"
          />
        </label>

        <label className="filter-group">
          <span>Sort by Price</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="newest">Newest First</option>
          </select>
        </label>

        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      {loading && <div className="state-box">Loading products...</div>}

      {error && <div className="state-box error">{error}</div>}

      {!loading && !error && products.length === 0 && (
        <div className="state-box">
          <h3>No matching products found</h3>
          <p className="muted-text">
            No listings matched your search or price filters. Try resetting filters to view
            the full catalogue.
          </p>
          <button type="button" className="btn btn-accent" onClick={handleResetFilters}>
            Clear Search &amp; Filters
          </button>
        </div>
      )}

      {!loading && !error && products.length > 0 && (
        <div className="products-grid">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onAddToCart={onAddToCart}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default ProductsPage;
