import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  UtensilsCrossed, Plus, Search, ShoppingBag, Receipt, Clock,
  CheckCircle2, ChefHat, Coffee, X, Minus, Filter, Banknote,
  ClipboardList, RefreshCw, Power
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Restaurant.css";

const categories = ["All", "Food", "Drinks", "Snacks", "Desserts", "Other"];
const statuses = ["Pending", "Preparing", "Ready", "Served", "Cancelled"];

const initialMenuForm = {
  name: "",
  category: "Food",
  price: "",
  description: ""
};

const initialOrderForm = {
  guestName: "",
  roomNumber: "",
  notes: ""
};

const money = (amount) =>
  "\u20A6" + Number(amount || 0).toLocaleString("en-NG");

const dateLabel = (value) =>
  value
    ? new Date(value).toLocaleString("en-NG", {
        dateStyle: "medium",
        timeStyle: "short"
      })
    : "";

function getHotelId(response) {
  const workspaces = response?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || response?.hotel || {};

  return hotel.id || workspace?.hotel_id || workspace?.id || "";
}

function mapRestaurantData(data) {
  const menu = (data?.menu || []).map((item) => ({
    id: item.id,
    name: item.name || "Unnamed item",
    category: item.category || "Other",
    description: item.description || "",
    price: Number(item.price || 0),
    available: item.is_available !== false
  }));

  const orders = (data?.orders || []).map((order) => ({
    id: order.id,
    orderNumber: order.order_reference || order.id,
    guestName: order.guest_name || "Walk-in Guest",
    roomNumber: order.room_number || "",
    items: (order.items || []).map((item, index) => ({
      id: item.menu_item_id || `${order.id}-${index}`,
      name: item.item_name || "Menu item",
      price: Number(item.unit_price || 0),
      quantity: Number(item.quantity || 0)
    })),
    total: Number(order.subtotal || 0),
    status: order.status || "Pending",
    paymentStatus: order.payment_status || "Unpaid",
    paymentMethod: order.payment_method || "",
    notes: order.notes || "",
    createdAt: order.created_at
  }));

  return { menu, orders };
}

