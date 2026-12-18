import { useEffect, useState } from 'react';
import {
  createProduct,
  deleteProduct,
  fetchSellerOverview,
  updateProduct
} from '../../api/api';
import { CATEGORIES, PRODUCT_IMAGE_OPTIONS, formatINR } from '../../utils/format';

const EMPTY_FORM = {
  name: '',
  category: 'Electronics',
  description: '',
  image: '/images/products/p01.webp',
  price: '',
  stock: ''
};

// Module 3 & 4: Controlled product CRUD form (useState, onChange, onSubmit, preventDefault, validation)
const SellerProductsPage = ({ onShowMessage }) => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadSellerProducts = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await fetchSellerOverview();
      setProducts(data.products);
    } catch (err) {
      setError(err.message || 'Could not load your products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSellerProducts();
  }, []);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const validateForm = () => {
    const nextErrors = {};
    if (!form.name.trim() || form.name.trim().length < 3) {
      nextErrors.name = 'Product name must be at least 3 characters.';
    }
    if (!form.category) {
      nextErrors.category = 'Choose a category.';
    }
    if (!form.description.trim() || form.description.trim().length < 10) {
      nextErrors.description = 'Description must be at least 10 characters.';
    }
    if (!form.image.trim()) {
      nextErrors.image = 'Provide a local /images/... path or http(s) image URL.';
    }
    if (form.price === '' || Number(form.price) <= 0) {
      nextErrors.price = 'Price must be greater than ₹0.';
    }
    if (form.stock === '' || Number(form.stock) < 0 || !Number.isInteger(Number(form.stock))) {
      nextErrors.stock = 'Stock must be a whole number (0 or more).';
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    const payload = {
      name: form.name.trim(),
      category: form.category,
      description: form.description.trim(),
      image: form.image.trim(),
      price: Number(form.price),
      stock: Number(form.stock)
    };

    try {
      setSaving(true);
      if (editingId) {
        const updated = await updateProduct({ id: editingId, ...payload });
        setProducts((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
        onShowMessage(`Updated "${updated.name}". Past orders retain their original price.`);
      } else {
        const created = await createProduct(payload);
        setProducts((prev) => [created, ...prev]);
        onShowMessage(`Added "${created.name}" to CartNest.`);
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      setFieldErrors({});
    } catch (err) {
      onShowMessage(err.message || 'Could not save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (product) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      category: product.category,
      description: product.description,
      image: product.image,
      price: String(product.price),
      stock: String(product.stock)
    });
    setFieldErrors({});
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
  };

  const handleDeleteClick = async (product) => {
    try {
      await deleteProduct(product.id);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      if (editingId === product.id) {
        handleCancelEdit();
      }
      onShowMessage(`Removed "${product.name}". Existing order history remains intact.`);
    } catch (err) {
      onShowMessage(err.message || 'Could not remove product.', 'error');
    }
  };

  return (
    <div className="form-stack" style={{ gap: '20px' }}>
      <div>
        <h1>Manage My Products</h1>
        <p className="muted-text">
          Add new items, edit prices or stock, or remove your own listings.
        </p>
      </div>

      <div className="seller-two-col">
        {/* Controlled Add / Edit Form */}
        <form className="card-panel form-stack" onSubmit={handleSubmit} noValidate>
          <h2>{editingId ? 'Edit Product Listing' : 'Add New Product'}</h2>

          <label className="form-field">
            <span>Product Name</span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              placeholder="e.g. BharatAudio Bluetooth Speaker"
            />
            {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
          </label>

          <label className="form-field">
            <span>Category</span>
            <select
              value={form.category}
              onChange={(e) => updateField('category', e.target.value)}
            >
              {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {fieldErrors.category && <span className="field-error">{fieldErrors.category}</span>}
          </label>

          <div className="form-grid-two">
            <label className="form-field">
              <span>Price (₹)</span>
              <input
                type="number"
                min="1"
                step="1"
                value={form.price}
                onChange={(e) => updateField('price', e.target.value)}
                placeholder="1499"
              />
              {fieldErrors.price && <span className="field-error">{fieldErrors.price}</span>}
            </label>

            <label className="form-field">
              <span>Stock Quantity</span>
              <input
                type="number"
                min="0"
                step="1"
                value={form.stock}
                onChange={(e) => updateField('stock', e.target.value)}
                placeholder="10"
              />
              {fieldErrors.stock && <span className="field-error">{fieldErrors.stock}</span>}
            </label>
          </div>

          <label className="form-field">
            <span>Choose Local Image Preset</span>
            <select
              value={
                PRODUCT_IMAGE_OPTIONS.some((opt) => opt.value === form.image)
                  ? form.image
                  : ''
              }
              onChange={(e) => {
                if (e.target.value) updateField('image', e.target.value);
              }}
            >
              <option value="">Custom path / URL below</option>
              {PRODUCT_IMAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.value})
                </option>
              ))}
            </select>
          </label>

          <label className="form-field">
            <span>Image Path or URL</span>
            <input
              type="text"
              value={form.image}
              onChange={(e) => updateField('image', e.target.value)}
              placeholder="/images/products/p01.webp"
            />
            {fieldErrors.image && <span className="field-error">{fieldErrors.image}</span>}
          </label>

          <div className="image-preview-box">
            <img src={form.image || '/images/products/p01.webp'} alt="Preview" />
            <span className="muted-text">Live image preview</span>
          </div>

          <label className="form-field">
            <span>Description</span>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder="Describe features, warranty, size, or material..."
            />
            {fieldErrors.description && (
              <span className="field-error">{fieldErrors.description}</span>
            )}
          </label>

          <button type="submit" className="btn btn-accent btn-full" disabled={saving}>
            {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Product'}
          </button>

          {editingId && (
            <button type="button" className="btn btn-outline btn-full" onClick={handleCancelEdit}>
              Cancel Edit
            </button>
          )}
        </form>

        {/* Seller's Own Inventory List */}
        <div className="card-panel">
          <h2>Your Active Listings ({products.length})</h2>
          <hr className="divider" />

          {loading && <p className="muted-text">Loading your inventory...</p>}
          {error && <p className="field-error">{error}</p>}

          {!loading && !error && products.length === 0 && (
            <p className="muted-text">
              You have no active listings yet. Use the form on the left to add your first product.
            </p>
          )}

          {!loading && !error && products.length > 0 && (
            <div>
              {products.map((product) => (
                <div key={product.id} className="seller-product-row">
                  <div className="seller-product-left">
                    <img src={product.image} alt={product.name} />
                    <div>
                      <strong>{product.name}</strong>
                      <p className="muted-text">
                        {product.category} • <strong>{formatINR(product.price)}</strong>
                      </p>
                      <p
                        className={
                          product.stock === 0
                            ? 'stock-out'
                            : product.stock <= 5
                              ? 'stock-low'
                              : 'stock-ok'
                        }
                      >
                        Stock: {product.stock}
                      </p>
                    </div>
                  </div>

                  <div className="seller-row-actions">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => handleEditClick(product)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => handleDeleteClick(product)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SellerProductsPage;
