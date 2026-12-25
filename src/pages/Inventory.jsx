
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Package, Search, Plus, Boxes, AlertTriangle, ShoppingCart,
  X, Filter, ArrowDownToLine, ArrowUpFromLine, Clock,
  CheckCircle2, Trash2, History, RefreshCw
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { apiRequest } from "../lib/api";
import { useWorkspace } from "../context/WorkspaceContext";
import "./Inventory.css";

const categories = [
  "Food & Beverages", "Toiletries", "Cleaning Supplies",
  "Kitchen Supplies", "Maintenance", "Other"
];

const money = value =>
  `₦${Number(value || 0).toLocaleString("en-NG")}`;

const formatDate = value =>
  value ? new Date(value).toLocaleString("en-NG") : "—";

const emptyForm = {
  name: "",
  category: "Food & Beverages",
  quantity: "0",
  unit: "Units",
  minimum: "0",
  cost: "0",
  supplier: "",
  description: ""
};

export default function Inventory() {
  const { workspaceResponse } = useWorkspace();

  const workspace = workspaceResponse?.workspaces?.length === 1
    ? workspaceResponse.workspaces[0]
    : null;

  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id;

  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All Categories");
  const [stockFilter, setStockFilter] = useState("All");
  const [modal, setModal] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [movement, setMovement] = useState({
    itemId: "",
    type: "in",
    quantity: "",
    reason: ""
  });

  const showNotice = message => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  };

  const loadInventory = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const result = await apiRequest(
        `/api/inventory?hotel_id=${encodeURIComponent(hotelId)}`
      );

      setItems((result.items || []).map(item => ({
        ...item,
        name: item.item_name,
        quantity: Number(item.quantity || 0),
        minimum: Number(item.minimum_quantity || 0),
        cost: Number(item.unit_cost || 0),
        supplier: item.supplier || ""
      })));

      setMovements(result.movements || []);
    } catch (error) {
      showNotice(error.message || "Unable to load inventory.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const filteredItems = useMemo(() => items.filter(item => {
    const term = search.toLowerCase();

    const matchesSearch =
      item.name?.toLowerCase().includes(term) ||
      item.supplier?.toLowerCase().includes(term);

    const matchesCategory =
      category === "All Categories" || item.category === category;

    const matchesStock =
      stockFilter === "All" ||
      (stockFilter === "Low Stock" && item.quantity <= item.minimum) ||
      (stockFilter === "In Stock" && item.quantity > item.minimum);

    return matchesSearch && matchesCategory && matchesStock;
  }), [items, search, category, stockFilter]);

  const totalItems = items.length;
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const lowStock = items.filter(item => item.quantity <= item.minimum).length;
  const totalValue = items.reduce(
    (sum, item) => sum + item.quantity * item.cost, 0
  );

  const addItem = async event => {
    event.preventDefault();

    if (!hotelId || saving) return;

    setSaving(true);

    try {
      await apiRequest("/api/inventory", {
        method: "POST",
        body: {
          hotel_id: hotelId,
          item_name: form.name.trim(),
          category: form.category,
          quantity: Number(form.quantity),
          unit: form.unit,
          minimum_quantity: Number(form.minimum),
          unit_cost: Number(form.cost),
          supplier: form.supplier.trim() || null,
          description: form.description.trim() || null
        }
      });

      setForm(emptyForm);
      setModal("");
      await loadInventory();
      showNotice("Inventory item saved successfully.");
    } catch (error) {
      showNotice(error.message || "Unable to save inventory item.");
    } finally {
      setSaving(false);
    }
  };

  const openMovement = (item, type) => {
    setMovement({
      itemId: item.id,
      type,
      quantity: "",
      reason: ""
    });
    setModal("movement");
  };

  const saveMovement = async event => {
    event.preventDefault();

    if (!hotelId || saving) return;

    const amount = Number(movement.quantity);
    const item = items.find(entry => entry.id === movement.itemId);

    if (!amount || amount <= 0 || !item) {
      showNotice("Enter a valid quantity.");
      return;
    }

    if (movement.type === "out" && amount > item.quantity) {
      showNotice("Stock out cannot exceed available stock.");
      return;
    }

    if (movement.reason.trim().length < 2) {
      showNotice("Please provide a reason for this movement.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(
        `/api/inventory/${encodeURIComponent(item.id)}/movements`,
        {
          method: "POST",
          body: {
            hotel_id: hotelId,
            movement_type: movement.type,
            quantity: amount,
            reason: movement.reason.trim()
          }
        }
      );

      setModal("");
      await loadInventory();
      showNotice("Stock movement recorded successfully.");
    } catch (error) {
      showNotice(error.message || "Unable to update stock.");
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = async id => {
    if (!window.confirm("Delete this inventory item?")) return;

    try {
      await apiRequest(
        `/api/inventory/${encodeURIComponent(id)}?hotel_id=${encodeURIComponent(hotelId)}`,
        { method: "DELETE" }
      );

      await loadInventory();
      showNotice("Inventory item deleted.");
    } catch (error) {
      showNotice(error.message || "Unable to delete item.");
    }
  };

  const movementItem = id =>
    items.find(item => item.id === id)?.name || "Inventory item";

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
          <p>Monitor supplies, stock levels and recorded stock movements.</p>
        </div>

        <div className="inventory-header-actions">
          <button className="inventory-refresh" onClick={loadInventory}>
            <RefreshCw size={16} /> Refresh
          </button>
          <button
            className="inventory-primary-btn"
            onClick={() => setModal("add")}
          >
            <Plus size={18} /> Add Inventory Item
          </button>
        </div>
      </motion.div>

      <div className="inventory-stats">
        <div className="inventory-stat-card">
          <div className="inventory-stat-icon blue"><Boxes size={21} /></div>
          <div><span>Total Items</span><h2>{totalItems}</h2><small>Inventory records</small></div>
        </div>
        <div className="inventory-stat-card">
          <div className="inventory-stat-icon green"><Package size={21} /></div>
          <div><span>Total Stock Units</span><h2>{totalUnits.toLocaleString()}</h2><small>Across all items</small></div>
        </div>
        <div className="inventory-stat-card">
          <div className="inventory-stat-icon orange"><AlertTriangle size={21} /></div>
          <div><span>Low Stock Alerts</span><h2>{lowStock}</h2><small>Items requiring attention</small></div>
        </div>
        <div className="inventory-stat-card">
          <div className="inventory-stat-icon purple"><ShoppingCart size={21} /></div>
          <div><span>Estimated Stock Value</span><h2>{money(totalValue)}</h2><small>Based on unit purchase cost</small></div>
        </div>
      </div>

      <div className="inventory-alert-banner">
        <div className="inventory-alert-icon"><AlertTriangle size={21} /></div>
        <div>
          <strong>{lowStock} Low Stock Alert{lowStock === 1 ? "" : "s"}</strong>
          <p>Review items that have reached or fallen below their minimum stock level.</p>
        </div>
        <button onClick={() => setStockFilter("Low Stock")}>Review Alerts</button>
      </div>

      <section className="inventory-panel">
        <div className="inventory-panel-heading">
          <div>
            <h3>Inventory Directory</h3>
            <p>Manage your hotel's available supplies.</p>
          </div>
          <span className="inventory-record-count">{filteredItems.length} Records</span>
        </div>

        <div className="inventory-toolbar">
          <div className="inventory-search">
            <Search size={18} />
            <input
              placeholder="Search item or supplier..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="inventory-filter">
            <Filter size={16} />
            <select value={category} onChange={event => setCategory(event.target.value)}>
              <option>All Categories</option>
              {categories.map(entry => <option key={entry}>{entry}</option>)}
            </select>
          </div>

          <div className="inventory-filter">
            <select value={stockFilter} onChange={event => setStockFilter(event.target.value)}>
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
                <th>ITEM DETAILS</th><th>CATEGORY</th><th>QUANTITY</th>
                <th>UNIT COST</th><th>STOCK VALUE</th><th>STATUS</th><th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="7"><div className="inventory-empty">Loading inventory records...</div></td></tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <div className="inventory-empty">
                      <div className="inventory-empty-icon"><Package size={30} /></div>
                      <h3>No inventory records found</h3>
                      <p>Add your first supply item to begin managing hotel inventory.</p>
                      <button onClick={() => setModal("add")}><Plus size={16} /> Add First Item</button>
                    </div>
                  </td>
                </tr>
              ) : filteredItems.map(item => {
                const isLow = item.quantity <= item.minimum;

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="inventory-item-name">
                        <div className="inventory-item-icon"><Package size={18} /></div>
                        <div><strong>{item.name}</strong><small>{item.supplier || "No supplier assigned"}</small></div>
                      </div>
                    </td>
                    <td>{item.category}</td>
                    <td><strong>{item.quantity}</strong> {item.unit}<small className="inventory-minimum">Min: {item.minimum}</small></td>
                    <td>{money(item.cost)}</td>
                    <td><strong>{money(item.quantity * item.cost)}</strong></td>
                    <td><span className={`inventory-status ${isLow ? "low" : "good"}`}>{isLow ? "Low Stock" : "In Stock"}</span></td>
                    <td>
                      <div className="inventory-actions">
                        <button title="Stock In" onClick={() => openMovement(item, "in")}><ArrowDownToLine size={16} /></button>
                        <button title="Stock Out" onClick={() => openMovement(item, "out")}><ArrowUpFromLine size={16} /></button>
                        <button title="Delete item" className="inventory-delete" onClick={() => deleteItem(item.id)}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="inventory-panel inventory-history">
        <div className="inventory-panel-heading">
          <div>
            <h3><History size={17} /> Stock Movement History</h3>
            <p>Recorded stock additions and usage for this hotel.</p>
          </div>
          <span className="inventory-record-count">{movements.length} Movements</span>
        </div>

        {movements.length === 0 ? (
          <div className="inventory-empty">
            <Clock size={25} />
            <h3>No stock movements recorded</h3>
            <p>Stock movements will appear here when stock is added or issued.</p>
          </div>
        ) : (
          <div className="inventory-movement-list">
            {movements.map(entry => (
              <div className="inventory-movement-row" key={entry.id}>
                <div className={`inventory-movement-symbol ${entry.movement_type}`}>
                  {entry.movement_type === "out" ? <ArrowUpFromLine size={17} /> : <ArrowDownToLine size={17} />}
                </div>
                <div className="inventory-movement-details">
                  <strong>{movementItem(entry.item_id)}</strong>
                  <span>{entry.reason || "No reason supplied"} · {formatDate(entry.created_at)}</span>
                </div>
                <b className={entry.movement_type === "out" ? "negative" : "positive"}>
                  {entry.movement_type === "out" ? "−" : "+"}{Number(entry.quantity).toLocaleString()}
                </b>
              </div>
            ))}
          </div>
        )}
      </section>

      <AnimatePresence>
        {modal && (
          <motion.div
            className="inventory-modal-overlay"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget && !saving) setModal("");
            }}
          >
            <motion.div
              className="inventory-modal"
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20 }}
            >
              <div className="inventory-modal-header">
                <div><span>HOSPIQ INVENTORY</span><h2>{modal === "add" ? "Add Inventory Item" : "Update Stock"}</h2></div>
                <button disabled={saving} onClick={() => setModal("")}><X size={20} /></button>
              </div>

              {modal === "add" ? (
                <form onSubmit={addItem}>
                  <div className="inventory-form-grid">
                    <label className="full">Item Name *
                      <input required minLength="2" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Bottled Water" />
                    </label>
                    <label>Category *
                      <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                        {categories.map(entry => <option key={entry}>{entry}</option>)}
                      </select>
                    </label>
                    <label>Unit of Measurement
                      <select value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })}>
                        {["Units", "Pieces", "Cartons", "Bottles", "Packs", "Kg", "Litres", "Bags"].map(entry => <option key={entry}>{entry}</option>)}
                      </select>
                    </label>
                    <label>Opening Quantity *
                      <input type="number" min="0" step="0.01" required value={form.quantity} onChange={e => setForm({ ...form, quantity: e.target.value })} />
                    </label>
                    <label>Minimum Stock Level *
                      <input type="number" min="0" step="0.01" required value={form.minimum} onChange={e => setForm({ ...form, minimum: e.target.value })} />
                    </label>
                    <label>Unit Purchase Cost (₦) *
                      <input type="number" min="0" step="0.01" required value={form.cost} onChange={e => setForm({ ...form, cost: e.target.value })} />
                    </label>
                    <label>Supplier Name
                      <input value={form.supplier} onChange={e => setForm({ ...form, supplier: e.target.value })} />
                    </label>
                    <label className="full">Description / Notes
                      <textarea rows="3" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
                    </label>
                  </div>
                  <div className="inventory-modal-actions">
                    <button type="button" onClick={() => setModal("")}>Cancel</button>
                    <button type="submit" className="inventory-primary-btn" disabled={saving}>
                      <Plus size={17} /> {saving ? "Saving..." : "Add Item"}
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={saveMovement}>
                  <div className="inventory-movement-type">
                    <button type="button" className={movement.type === "in" ? "active" : ""} onClick={() => setMovement({ ...movement, type: "in" })}><ArrowDownToLine size={17} /> Stock In</button>
                    <button type="button" className={movement.type === "out" ? "active" : ""} onClick={() => setMovement({ ...movement, type: "out" })}><ArrowUpFromLine size={17} /> Stock Out</button>
                  </div>
                  <label>Quantity *
                    <input type="number" min="0.01" step="0.01" required value={movement.quantity} onChange={e => setMovement({ ...movement, quantity: e.target.value })} placeholder="Enter quantity" />
                  </label>
                  <label>Reason / Notes *
                    <textarea required minLength="2" rows="3" value={movement.reason} onChange={e => setMovement({ ...movement, reason: e.target.value })} placeholder="e.g. New supplier delivery or kitchen usage" />
                  </label>
                  <div className="inventory-modal-actions">
                    <button type="button" onClick={() => setModal("")}>Cancel</button>
                    <button type="submit" className="inventory-primary-btn" disabled={saving}>
                      <CheckCircle2 size={17} /> {saving ? "Updating..." : "Update Stock"}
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
          <motion.div className="inventory-toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}>
            <CheckCircle2 size={17} /> {notice}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="inventory-footer-note">
        <Clock size={14} /> Inventory records and stock movements are stored in your hotel workspace.
      </div>
    </div>
  );
}