export default function Restaurant() {
  const { workspaceResponse, loading: workspaceLoading } = useWorkspace();
  const hotelId = getHotelId(workspaceResponse);

  const [menu, setMenu] = useState([]);
  const [orders, setOrders] = useState([]);
  const [activeTab, setActiveTab] = useState("Orders");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [menuModal, setMenuModal] = useState(false);
  const [orderModal, setOrderModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [menuForm, setMenuForm] = useState(initialMenuForm);
  const [orderForm, setOrderForm] = useState(initialOrderForm);
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("Cash");

  const showNotice = (message) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const loadRestaurant = useCallback(async () => {
    if (!hotelId) return;

    setLoading(true);
    setError("");

    try {
      const result = await apiRequest(
        `/api/restaurant?hotel_id=${encodeURIComponent(hotelId)}`
      );

      const mapped = mapRestaurantData(result);

      setMenu(mapped.menu);
      setOrders(mapped.orders);
    } catch (err) {
      setError(err.message || "Unable to load restaurant records.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadRestaurant();
  }, [loadRestaurant]);

  const summary = useMemo(() => {
    const paid = orders.filter(
      (order) => order.paymentStatus === "Paid"
    );

    return {
      total: orders.length,
      pending: orders.filter(
        (order) => order.status === "Pending"
      ).length,
      preparing: orders.filter(
        (order) => order.status === "Preparing"
      ).length,
      served: orders.filter(
        (order) => order.status === "Served"
      ).length,
      revenue: paid.reduce(
        (sum, order) => sum + order.total,
        0
      )
    };
  }, [orders]);

  const filteredMenu = menu.filter(
    (item) =>
      item.name.toLowerCase().includes(search.toLowerCase()) &&
      (category === "All" || item.category === category)
  );

  const filteredOrders = orders.filter((order) => {
    const query = search.toLowerCase();

    const matches =
      String(order.orderNumber).toLowerCase().includes(query) ||
      order.guestName.toLowerCase().includes(query) ||
      order.roomNumber.toLowerCase().includes(query);

    return (
      matches &&
      (statusFilter === "All" || order.status === statusFilter)
    );
  });

  const cartTotal = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  const addMenuItem = async (event) => {
    event.preventDefault();

    if (!hotelId) return;

    const price = Number(menuForm.price);

    if (
      !menuForm.name.trim() ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      showNotice("Enter a menu item name and a valid price.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest("/api/restaurant/menu", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          name: menuForm.name.trim(),
          category: menuForm.category,
          price,
          description: menuForm.description.trim(),
          is_available: true
        }
      });

      setMenuForm(initialMenuForm);
      setMenuModal(false);

      await loadRestaurant();

      showNotice("Menu item saved successfully.");
    } catch (err) {
      showNotice(err.message || "Unable to save menu item.");
    } finally {
      setSaving(false);
    }
  };

  const toggleMenuAvailability = async (item) => {
    if (
      !window.confirm(
        `${item.available ? "Make" : "Restore"} ${item.name} ${
          item.available ? "unavailable" : "available"
        }?`
      )
    ) {
      return;
    }

    try {
      await apiRequest(
        `/api/restaurant/menu/${encodeURIComponent(item.id)}`,
        {
          method: "PATCH",
          body: {
            hotel_id: hotelId,
            is_available: !item.available
          }
        }
      );

      await loadRestaurant();

      showNotice(
        item.available
          ? "Menu item marked unavailable."
          : "Menu item is available again."
      );
    } catch (err) {
      showNotice(err.message || "Unable to update menu item.");
    }
  };

  const addToCart = (item) =>
    setCart((previous) => {
      const found = previous.find(
        (entry) => entry.id === item.id
      );

      return found
        ? previous.map((entry) =>
            entry.id === item.id
              ? { ...entry, quantity: entry.quantity + 1 }
              : entry
          )
        : [...previous, { ...item, quantity: 1 }];
    });

  const changeQuantity = (id, amount) =>
    setCart((previous) =>
      previous
        .map((item) =>
          item.id === id
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter((item) => item.quantity > 0)
    );

  const submitOrder = async (event) => {
    event.preventDefault();

    if (!cart.length) {
      showNotice("Add at least one menu item to the order.");
      return;
    }

    if (!orderForm.guestName.trim()) {
      showNotice("Enter the guest name.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest("/api/restaurant/orders", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          guest_name: orderForm.guestName.trim(),
          room_number: orderForm.roomNumber.trim() || null,
          notes: orderForm.notes.trim() || null,
          items: cart.map((item) => ({
            menu_item_id: item.id,
            quantity: item.quantity
          }))
        }
      });

      setCart([]);
      setOrderForm(initialOrderForm);
      setOrderModal(false);
      setActiveTab("Orders");

      await loadRestaurant();

      showNotice(
        "Restaurant order created. Payment is unpaid until received."
      );
    } catch (err) {
      showNotice(err.message || "Unable to create order.");
    } finally {
      setSaving(false);
    }
  };

  const updateOrderStatus = async (id, status) => {
    try {
      await apiRequest(
        `/api/restaurant/orders/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: {
            hotel_id: hotelId,
            status
          }
        }
      );

      await loadRestaurant();

      showNotice(`Order marked ${status.toLowerCase()}.`);
    } catch (err) {
      showNotice(err.message || "Unable to update order.");
    }
  };

  const markPaid = async (order) => {
    if (
      !window.confirm(
        `Confirm that ${money(order.total)} has actually been received for ${order.orderNumber}?`
      )
    ) {
      return;
    }

    try {
      await apiRequest(
        `/api/restaurant/orders/${encodeURIComponent(order.id)}`,
        {
          method: "PATCH",
          body: {
            hotel_id: hotelId,
            payment_status: "Paid",
            payment_method: paymentMethod
          }
        }
      );

      await loadRestaurant();

      showNotice("Payment recorded successfully.");
    } catch (err) {
      showNotice(err.message || "Unable to record payment.");
    }
  };

  if (workspaceLoading) {
    return (
      <div className="restaurant-page">
        <div className="restaurant-state">
          Loading hotel workspace…
        </div>
      </div>
    );
  }

  if (!hotelId) {
    return (
      <div className="restaurant-page">
        <div className="restaurant-state">
          <h2>Hotel workspace required</h2>
          <p>
            Select or finish setting up a hotel workspace before
            managing restaurant operations.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="restaurant-page">
      <div className="restaurant-marquee">
        <span>
          HOSPIQ RESTAURANT & POS • MANAGE ORDERS • SERVE GUESTS •
          TRACK RESTAURANT SALES • HOTEL DINING MANAGEMENT •
        </span>
      </div>

      <motion.div
        className="restaurant-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <div className="restaurant-eyebrow">
            <UtensilsCrossed size={15} />
            FOOD & BEVERAGE OPERATIONS
          </div>

          <h1>Restaurant & POS</h1>

          <p>
            Manage restaurant orders, menu items and guest payments.
          </p>
        </div>

        <div className="restaurant-header-actions">
          <button
            className="restaurant-refresh-btn"
            onClick={loadRestaurant}
            disabled={loading}
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            className="restaurant-primary-btn"
            onClick={() => {
              setCart([]);
              setOrderModal(true);
            }}
          >
            <Plus size={18} />
            Create New Order
          </button>
        </div>
      </motion.div>

      {error && (
        <div className="restaurant-error">
          {error}
          <button onClick={loadRestaurant}>Try again</button>
        </div>
      )}

      <div className="restaurant-stats">
        <Stat
          icon={<Receipt size={21} />}
          tone="blue"
          label="Total Orders"
          value={summary.total}
          hint="Saved restaurant orders"
        />

        <Stat
          icon={<Clock size={21} />}
          tone="orange"
          label="Pending Orders"
          value={summary.pending}
          hint="Awaiting preparation"
        />

        <Stat
          icon={<ChefHat size={21} />}
          tone="purple"
          label="Preparing"
          value={summary.preparing}
          hint="Kitchen in progress"
        />

        <Stat
          icon={<Banknote size={21} />}
          tone="green"
          label="Paid Revenue"
          value={money(summary.revenue)}
          hint="Confirmed payments"
        />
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
            <Icon size={17} />
            {label}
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
                placeholder="Search order, guest or room…"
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

                {statuses.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="restaurant-state">
              Loading orders…
            </div>
          ) : filteredOrders.length === 0 ? (
            <Empty
              icon={<ShoppingBag size={30} />}
              title="No restaurant orders yet"
              text="Create your first order to start managing restaurant transactions."
              action="Create First Order"
              onAction={() => setOrderModal(true)}
            />
          ) : (
            <div className="restaurant-orders">
              {filteredOrders.map((order) => (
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
                        {order.roomNumber
                          ? `Room ${order.roomNumber}`
                          : "Walk-in"}

                        {order.createdAt
                          ? ` • ${dateLabel(order.createdAt)}`
                          : ""}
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
                      <span
                        className={`restaurant-order-status ${order.status.toLowerCase()}`}
                      >
                        {order.status}
                      </span>

                      <span
                        className={`restaurant-payment-status ${order.paymentStatus.toLowerCase()}`}
                      >
                        {order.paymentStatus}

                        {order.paymentMethod
                          ? ` · ${order.paymentMethod}`
                          : ""}
                      </span>
                    </div>

                    <div className="restaurant-order-actions">
                      <select
                        value={order.status}
                        onChange={(e) =>
                          updateOrderStatus(order.id, e.target.value)
                        }
                        aria-label="Update order status"
                      >
                        {statuses.map((status) => (
                          <option key={status}>{status}</option>
                        ))}
                      </select>

                      {order.paymentStatus !== "Paid" && (
                        <>
                          <select
                            value={paymentMethod}
                            onChange={(e) =>
                              setPaymentMethod(e.target.value)
                            }
                            aria-label="Payment method"
                          >
                            <option>Cash</option>
                            <option>POS</option>
                            <option>Bank Transfer</option>
                            <option>Room Charge</option>
                          </select>

                          <button onClick={() => markPaid(order)}>
                            Mark Paid
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="restaurant-panel">
          <div className="restaurant-panel-heading">
            <div>
              <h3>Menu Management</h3>
              <p>
                Create and manage your restaurant’s food and beverage menu.
              </p>
            </div>

            <button
              className="restaurant-primary-btn"
              onClick={() => setMenuModal(true)}
            >
              <Plus size={17} />
              Add Menu Item
            </button>
          </div>

          <div className="restaurant-toolbar">
            <div className="restaurant-search">
              <Search size={17} />

              <input
                placeholder="Search menu items…"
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

          {loading ? (
            <div className="restaurant-state">
              Loading menu…
            </div>
          ) : filteredMenu.length === 0 ? (
            <Empty
              icon={<Coffee size={30} />}
              title="Your menu is empty"
              text="Add food, drinks, snacks and other items to build your restaurant menu."
              action="Add First Menu Item"
              onAction={() => setMenuModal(true)}
            />
          ) : (
            <div className="restaurant-menu-grid">
              {filteredMenu.map((item) => (
                <motion.div
                  layout
                  key={item.id}
                  className={`restaurant-menu-card ${
                    !item.available ? "is-unavailable" : ""
                  }`}
                >
                  <div className="restaurant-menu-icon">
                    {item.category === "Drinks" ? (
                      <Coffee size={23} />
                    ) : (
                      <UtensilsCrossed size={23} />
                    )}
                  </div>

                  <div className="restaurant-menu-info">
                    <span>
                      {item.category} ·{" "}
                      {item.available ? "Available" : "Unavailable"}
                    </span>

                    <h4>{item.name}</h4>

                    <p>
                      {item.description || "No description provided."}
                    </p>

                    <strong>{money(item.price)}</strong>
                  </div>

                  <button
                    className="restaurant-delete-btn"
                    title={
                      item.available
                        ? "Mark unavailable"
                        : "Make available"
                    }
                    onClick={() => toggleMenuAvailability(item)}
                  >
                    <Power size={16} />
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
            <h3>Kitchen Order Queue</h3>
            <p>
              Orders update in real time when staff change their
              preparation status.
            </p>
          </div>

          <span>CONNECTED</span>
        </div>

        <div className="restaurant-info-card">
          <Receipt size={22} />

          <div>
            <h3>Sales & Payment Records</h3>
            <p>
              Revenue totals include only orders with payment recorded
              as received.
            </p>
          </div>

          <span>CONNECTED</span>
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
              if (e.target === e.currentTarget && !saving) {
                setOrderModal(false);
              }
            }}
          >
            <motion.form
              className="restaurant-modal"
              onSubmit={submitOrder}
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15 }}
            >
              <ModalHeading
                eyebrow="HOSPIQ POINT OF SALE"
                title="Create Restaurant Order"
                onClose={() => !saving && setOrderModal(false)}
              />

              <div className="restaurant-product-picker">
                <h4>Select Menu Items</h4>

                {menu.filter((item) => item.available).length === 0 ? (
                  <div className="restaurant-no-menu">
                    No available menu items. Add menu items before
                    creating an order.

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
                    {menu
                      .filter((item) => item.available)
                      .map((item) => (
                        <div
                          key={item.id}
                          className="restaurant-picker-item"
                        >
                          <div>
                            <strong>{item.name}</strong>
                            <small>{money(item.price)}</small>
                          </div>

                          <button
                            type="button"
                            onClick={() => addToCart(item)}
                          >
                            <Plus size={16} />
                            Add
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {cart.length > 0 && (
                <div className="restaurant-cart">
                  <h4>Order Summary</h4>

                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="restaurant-cart-item"
                    >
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
                    </div>
                  ))}

                  <div className="restaurant-cart-total">
                    <span>Order subtotal</span>
                    <strong>{money(cartTotal)}</strong>
                  </div>
                </div>
              )}

              <div className="restaurant-form-grid">
                <label>
                  Guest Name *
                  <input
                    required
                    value={orderForm.guestName}
                    onChange={(e) =>
                      setOrderForm({
                        ...orderForm,
                        guestName: e.target.value
                      })
                    }
                    placeholder="Enter guest name"
                  />
                </label>

                <label>
                  Room Number (optional)
                  <input
                    value={orderForm.roomNumber}
                    onChange={(e) =>
                      setOrderForm({
                        ...orderForm,
                        roomNumber: e.target.value
                      })
                    }
                    placeholder="Leave blank for walk-in"
                  />
                </label>

                <label className="full">
                  Special Instructions
                  <textarea
                    rows="2"
                    value={orderForm.notes}
                    onChange={(e) =>
                      setOrderForm({
                        ...orderForm,
                        notes: e.target.value
                      })
                    }
                    placeholder="Allergies, preparation notes, etc."
                  />
                </label>
              </div>

              <div className="restaurant-modal-actions">
                <button
                  type="button"
                  onClick={() => !saving && setOrderModal(false)}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="restaurant-primary-btn"
                  disabled={saving || !cart.length}
                >
                  {saving ? (
                    "Saving…"
                  ) : (
                    <>
                      <Plus size={17} />
                      Create Order
                    </>
                  )}
                </button>
              </div>
            </motion.form>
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
              if (e.target === e.currentTarget && !saving) {
                setMenuModal(false);
              }
            }}
          >
            <motion.div
              className="restaurant-modal restaurant-small-modal"
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15 }}
            >
              <ModalHeading
                eyebrow="MENU MANAGEMENT"
                title="Add Menu Item"
                onClose={() => !saving && setMenuModal(false)}
              />

              <form onSubmit={addMenuItem}>
                <div className="restaurant-form-grid">
                  <label>
                    Item Name *
                    <input
                      required
                      value={menuForm.name}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          name: e.target.value
                        })
                      }
                      placeholder="e.g. Jollof Rice"
                    />
                  </label>

                  <label>
                    Category
                    <select
                      value={menuForm.category}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          category: e.target.value
                        })
                      }
                    >
                      {categories
                        .filter((entry) => entry !== "All")
                        .map((entry) => (
                          <option key={entry}>{entry}</option>
                        ))}
                    </select>
                  </label>

                  <label>
                    Price ({"\u20A6"}) *
                    <input
                      required
                      type="number"
                      min="1"
                      step="0.01"
                      value={menuForm.price}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          price: e.target.value
                        })
                      }
                      placeholder="0.00"
                    />
                  </label>

                  <label className="full">
                    Description
                    <textarea
                      rows="3"
                      value={menuForm.description}
                      onChange={(e) =>
                        setMenuForm({
                          ...menuForm,
                          description: e.target.value
                        })
                      }
                      placeholder="Describe the item…"
                    />
                  </label>
                </div>

                <div className="restaurant-modal-actions">
                  <button
                    type="button"
                    onClick={() => !saving && setMenuModal(false)}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="restaurant-primary-btn"
                    disabled={saving}
                  >
                    {saving ? (
                      "Saving…"
                    ) : (
                      <>
                        <Plus size={17} />
                        Save Menu Item
                      </>
                    )}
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
            <CheckCircle2 size={17} />
            {notice}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="restaurant-footer-note">
        <Clock size={14} />
        Restaurant records are saved to your hotel workspace. Only
        confirmed paid orders count toward paid revenue.
      </div>
    </div>
  );
}

function Stat({ icon, tone, label, value, hint }) {
  return (
    <div className="restaurant-stat">
      <div className={`restaurant-stat-icon ${tone}`}>
        {icon}
      </div>

      <div>
        <span>{label}</span>
        <h2>{value}</h2>
        <small>{hint}</small>
      </div>
    </div>
  );
}

function Empty({ icon, title, text, action, onAction }) {
  return (
    <div className="restaurant-empty">
      <div className="restaurant-empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>

      <button onClick={onAction}>
        <Plus size={16} />
        {action}
      </button>
    </div>
  );
}

function ModalHeading({ eyebrow, title, onClose }) {
  return (
    <div className="restaurant-modal-heading">
      <div>
        <span>{eyebrow}</span>
        <h2>{title}</h2>
      </div>

      <button type="button" onClick={onClose}>
        <X size={20} />
      </button>
    </div>
  );
}
