import { useEffect, useState } from 'react';
import { fetchSellerOverview, updateSellerOrderStatus } from '../../api/api';
import { ORDER_STAGES, formatDate, formatINR } from '../../utils/format';

// Shows ONLY this seller's portion of each order and updates status: Placed -> Packed -> Shipped -> Delivered
const SellerOrdersPage = ({ onShowMessage }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    fetchSellerOverview()
      .then((data) => {
        if (active) setOrders(data.orders);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load seller orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleStatusChange = async (orderId, nextStatus) => {
    try {
      setUpdatingOrderId(orderId);
      await updateSellerOrderStatus(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((order) =>
          order.orderId === orderId
            ? {
                ...order,
                status: nextStatus,
                items: order.items.map((item) => ({ ...item, status: nextStatus }))
              }
            : order
        )
      );
      onShowMessage(`Updated your items in order to "${nextStatus}".`);
    } catch (err) {
      onShowMessage(err.message || 'Status update failed.', 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  if (loading) {
    return <div className="state-box">Loading orders for your shop...</div>;
  }

  if (error) {
    return <div className="state-box error">{error}</div>;
  }

  return (
    <div className="form-stack" style={{ gap: '18px' }}>
      <div>
        <h1>Seller Orders &amp; Fulfilment</h1>
        <p className="muted-text">
          You see only your shop&apos;s items in each order. Advance status from Placed →
          Packed → Shipped → Delivered.
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="state-box">
          <h3>No orders received yet</h3>
          <p className="muted-text">
            When a buyer orders one of your products, your portion of the order appears here.
          </p>
        </div>
      ) : (
        <div className="orders-stack" style={{ marginTop: 0 }}>
          {orders.map((order) => {
            const currentIndex = ORDER_STAGES.indexOf(order.status);
            const nextStatus =
              currentIndex >= 0 && currentIndex < ORDER_STAGES.length - 1
                ? ORDER_STAGES[currentIndex + 1]
                : null;

            return (
              <article key={order.orderId} className="order-card">
                <div className="order-header">
                  <div>
                    <strong>Order #{order.orderNumber}</strong>
                    <span className="muted-text">
                      {' '}
                      • Placed on {formatDate(order.createdAt)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span className="muted-text">
                      Your Portion: <strong>{formatINR(order.sellerSubtotal)}</strong>
                    </span>
                    <span className={`status-pill ${order.status.toLowerCase()}`}>
                      {order.status}
                    </span>
                  </div>
                </div>

                <div className="order-delivery-meta">
                  <span>
                    Ship to: <strong>{order.deliveryName}</strong> ({order.phone}) —{' '}
                    {order.address}, PIN {order.pinCode}
                  </span>
                  <span>Payment: {order.paymentMethod}</span>
                </div>

                <div className="order-items-list">
                  {order.items.map((item) => (
                    <div key={item.id} className="order-line-card">
                      <div className="order-line-left">
                        <img src={item.productImage} alt={item.productName} />
                        <div>
                          <strong>{item.productName}</strong>
                          <p className="muted-text">
                            Qty: {item.quantity} × {formatINR(item.unitPrice)} ={' '}
                            <strong>{formatINR(item.lineTotal)}</strong>
                          </p>
                        </div>
                      </div>
                      <span className={`status-pill ${item.status.toLowerCase()}`}>
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="fulfilment-controls">
                  <div className="stage-tracker">
                    {ORDER_STAGES.map((stage, idx) => (
                      <span
                        key={stage}
                        className={`stage-chip ${idx <= currentIndex ? 'reached' : ''}`}
                      >
                        {stage}
                      </span>
                    ))}
                  </div>

                  <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {nextStatus ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={updatingOrderId === order.orderId}
                        onClick={() => handleStatusChange(order.orderId, nextStatus)}
                      >
                        {updatingOrderId === order.orderId
                          ? 'Updating...'
                          : `Mark as ${nextStatus}`}
                      </button>
                    ) : (
                      <span className="stock-ok">Completed (Delivered)</span>
                    )}

                    {nextStatus && (
                      <select
                        aria-label={`Set status for order ${order.orderNumber}`}
                        value={order.status}
                        disabled={updatingOrderId === order.orderId}
                        onChange={(e) => handleStatusChange(order.orderId, e.target.value)}
                        style={{
                          border: '1px solid #cbd5e1',
                          borderRadius: '7px',
                          padding: '7px 10px',
                          background: '#ffffff'
                        }}
                      >
                        {ORDER_STAGES.map((stage, idx) => (
                          <option key={stage} value={stage} disabled={idx < currentIndex}>
                            {stage}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SellerOrdersPage;
