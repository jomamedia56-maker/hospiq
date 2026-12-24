
import React, { useMemo, useState } from "react";
import {
  UtensilsCrossed,
  Plus,
  Search,
  ShoppingBag,
  Receipt,
  Clock,
  CheckCircle2,
  ChefHat,
  Coffee,
  X,
  Trash2,
  Minus,
  Filter,
  Banknote,
  ClipboardList
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import "./Restaurant.css";

const categories = [
  "All",
  "Food",
  "Drinks",
  "Snacks",
  "Desserts",
  "Other"
];

const initialMenuForm = {
  name: "",
  category: "Food",
  price: "",
  description: ""
};

const money = (amount) =>
  `₦${Number(amount || 0).toLocaleString("en-NG")}`;

export default function Restaurant() {
  const [menu, setMenu] = useState([]);
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState("Orders");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [menuModal, setMenuModal] = useState(false);
  const [orderModal, setOrderModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [menuForm, setMenuForm] = useState(initialMenuForm);
  const [orderForm, setOrderForm] = useState({
    guestName: "",
    roomNumber: "",
    orderType: "Restaurant",
    notes: ""
  });
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("Cash");

  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3000);
  };

  const summary = useMemo(() => {
    const paid = orders.filter((order) => order.paymentStatus === "Paid");
    return {
      total: orders.length,
      pending: orders.filter((order) => order.status === "Pending").length,
      preparing: orders.filter((order) => order.status === "Preparing").length,
      completed: orders.filter((order) => order.status === "Completed").length,
      revenue: paid.reduce((sum, order) => sum + order.total, 0)
    };
  }, [orders]);

  const filteredMenu = menu.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase());
    const matchesCategory = category === "All" || item.category === category;
    return matchesSearch && matchesCategory;
  });

  const filteredOrders = orders.filter((order) => {
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
      order.guestName.toLowerCase().includes(search.toLowerCase()) ||
      order.roomNumber.toLowerCase().includes(search.toLowerCase());

    const matchesStatus =
      statusFilter === "All" || order.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const cartTotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const addMenuItem = (event) => {
    event.preventDefault();

    setMenu((previous) => [
      {
        ...menuForm,
        id: crypto.randomUUID(),
        price: Number(menuForm.price),
        available: true
      },
      ...previous
    ]);

    setMenuForm(initialMenuForm);
    setMenuModal(false);
    showNotice("Menu item added to this session.");
  };

  const addToCart = (item) => {
    setCart((previous) => {
      const existing = previous.find((entry) => entry.id === item.id);

      if (existing) {
        return previous.map((entry) =>
          entry.id === item.id
            ? { ...entry, quantity: entry.quantity + 1 }
            : entry
        );
      }

      return [...previous, { ...item, quantity: 1 }];
    });
  };

  const changeQuantity = (id, amount) => {
    setCart((previous) =>
      previous
        .map((item) =>
          item.id === id
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const submitOrder = (event) => {
    event.preventDefault();

    if (!cart.length) {
      showNotice("Add at least one menu item to the order.");
      return;
    }

    const order = {
      id: crypto.randomUUID(),
      orderNumber: `ORD-${Date.now().toString().slice(-6)}`,
      guestName: orderForm.guestName.trim() || "Walk-in Guest",
      roomNumber: orderForm.roomNumber.trim(),
      orderType: orderForm.orderType,
      notes: orderForm.notes,
      items: cart,
      total: cartTotal,
      status: "Pending",
      paymentStatus: "Unpaid",
      paymentMethod,
      createdAt: new Date().toISOString()
    };

    setOrders((previous) => [order, ...previous]);
    setCart([]);
    setOrderForm({
      guestName: "",
      roomNumber: "",
      orderType: "Restaurant",
      notes: ""
    });
    setOrderModal(false);
    setActiveTab("Orders");
    showNotice("Order created in this session. Payment is still unpaid.");
  };

  const updateOrderStatus = (id, status) => {
    setOrders((previous) =>
      previous.map((order) =>
        order.id === id ? { ...order, status } : order
      )
    );
    showNotice(`Order marked ${status.toLowerCase()}.`);
  };

  const markPaid = (id) => {
    if (!window.confirm("Confirm that payment has actually been received?")) {
      return;
    }

    setOrders((previous) =>
      previous.map((order) =>
        order.id === id
          ? { ...order, paymentStatus: "Paid" }
          : order
      )
    );
    showNotice("Payment marked as received in this session.");
  };

  const deleteMenuItem = (id) => {
    if (!window.confirm("Remove this menu item?")) return;
    setMenu((previous) => previous.filter((item) => item.id !== id));
    showNotice("Menu item removed.");
  };

  return (
    <div className="restaurant-page">
      <div className="restaurant-marquee">
        <span>
          HOSPIQ RESTAURANT & POS • MANAGE ORDERS • SERVE GUESTS • TRACK
          RESTAURANT SALES • HOTEL DINING MANAGEMENT •
        </span>
      </div>

      <motion.div
        className="restaurant-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <div className="restaurant-eyebrow">
            <UtensilsCrossed size={15} /> FOOD & BEVERAGE OPERATIONS
          </div>
          <h1>Restaurant & POS</h1>
          <p>Manage restaurant orders, menu items and guest payments.</p>
        </div>

        <button
          className="restaurant-primary-btn"
          onClick={() => {
            setCart([]);
            setOrderModal(true);
          }}
        >
          <Plus size={18} /> Create New Order
        </button>
      </motion.div>

      <div className="restaurant-stats">
        <div className="restaurant-stat">
          <div className="restaurant-stat-icon blue">
            <Receipt size={21} />
          </div>
          <div>
            <span>Total Orders</span>
            <h2>{summary.total}</h2>
            <small>Orders recorded</small>
          </div>
        </div>

        <div className="restaurant-stat">
          <div className="restaurant-stat-icon orange">
            <Clock size={21} />
          </div>
          <div>
            <span>Pending Orders</span>
            <h2>{summary.pending}</h2>
            <small>Awaiting preparation</small>
          </div>
        </div>

        <div className="restaurant-stat">
          <div className="restaurant-stat-icon purple">
            <ChefHat size={21} />
          </div>
          <div>
            <span>Preparing</span>
            <h2>{summary.preparing}</h2>
            <small>Kitchen in progress</small>
          </div>
        </div>

        <div className="restaurant-stat">
          <div className="restaurant-stat-icon green">
            <Banknote size={21} />
          </div>
          <div>
            <span>Paid Revenue</span>
            <h2>{money(summary.revenue)}</h2>
            <small>Confirmed in this session</small>
          </div>
        </div>
      </div>

      <div className="restaurant-tabs">
        {[
          { label: "Orders", icon: ClipboardList },
          { label: "Menu Management", icon: UtensilsCrossed }
        ].map(({ label, icon: Icon }) => (
          <button
            key={label}
            className={activeTab === label ? "active" : ""}
            onClick={() => {
              setActiveTab(label);
              setSearch("");
            }}
          >
            <Icon size={17} /> {label}
          </button>
        ))}
      </div>

      {activeTab === "Orders" ? (
        <section className="restaurant-panel">
          <div className="restaurant-panel-heading">
            <div>
              <h3>Restaurant Orders</h3>
              <p>Track guest orders and kitchen progress.</p>
            </div>
            <span>{filteredOrders.length} Orders</span>
          </div>

          <div className="restaurant-toolbar">
            <div className="restaurant-search">
              <Search size={17} />
              <input
                placeholder="Search order, guest or room..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="restaurant-filter">
              <Filter size={15} />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option>All</option>
                <option>Pending</option>
                <option>Preparing</option>
                <option>Completed</option>
                <option>Cancelled</option>
              </select>
            </div>
          </div>

          <div className="restaurant-orders">
            {filteredOrders.length === 0 ? (
              <div className="restaurant-empty">
                <div className="restaurant-empty-icon">
                  <ShoppingBag size={30} />
                </div>
                <h3>No restaurant orders yet</h3>
                <p>
                  Create your first order to start managing restaurant
                  transactions.
                </p>
                <button
                  onClick={() => {
                    setCart([]);
                    setOrderModal(true);
                  }}
                >
                  <Plus size={16} /> Create First Order
                </button>
              </div>
            ) : (
              filteredOrders.map((order) => (
                <motion.div
                  layout
                  key={order.id}
                  className="restaurant-order-card"
                >
                  <div className="restaurant-order-top">
                    <div>
                      <span className="restaurant-order-number">
                        {order.orderNumber}
                      </span>
                      <h4>{order.guestName}</h4>
                      <small>
                        {order.orderType}
                        {order.roomNumber ? ` • Room ${order.roomNumber}` : " • Walk-in"}
                      </small>
                    </div>
                    <strong>{money(order.total)}</strong>
                  </div>

                  <div className="restaurant-order-items">
                    {order.items.map((item) => (
                      <span key={item.id}>
                        {item.quantity} × {item.name}
                      </span>
                    ))}
                  </div>

                  {order.notes && (
                    <p className="restaurant-order-note">
                      Note: {order.notes}
                    </p>
                  )}

                  <div className="restaurant-order-bottom">
                    <div className="restaurant-order-badges">
                      <span className={`restaurant-order-status ${order.status.toLowerCase()}`}>
                        {order.status}
                      </span>
                      <span className={`restaurant-payment-status ${order.paymentStatus.toLowerCase()}`}>
                        {order.paymentStatus}
                      </span>
                    </div>

                    <div className="restaurant-order-actions">
                      <select
                        value={order.status}
                        onChange={(e) =>
                          updateOrderStatus(order.id, e.target.value)
                        }
                      >
                        <option>Pending</option>
                        <option>Preparing</option>
                        <option>Completed</option>
                        <option>Cancelled</option>
                      </select>

                      {order.paymentStatus !== "Paid" && (
                        <button onClick={() => markPaid(order.id)}>
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </section>
      ) : (
        <section className="restaurant-panel">
          <div className="restaurant-panel-heading">
            <div>
              <h3>Menu Management</h3>
              <p>Create and manage your restaurant's food and beverage menu.</p>
            </div>
            <button
              className="restaurant-primary-btn"
              onClick={() => setMenuModal(true)}
            >
              <Plus size={17} /> Add Menu Item
            </button>
          </div>

          <div className="restaurant-toolbar">
            <div className="restaurant-search">
              <Search size={17} />
              <input
                placeholder="Search menu items..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="restaurant-filter">
              <Filter size={15} />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categories.map((entry) => (
                  <option key={entry}>{entry}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredMenu.length === 0 ? (
            <div className="restaurant-empty">
              <div className="restaurant-empty-icon">
                <Coffee size={30} />
              </div>
              <h3>Your menu is empty</h3>
              <p>
                Add food, drinks, snacks and other items to build your
                restaurant menu.
              </p>
              <button onClick={() => setMenuModal(true)}>
                <Plus size={16} /> Add First Menu Item
              </button>
            </div>
          ) : (
            <div className="restaurant-menu-grid">
              {filteredMenu.map((item) => (
                <motion.div
                  layout
                  key={item.id}
                  className="restaurant-menu-card"
                >
                  <div className="restaurant-menu-icon">
                    {item.category === "Drinks" ? (
                      <Coffee size={23} />
                    ) : (
                      <UtensilsCrossed size={23} />
                    )}
                  </div>
                  <div className="restaurant-menu-info">
                    <span>{item.category}</span>
                    <h4>{item.name}</h4>
                    <p>{item.description || "No description provided."}</p>
                    <strong>{money(item.price)}</strong>
                  </div>
                  <button
                    className="restaurant-delete-btn"
                    title="Remove menu item"
                    onClick={() => deleteMenuItem(item.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="restaurant-bottom-grid">
        <div className="restaurant-info-card">
          <ChefHat size={22} />
          <div>
            <h3>Kitchen Display System</h3>
            <p>
              Dedicated kitchen screens, preparation queues and service
              notifications will be connected during backend integration.
            </p>
          </div>
          <span>UPCOMING</span>
        </div>

        <div className="restaurant-info-card">
          <Receipt size={22} />
          <div>
            <h3>Receipts & Sales Reports</h3>
            <p>
              Printable receipts, payment reconciliation and sales reports
              require the financial backend integration.
            </p>
          </div>
          <span>UPCOMING</span>
        </div>
      </div>

      <AnimatePresence>
        {orderModal && (
          <motion.div
            className="restaurant-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setOrderModal(false);
            }}
          >
            <motion.div
              className="restaurant-modal"
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15 }}
            >
              <div className="restaurant-modal-heading">
                <div>
                  <span>HOSPIQ POINT OF SALE</span>
                  <h2>Create Restaurant Order</h2>
                </div>
                <button onClick={() => setOrderModal(false)}>
                  <X size={20} />
                </button>
              </div>

              <div className="restaurant-product-picker">
                <h4>Select Menu Items</h4>
                {menu.length === 0 ? (
                  <div className="restaurant-no-menu">
                    No menu items available. Add menu items before creating an
                    order.
                    <button
                      type="button"
                      onClick={() => {
                        setOrderModal(false);
                        setActiveTab("Menu Management");
                        setMenuModal(true);
                      }}
                    >
                      Add Menu Item
                    </button>
                  </div>
                ) : (
                  <div className="restaurant-picker-list">
                    {menu.map((item) => (
                      <div key={item.id} className="restaurant-picker-item">
                        <div>
                          <strong>{item.name}</strong>
                          <small>{money(item.price)}</small>
                        </div>
                        <button type="button" onClick={() => addToCart(item)}>
                          <Plus size={16} /> Add
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {cart.length > 0 && (
                <div className="restaurant-cart">
                  <h4>Order Items</h4>
                  {cart.map((item) => (
                    <div key={item.id} className="restaurant-cart-item">
                      <div>
                        <strong>{item.name}</strong>
                        <small>{money(item.price)} each</small>
                      </div>
                      <div className="restaurant-quantity">
                        <button
                          type="button"
                          onClick={() => changeQuantity(item.id, -1)}
                        >
                          <Minus size={13} />
                        </button>
                        <strong>{item.quantity}</strong>
                        <button
                          type="button"
                          onClick={() => changeQuantity(item.id, 1)}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <strong>{money(item.price * item.quantity)}</strong>
                    </div>
                  ))}
                  <div className="restaurant-cart-total">
                    <span>Order Total</span>
                    <strong>{money(cartTotal)}</strong>
                  </div>
                </div>
              )}

              <form onSubmit={submitOrder}>
                <div className="restaurant-form-grid">
                  <label>
                    Guest Name
                    <input
                      placeholder="Guest name"
                      value={orderForm.guestName}
                      onChange={(e) =>
                        setOrderForm({
                          ...orderForm,
                          guestName: e.target.value
                        })
                      }
                    />
                  </label>

                  <label>
                    Room Number
                    <input
                      placeholder="If applicable"
                      value={orderForm.roomNumber}
                      onChange={(e) =>
                        setOrderForm({
                          ...orderForm,
                          roomNumber: e.target.value
                        })
                      }
                    />
                  </label>

                  <label>
                    Order Type
                    <select
                      value={orderForm.orderType}
                      onChange={(e) =>
                        setOrderForm({
                          ...orderForm,
                          orderType: e.target.value
                        })
                      }
                    >
                      <option>Restaurant</option>
                      <option>Room Service</option>
                      <option>Takeaway</option>
                    </select>
                  </label>

                  <label>
                    Payment Method
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option>Cash</option>
                      <option>POS</option>
                      <option>Bank Transfer</option>
                      <option>Room Charge</option>
                    </select>
                  </label>

                  <label className="full">
                    Order Notes
                    <textarea
                      rows="2"
                      placeholder="Special instructions..."
                      value={orderForm.notes}
                      onChange={(e) =>
                        setOrderForm({
                          ...orderForm,
                          notes: e.target.value
                        })
                      }
                    />
                  </label>
                </div>

                <div className="restaurant-modal-actions">
                  <button
                    type="button"
                    onClick={() => setOrderModal(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="restaurant-primary-btn"
                    disabled={!cart.length}
                  >
                    Create Order · {money(cartTotal)}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {menuModal && (
          <motion.div
            className="restaurant-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMenuModal(false);
            }}
          >
            <motion.div
              className="restaurant-modal restaurant-small-modal"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 15 }}
            >
              <div className="restaurant-modal-heading">
                <div>
                  <span>MENU MANAGEMENT</span>
                  <h2>Add Menu Item</h2>
                </div>
                <button onClick={() => setMenuModal(false)}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={addMenuItem}>
                <div className="restaurant-form-grid">
                  <label className="full">
                    Item Name *
                    <input
                      required
                      placeholder="e.g. Jollof Rice"
                      value={menuForm.name}
                      onChange={(e) =>
                        setMenuForm({ ...menuForm, name: e.target.value })
                      }
                    />
                  </label>

                  <label>
                    Category
                    <select
                      value={menuForm.category}
                      onChange={(e) =>
                        setMenuForm({ ...menuForm, category: e.target.value })
                      }
                    >
                      {categories.slice(1).map((entry) => (
                        <option key={entry}>{entry}</option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Price (₦) *
                    <input
                      type="number"
                      min="0"
                      required
                      placeholder="0"
                      value={menuForm.price}
                      onChange={(e) =>
                        setMenuForm({ ...menuForm, price: e.target.value })
                      }
                    />
                  </label>

                  <label className="full">
                    Description
                    <textarea
                      rows="3"
                      placeholder="Describe the item..."
                      value={menuForm.description}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          description: e.target.value
                        })
                      }
                    />
                  </label>
                </div>

                <div className="restaurant-modal-actions">
                  <button type="button" onClick={() => setMenuModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="restaurant-primary-btn">
                    <Plus size={17} /> Add Menu Item
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {notice && (
          <motion.div
            className="restaurant-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            <CheckCircle2 size={17} /> {notice}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="restaurant-footer-note">
        <Clock size={14} />
        Menu items, orders and payment updates are currently session-only.
        Permanent storage and payment verification will be connected later.
      </div>
    </div>
  );
}
