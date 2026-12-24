
import React, { useMemo, useState } from "react";
import {
  Package,
  Search,
  Plus,
  Boxes,
  AlertTriangle,
  TrendingDown,
  ShoppingCart,
  Truck,
  X,
  Filter,
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardList,
  Clock,
  Tag,
  CheckCircle2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import "./Inventory.css";

const categories = [
  "All Categories",
  "Food & Beverages",
  "Toiletries",
  "Cleaning Supplies",
  "Kitchen Supplies",
  "Maintenance",
  "Other"
];

const money = (value) =>
  `₦${Number(value || 0).toLocaleString("en-NG")}`;

export default function Inventory() {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All Categories");
  const [stockFilter, setStockFilter] = useState("All");
  const [modal, setModal] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    name: "",
    category: "Food & Beverages",
    quantity: "",
    unit: "Units",
    minimum: "",
    cost: "",
    supplier: "",
    description: ""
  });

  const [movement, setMovement] = useState({
    itemId: "",
    type: "Stock In",
    quantity: "",
    note: ""
  });

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(search.toLowerCase()) ||
        item.supplier.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        category === "All Categories" || item.category === category;

      const matchesStock =
        stockFilter === "All" ||
        (stockFilter === "Low Stock" && item.quantity <= item.minimum) ||
        (stockFilter === "In Stock" && item.quantity > item.minimum);

      return matchesSearch && matchesCategory && matchesStock;
    });
  }, [items, search, category, stockFilter]);

  const totalItems = items.length;
  const lowStock = items.filter(
    (item) => item.quantity <= item.minimum
  ).length;

  const totalValue = items.reduce(
    (sum, item) => sum + item.quantity * item.cost,
    0
  );

  const totalUnits = items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const showNotice = (message) => {
    setNotice(message);
    setTimeout(() => setNotice(""), 3000);
  };

  const resetForm = () => {
    setForm({
      name: "",
      category: "Food & Beverages",
      quantity: "",
      unit: "Units",
      minimum: "",
      cost: "",
      supplier: "",
      description: ""
    });
  };

  const addItem = (event) => {
    event.preventDefault();

    const quantity = Number(form.quantity);
    const minimum = Number(form.minimum);
    const cost = Number(form.cost);

    if (!form.name.trim() || quantity < 0 || cost < 0 || minimum < 0) {
      showNotice("Please enter valid inventory information.");
      return;
    }

    const newItem = {
      id: crypto.randomUUID(),
      ...form,
      name: form.name.trim(),
      quantity,
      minimum,
      cost,
      supplier: form.supplier.trim(),
      createdAt: new Date().toISOString()
    };

    setItems((previous) => [newItem, ...previous]);
    resetForm();
    setModal("");
    showNotice("Item added to this session.");
  };

  const openMovement = (item, type) => {
    setMovement({
      itemId: item.id,
      type,
      quantity: "",
      note: ""
    });
    setModal("movement");
  };

  const saveMovement = (event) => {
    event.preventDefault();

    const amount = Number(movement.quantity);

    if (!amount || amount <= 0) {
      showNotice("Enter a valid quantity.");
      return;
    }

    const item = items.find((entry) => entry.id === movement.itemId);
    if (!item) return;

    if (movement.type === "Stock Out" && amount > item.quantity) {
      showNotice("Stock out quantity cannot exceed available stock.");
      return;
    }

    setItems((previous) =>
      previous.map((entry) =>
        entry.id === movement.itemId
          ? {
              ...entry,
              quantity:
                movement.type === "Stock In"
                  ? entry.quantity + amount
                  : entry.quantity - amount
            }
          : entry
      )
    );

    setModal("");
    showNotice("Stock updated in this session.");
  };

  const deleteItem = (id) => {
    if (!window.confirm("Remove this item from the current inventory view?")) {
      return;
    }

    setItems((previous) => previous.filter((item) => item.id !== id));
    showNotice("Item removed from this session.");
  };

  return (
    <div className="inventory-page">
      <div className="inventory-marquee">
        <span>
          HOSPIQ INVENTORY MANAGEMENT • CONTROL YOUR STOCK • TRACK YOUR
          SUPPLIES • KEEP YOUR HOTEL RUNNING EFFICIENTLY •
        </span>
      </div>

      <motion.div
        className="inventory-header"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <div className="inventory-eyebrow">
            <Package size={15} /> HOTEL OPERATIONS
          </div>
          <h1>Inventory & Supplies</h1>
          <p>Monitor your hotel's supplies and stock movement.</p>
        </div>

        <button
          className="inventory-primary-btn"
          onClick={() => setModal("add")}
        >
          <Plus size={18} /> Add Inventory Item
        </button>
      </motion.div>

      <div className="inventory-stats">
        <div className="inventory-stat-card">
          <div className="inventory-stat-icon blue">
            <Boxes size={21} />
          </div>
          <div>
            <span>Total Items</span>
            <h2>{totalItems}</h2>
            <small>Inventory records</small>
          </div>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon green">
            <Package size={21} />
          </div>
          <div>
            <span>Total Stock Units</span>
            <h2>{totalUnits.toLocaleString()}</h2>
            <small>Across all items</small>
          </div>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon orange">
            <AlertTriangle size={21} />
          </div>
          <div>
            <span>Low Stock Alerts</span>
            <h2>{lowStock}</h2>
            <small>Items requiring attention</small>
          </div>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon purple">
            <ShoppingCart size={21} />
          </div>
          <div>
            <span>Estimated Stock Value</span>
            <h2>{money(totalValue)}</h2>
            <small>Based on unit purchase cost</small>
          </div>
        </div>
      </div>

      <div className="inventory-alert-banner">
        <div className="inventory-alert-icon">
          <AlertTriangle size={21} />
        </div>
        <div>
          <strong>{lowStock} Low Stock Alert{lowStock === 1 ? "" : "s"}</strong>
          <p>
            Review items that have reached or fallen below their minimum stock
            level.
          </p>
        </div>
        <button onClick={() => setStockFilter("Low Stock")}>
          Review Alerts
        </button>
      </div>

      <section className="inventory-panel">
        <div className="inventory-panel-heading">
          <div>
            <h3>Inventory Directory</h3>
            <p>Manage your available hotel supplies.</p>
          </div>
          <span className="inventory-record-count">
            {filteredItems.length} Records
          </span>
        </div>

        <div className="inventory-toolbar">
          <div className="inventory-search">
            <Search size={18} />
            <input
              placeholder="Search item or supplier..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="inventory-filter">
            <Filter size={16} />
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {categories.map((entry) => (
                <option key={entry}>{entry}</option>
              ))}
            </select>
          </div>

          <div className="inventory-filter">
            <select
              value={stockFilter}
              onChange={(event) => setStockFilter(event.target.value)}
            >
              <option>All</option>
              <option>In Stock</option>
              <option>Low Stock</option>
            </select>
          </div>
        </div>

        <div className="inventory-table-wrap">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>ITEM DETAILS</th>
                <th>CATEGORY</th>
                <th>QUANTITY</th>
                <th>UNIT COST</th>
                <th>STOCK VALUE</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <div className="inventory-empty">
                      <div className="inventory-empty-icon">
                        <Package size={30} />
                      </div>
                      <h3>No inventory records yet</h3>
                      <p>
                        Add your first supply item to begin managing hotel
                        inventory.
                      </p>
                      <button onClick={() => setModal("add")}>
                        <Plus size={16} /> Add First Item
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const isLow = item.quantity <= item.minimum;

                  return (
                    <tr key={item.id}>
                      <td>
                        <div className="inventory-item-name">
                          <div className="inventory-item-icon">
                            <Package size={18} />
                          </div>
                          <div>
                            <strong>{item.name}</strong>
                            <small>
                              {item.supplier || "No supplier assigned"}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>{item.category}</td>
                      <td>
                        <strong>{item.quantity}</strong> {item.unit}
                        <small className="inventory-minimum">
                          Min: {item.minimum}
                        </small>
                      </td>
                      <td>{money(item.cost)}</td>
                      <td>
                        <strong>{money(item.quantity * item.cost)}</strong>
                      </td>
                      <td>
                        <span className={`inventory-status ${isLow ? "low" : "good"}`}>
                          {isLow ? "Low Stock" : "In Stock"}
                        </span>
                      </td>
                      <td>
                        <div className="inventory-actions">
                          <button
                            title="Stock In"
                            onClick={() => openMovement(item, "Stock In")}
                          >
                            <ArrowDownToLine size={16} />
                          </button>
                          <button
                            title="Stock Out"
                            onClick={() => openMovement(item, "Stock Out")}
                          >
                            <ArrowUpFromLine size={16} />
                          </button>
                          <button
                            title="Remove item"
                            className="inventory-delete"
                            onClick={() => deleteItem(item.id)}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="inventory-bottom-grid">
        <div className="inventory-info-card">
          <div className="inventory-info-icon">
            <Truck size={21} />
          </div>
          <div>
            <h3>Supplier Management</h3>
            <p>
              Supplier directory and purchase order management will be
              connected during backend integration.
            </p>
          </div>
          <span>COMING NEXT</span>
        </div>

        <div className="inventory-info-card">
          <div className="inventory-info-icon">
            <ClipboardList size={21} />
          </div>
          <div>
            <h3>Stock Movement History</h3>
            <p>
              Track stock additions, usage, adjustments and the staff members
              responsible.
            </p>
          </div>
          <span>BACKEND REQUIRED</span>
        </div>
      </div>

      <AnimatePresence>
        {modal && (
          <motion.div
            className="inventory-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setModal("");
            }}
          >
            <motion.div
              className="inventory-modal"
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20 }}
            >
              <div className="inventory-modal-header">
                <div>
                  <span>HOSPIQ INVENTORY</span>
                  <h2>
                    {modal === "add"
                      ? "Add Inventory Item"
                      : "Update Stock"}
                  </h2>
                </div>
                <button onClick={() => setModal("")}>
                  <X size={20} />
                </button>
              </div>

              {modal === "add" ? (
                <form onSubmit={addItem}>
                  <div className="inventory-form-grid">
                    <label className="full">
                      Item Name *
                      <input
                        required
                        placeholder="e.g. Bottled Water"
                        value={form.name}
                        onChange={(e) =>
                          setForm({ ...form, name: e.target.value })
                        }
                      />
                    </label>

                    <label>
                      Category *
                      <select
                        value={form.category}
                        onChange={(e) =>
                          setForm({ ...form, category: e.target.value })
                        }
                      >
                        {categories.slice(1).map((entry) => (
                          <option key={entry}>{entry}</option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Unit of Measurement
                      <select
                        value={form.unit}
                        onChange={(e) =>
                          setForm({ ...form, unit: e.target.value })
                        }
                      >
                        {["Units", "Pieces", "Cartons", "Bottles", "Packs", "Kg", "Litres", "Bags"].map((entry) => (
                          <option key={entry}>{entry}</option>
                        ))}
                      </select>
                    </label>

                    <label>
                      Opening Quantity *
                      <input
                        type="number"
                        min="0"
                        required
                        placeholder="0"
                        value={form.quantity}
                        onChange={(e) =>
                          setForm({ ...form, quantity: e.target.value })
                        }
                      />
                    </label>

                    <label>
                      Minimum Stock Level *
                      <input
                        type="number"
                        min="0"
                        required
                        placeholder="e.g. 10"
                        value={form.minimum}
                        onChange={(e) =>
                          setForm({ ...form, minimum: e.target.value })
                        }
                      />
                    </label>

                    <label>
                      Unit Purchase Cost (₦) *
                      <input
                        type="number"
                        min="0"
                        required
                        placeholder="0.00"
                        value={form.cost}
                        onChange={(e) =>
                          setForm({ ...form, cost: e.target.value })
                        }
                      />
                    </label>

                    <label>
                      Supplier Name
                      <input
                        placeholder="Supplier name"
                        value={form.supplier}
                        onChange={(e) =>
                          setForm({ ...form, supplier: e.target.value })
                        }
                      />
                    </label>

                    <label className="full">
                      Description / Notes
                      <textarea
                        rows="3"
                        placeholder="Additional item information..."
                        value={form.description}
                        onChange={(e) =>
                          setForm({ ...form, description: e.target.value })
                        }
                      />
                    </label>
                  </div>

                  <div className="inventory-modal-actions">
                    <button type="button" onClick={() => setModal("")}>
                      Cancel
                    </button>
                    <button type="submit" className="inventory-primary-btn">
                      <Plus size={17} /> Add Item
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={saveMovement}>
                  <div className="inventory-movement-type">
                    <button
                      type="button"
                      className={movement.type === "Stock In" ? "active" : ""}
                      onClick={() =>
                        setMovement({ ...movement, type: "Stock In" })
                      }
                    >
                      <ArrowDownToLine size={17} /> Stock In
                    </button>
                    <button
                      type="button"
                      className={movement.type === "Stock Out" ? "active" : ""}
                      onClick={() =>
                        setMovement({ ...movement, type: "Stock Out" })
                      }
                    >
                      <ArrowUpFromLine size={17} /> Stock Out
                    </button>
                  </div>

                  <label>
                    Quantity *
                    <input
                      type="number"
                      min="1"
                      required
                      placeholder="Enter quantity"
                      value={movement.quantity}
                      onChange={(e) =>
                        setMovement({
                          ...movement,
                          quantity: e.target.value
                        })
                      }
                    />
                  </label>

                  <label>
                    Reason / Notes
                    <textarea
                      rows="3"
                      placeholder="Reason for this stock movement..."
                      value={movement.note}
                      onChange={(e) =>
                        setMovement({ ...movement, note: e.target.value })
                      }
                    />
                  </label>

                  <div className="inventory-modal-actions">
                    <button type="button" onClick={() => setModal("")}>
                      Cancel
                    </button>
                    <button type="submit" className="inventory-primary-btn">
                      <CheckCircle2 size={17} /> Update Stock
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {notice && (
          <motion.div
            className="inventory-toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
          >
            <CheckCircle2 size={17} />
            {notice}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="inventory-footer-note">
        <Clock size={14} />
        Inventory changes are currently session-only. Backend storage and
        staff activity tracking will be connected later.
      </div>
    </div>
  );
}
