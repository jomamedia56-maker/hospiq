
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BedDouble, Plus, Search, RefreshCw, Pencil, Trash2, X,
  Layers3, CheckCircle2, AlertCircle, ChevronDown, DoorOpen,
  Settings2, Hash, Type, Building2
} from "lucide-react";

import { useWorkspace } from "../context/WorkspaceContext";
import {
  getRooms, createRoom, updateRoom, deleteRoom,
  getRoomCategories, createRoomCategory
} from "../lib/api";

import "./Rooms.css";

const ROOM_STATUSES = [
  "available", "reserved", "occupied", "checkout_pending",
  "cleaning", "maintenance", "deactivated"
];

const STATUS_LABELS = {
  available: "Available",
  reserved: "Reserved",
  occupied: "Occupied",
  checkout_pending: "Checkout pending",
  cleaning: "Cleaning",
  maintenance: "Maintenance",
  deactivated: "Deactivated"
};

const EMPTY_ROOM = {
  room_number: "",
  category_id: "",
  floor: "",
  price_override: "",
  status: "available",
  notes: ""
};

const EMPTY_CATEGORY = {
  name: "",
  description: "",
  default_price: ""
};

function extractList(result, key) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.[key])) return result[key];
  if (Array.isArray(result?.room_categories)) return result.room_categories;
  if (Array.isArray(result?.data)) return result.data;
  return [];
}

function formatPrice(value) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}

function getRoomPrice(room) {
  if (room.price_override !== null &&
      room.price_override !== undefined &&
      room.price_override !== "") {
    return room.price_override;
  }

  return room.room_categories?.default_price ??
    room.category?.default_price ?? 0;
}

function getCategoryName(room, categories) {
  return room.room_categories?.name ||
    room.category?.name ||
    categories.find(item => item.id === room.category_id)?.name ||
    "Unassigned category";
}

export default function Rooms() {
  const { workspaceResponse } = useWorkspace();

  const workspaces = workspaceResponse?.workspaces || [];
  const workspace = workspaces.length === 1 ? workspaces[0] : null;
  const hotel = workspace?.hotel || workspaceResponse?.hotel || {};
  const hotelId = hotel.id || workspace?.hotel_id || workspace?.id || "";

  const [rooms, setRooms] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [showRoomModal, setShowRoomModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingRoom, setEditingRoom] = useState(null);
  const [identifierType, setIdentifierType] = useState("number");

  const [roomForm, setRoomForm] = useState(EMPTY_ROOM);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY);

  const loadData = useCallback(async () => {
    if (!hotelId) {
      setLoading(false);
      setError("No active hotel workspace was found. Please refresh your workspace.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [roomResult, categoryResult] = await Promise.all([
        getRooms(hotelId),
        getRoomCategories(hotelId)
      ]);

      setRooms(extractList(roomResult, "rooms"));
      setCategories(extractList(categoryResult, "categories"));
    } catch (err) {
      setError(err.message || "Unable to load your hotel rooms.");
    } finally {
      setLoading(false);
    }
  }, [hotelId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredRooms = useMemo(() => {
    return rooms.filter(room => {
      const identifier = String(room.room_number || "").toLowerCase();
      const categoryName = getCategoryName(room, categories).toLowerCase();
      const query = search.toLowerCase();

      return (
        (identifier.includes(query) || categoryName.includes(query)) &&
        (statusFilter === "all" || room.status === statusFilter) &&
        (categoryFilter === "all" || room.category_id === categoryFilter)
      );
    });
  }, [rooms, categories, search, statusFilter, categoryFilter]);

  const roomStats = useMemo(() => ({
    total: rooms.length,
    available: rooms.filter(room => room.status === "available").length,
    occupied: rooms.filter(room => room.status === "occupied").length,
    maintenance: rooms.filter(room =>
      room.status === "maintenance" || room.status === "cleaning"
    ).length
  }), [rooms]);

  function notify(message) {
    setSuccess(message);
    setError("");
    window.setTimeout(() => setSuccess(""), 3500);
  }

  function openCreateRoom() {
    setEditingRoom(null);
    setIdentifierType("number");
    setRoomForm({
      ...EMPTY_ROOM,
      category_id: categories[0]?.id || ""
    });
    setError("");
    setShowRoomModal(true);
  }

  function openEditRoom(room) {
    setEditingRoom(room);
    setIdentifierType("number");
    setRoomForm({
      room_number: room.room_number || "",
      category_id: room.category_id || "",
      floor: room.floor || "",
      price_override: room.price_override == null
        ? ""
        : String(room.price_override),
      status: room.status || "available",
      notes: room.notes || ""
    });
    setError("");
    setShowRoomModal(true);
  }

  function closeRoomModal() {
    if (saving) return;
    setShowRoomModal(false);
    setEditingRoom(null);
    setRoomForm(EMPTY_ROOM);
  }

  async function handleRoomSubmit(event) {
    event.preventDefault();

    if (!hotelId) {
      setError("Hotel workspace not found.");
      return;
    }

    if (!roomForm.category_id) {
      setError("Please select a room category.");
      return;
    }

    const identifier = roomForm.room_number.trim();

    if (!identifier || identifier.length > 30) {
      setError("Enter a room name or number using 1 to 30 characters.");
      return;
    }

    const priceOverride = roomForm.price_override === ""
      ? null
      : Number(roomForm.price_override);

    if (priceOverride !== null &&
        (!Number.isFinite(priceOverride) || priceOverride < 0)) {
      setError("Enter a valid room price.");
      return;
    }

    const payload = {
      hotel_id: hotelId,
      category_id: roomForm.category_id,
      room_number: identifier,
      floor: roomForm.floor.trim() || null,
      price_override: priceOverride,
      status: roomForm.status,
      notes: roomForm.notes.trim() || null
    };

    setSaving(true);
    setError("");

    try {
      if (editingRoom) {
        await updateRoom(editingRoom.id, payload);
        notify("Room information updated successfully.");
      } else {
        await createRoom(payload);
        notify("Room added successfully.");
      }

      setShowRoomModal(false);
      setEditingRoom(null);
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to save room.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(room, status) {
    if (room.status === status) return;
    setError("");

    try {
      await updateRoom(room.id, { status });
      setRooms(current => current.map(item =>
        item.id === room.id ? { ...item, status } : item
      ));
      notify(`${room.room_number} status updated.`);
    } catch (err) {
      setError(err.message || "Unable to update room status.");
    }
  }

  async function handleDeleteRoom(room) {
    const confirmed = window.confirm(
      `Delete ${room.room_number}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");

    try {
      await deleteRoom(room.id);
      setRooms(current => current.filter(item => item.id !== room.id));
      notify(`${room.room_number} deleted.`);
    } catch (err) {
      setError(err.message || "Unable to delete this room.");
    }
  }

  async function handleCategorySubmit(event) {
    event.preventDefault();

    const name = categoryForm.name.trim();
    const defaultPrice = Number(categoryForm.default_price);

    if (name.length < 2 || name.length > 100) {
      setError("Category name must contain 2 to 100 characters.");
      return;
    }

    if (!Number.isFinite(defaultPrice) || defaultPrice < 0) {
      setError("Enter a valid category price.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await createRoomCategory({
        hotel_id: hotelId,
        name,
        description: categoryForm.description.trim() || null,
        default_price: defaultPrice
      });

      setCategoryForm(EMPTY_CATEGORY);
      setShowCategoryModal(false);
      notify("Room category created successfully.");
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to create room category.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rooms-page">
      <motion.div
        className="rooms-page-header"
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div>
          <span className="rooms-eyebrow">HOTEL OPERATIONS</span>
          <h2>Room Management</h2>
          <p>Manage room inventory, room types, prices and availability.</p>
        </div>

        <div className="rooms-header-actions">
          <button className="rooms-secondary-button" onClick={loadData} disabled={loading}>
            <RefreshCw size={16} className={loading ? "rooms-spinning" : ""} />
            Refresh
          </button>
          <button className="rooms-primary-button" onClick={openCreateRoom} disabled={categories.length === 0}>
            <Plus size={17} /> Add Room
          </button>
        </div>
      </motion.div>

      <div className="rooms-moving-strip">
        <div className="rooms-moving-track">
          {Array.from({ length: 2 }).map((_, index) => (
            <div className="rooms-moving-group" key={index}>
              <span>ROOM INVENTORY</span><i />
              <span>ROOM CATEGORIES</span><i />
              <span>PRICING & AVAILABILITY</span><i />
              <span>YOUR HOTEL, WELL ORGANISED</span><i />
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="rooms-alert rooms-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
          <button onClick={() => setError("")}><X size={16} /></button>
        </div>
      )}

      {success && (
        <div className="rooms-alert rooms-alert-success">
          <CheckCircle2 size={18} />
          <span>{success}</span>
        </div>
      )}

      <div className="rooms-stats-grid">
        {[
          { label: "Total Rooms", value: roomStats.total, note: "Registered inventory", icon: BedDouble, color: "blue" },
          { label: "Available", value: roomStats.available, note: "Ready for guests", icon: CheckCircle2, color: "green" },
          { label: "Occupied", value: roomStats.occupied, note: "Currently occupied", icon: DoorOpen, color: "purple" },
          { label: "Needs Attention", value: roomStats.maintenance, note: "Cleaning or maintenance", icon: Settings2, color: "gold" }
        ].map((stat, index) => {
          const Icon = stat.icon;
          return (
            <motion.div
              className="rooms-stat-card"
              key={stat.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07 }}
              whileHover={{ y: -4 }}
            >
              <div className={`rooms-stat-icon ${stat.color}`}><Icon size={20} /></div>
              <span>{stat.label}</span>
              <strong>{loading ? "—" : stat.value}</strong>
              <small>{stat.note}</small>
            </motion.div>
          );
        })}
      </div>

      <section className="rooms-category-section">
        <div className="rooms-section-heading">
          <div>
            <h3>Room Categories</h3>
            <p>Organise your rooms by type and default nightly rate.</p>
          </div>
          <button
            className="rooms-secondary-button"
            onClick={() => {
              setCategoryForm(EMPTY_CATEGORY);
              setError("");
              setShowCategoryModal(true);
            }}
          >
            <Plus size={16} /> Add Category
          </button>
        </div>

        {categories.length === 0 && !loading ? (
          <div className="rooms-category-empty">
            <Layers3 size={25} />
            <div>
              <strong>Create your first room category</strong>
              <p>Examples include Standard, Deluxe, Executive and Presidential.</p>
            </div>
          </div>
        ) : (
          <div className="rooms-category-list">
            {categories.map(category => (
              <motion.div className="rooms-category-chip" key={category.id} whileHover={{ y: -3 }}>
                <div className="rooms-category-chip-icon"><Layers3 size={17} /></div>
                <div>
                  <strong>{category.name}</strong>
                  <span>{formatPrice(category.default_price)} / night</span>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      <section className="rooms-inventory-section">
        <div className="rooms-section-heading">
          <div>
            <h3>Room Inventory</h3>
            <p>Review and update your registered rooms.</p>
          </div>
          <span className="rooms-result-count">{filteredRooms.length} rooms</span>
        </div>

        <div className="rooms-toolbar">
          <div className="rooms-search">
            <Search size={17} />
            <input
              type="search"
              placeholder="Search room name, number or category..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
          </div>

          <div className="rooms-filter">
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option value="all">All statuses</option>
              {ROOM_STATUSES.map(status => (
                <option key={status} value={status}>{STATUS_LABELS[status]}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>

          <div className="rooms-filter">
            <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
              <option value="all">All categories</option>
              {categories.map(category => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
            <ChevronDown size={15} />
          </div>
        </div>

        {loading ? (
          <div className="rooms-loading">
            <div className="rooms-loader" />
            <p>Loading hotel rooms...</p>
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="rooms-empty-state">
            <div className="rooms-empty-icon"><BedDouble size={31} /></div>
            <h3>{rooms.length === 0 ? "Your room inventory starts here" : "No matching rooms found"}</h3>
            <p>
              {rooms.length === 0
                ? "Add your first room and begin organising your hotel's inventory."
                : "Try changing your search or filter settings."}
            </p>
            {rooms.length === 0 && categories.length > 0 && (
              <button className="rooms-primary-button" onClick={openCreateRoom}>
                <Plus size={17} /> Add Your First Room
              </button>
            )}
            {rooms.length === 0 && categories.length === 0 && (
              <button
                className="rooms-primary-button"
                onClick={() => setShowCategoryModal(true)}
              >
                <Plus size={17} /> Create Room Category
              </button>
            )}
          </div>
        ) : (
          <div className="rooms-table-wrapper">
            <table className="rooms-table">
              <thead>
                <tr>
                  <th>ROOM</th>
                  <th>CATEGORY</th>
                  <th>FLOOR</th>
                  <th>PRICE / NIGHT</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredRooms.map(room => (
                  <tr key={room.id}>
                    <td>
                      <div className="rooms-number-cell">
                        <div className="rooms-number-icon"><BedDouble size={17} /></div>
                        <strong>{room.room_number}</strong>
                      </div>
                    </td>
                    <td>{getCategoryName(room, categories)}</td>
                    <td>{room.floor || "—"}</td>
                    <td><strong>{formatPrice(getRoomPrice(room))}</strong></td>
                    <td>
                      <span className={`rooms-status status-${room.status}`}>
                        {STATUS_LABELS[room.status] || room.status}
                      </span>
                    </td>
                    <td>
                      <div className="rooms-actions">
                        <select
                          aria-label={`Change status for ${room.room_number}`}
                          value={room.status}
                          onChange={event => handleStatusChange(room, event.target.value)}
                        >
                          {ROOM_STATUSES.map(status => (
                            <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                          ))}
                        </select>
                        <button className="rooms-icon-button" title="Edit room" onClick={() => openEditRoom(room)}>
                          <Pencil size={15} />
                        </button>
                        <button className="rooms-icon-button danger" title="Delete room" onClick={() => handleDeleteRoom(room)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <AnimatePresence>
        {showRoomModal && (
          <motion.div
            className="rooms-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget) closeRoomModal();
            }}
          >
            <motion.div
              className="rooms-modal"
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
            >
              <div className="rooms-modal-heading">
                <div>
                  <span>ROOM INVENTORY</span>
                  <h3>{editingRoom ? "Edit Room Details" : "Add a New Room"}</h3>
                  <p>Enter the information for this room.</p>
                </div>
                <button onClick={closeRoomModal} disabled={saving} aria-label="Close">
                  <X size={20} />
                </button>
              </div>

              <form className="rooms-form" onSubmit={handleRoomSubmit}>
                <div className="rooms-field-label">
                  <span>How would you like to identify this room? *</span>
                  <small>Choose the format that suits your hotel.</small>
                </div>

                <div className="rooms-identifier-options">
                  <button
                    type="button"
                    className={identifierType === "number" ? "selected" : ""}
                    onClick={() => setIdentifierType("number")}
                  >
                    <Hash size={18} />
                    <span><strong>Room Number</strong><small>Example: 101, 202</small></span>
                    {identifierType === "number" && <CheckCircle2 size={17} />}
                  </button>
                  <button
                    type="button"
                    className={identifierType === "name" ? "selected" : ""}
                    onClick={() => setIdentifierType("name")}
                  >
                    <Type size={18} />
                    <span><strong>Room Name</strong><small>Example: Royal Suite</small></span>
                    {identifierType === "name" && <CheckCircle2 size={17} />}
                  </button>
                </div>

                <label>
                  {identifierType === "number" ? "Room Number *" : "Room Name *"}
                  <input
                    value={roomForm.room_number}
                    onChange={event => setRoomForm({ ...roomForm, room_number: event.target.value })}
                    placeholder={identifierType === "number" ? "e.g. 101 or 205" : "e.g. Presidential Suite"}
                    maxLength={30}
                    required
                  />
                </label>

                <label>
                  Room Category *
                  <select
                    value={roomForm.category_id}
                    onChange={event => setRoomForm({ ...roomForm, category_id: event.target.value })}
                    required
                  >
                    <option value="">Choose a room category</option>
                    {categories.map(category => (
                      <option key={category.id} value={category.id}>
                        {category.name} — {formatPrice(category.default_price)} / night
                      </option>
                    ))}
                  </select>
                </label>

                <div className="rooms-form-row">
                  <label>
                    Floor / Location
                    <input
                      value={roomForm.floor}
                      onChange={event => setRoomForm({ ...roomForm, floor: event.target.value })}
                      placeholder="e.g. Ground floor"
                    />
                  </label>

                  <label>
                    Custom Price Per Night (₦)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={roomForm.price_override}
                      onChange={event => setRoomForm({ ...roomForm, price_override: event.target.value })}
                      placeholder="Use category price"
                    />
                  </label>
                </div>

                <div className="rooms-price-hint">
                  <Building2 size={15} />
                  Leave the custom price empty to use the selected category's default price.
                </div>

                <label>
                  Initial Room Status
                  <select
                    value={roomForm.status}
                    onChange={event => setRoomForm({ ...roomForm, status: event.target.value })}
                  >
                    {ROOM_STATUSES.map(status => (
                      <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Additional Notes
                  <textarea
                    rows="3"
                    value={roomForm.notes}
                    onChange={event => setRoomForm({ ...roomForm, notes: event.target.value })}
                    placeholder="Optional details about the room, facilities or special instructions..."
                  />
                </label>

                <div className="rooms-modal-actions">
                  <button type="button" className="rooms-secondary-button" onClick={closeRoomModal} disabled={saving}>
                    Cancel
                  </button>
                  <button type="submit" className="rooms-primary-button" disabled={saving}>
                    {saving ? "Saving..." : editingRoom ? "Save Room Changes" : "Add Room"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCategoryModal && (
          <motion.div
            className="rooms-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={event => {
              if (event.target === event.currentTarget && !saving) setShowCategoryModal(false);
            }}
          >
            <motion.div
              className="rooms-modal"
              initial={{ opacity: 0, y: 25, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
            >
              <div className="rooms-modal-heading">
                <div>
                  <span>ROOM CONFIGURATION</span>
                  <h3>Add Room Category</h3>
                  <p>Create a room type and set its default nightly price.</p>
                </div>
                <button onClick={() => setShowCategoryModal(false)} disabled={saving} aria-label="Close">
                  <X size={20} />
                </button>
              </div>

              <form className="rooms-form" onSubmit={handleCategorySubmit}>
                <label>
                  Category Name *
                  <input
                    value={categoryForm.name}
                    onChange={event => setCategoryForm({ ...categoryForm, name: event.target.value })}
                    placeholder="e.g. Standard, Deluxe, Executive"
                    minLength={2}
                    maxLength={100}
                    required
                  />
                </label>

                <label>
                  Default Price Per Night (₦) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={categoryForm.default_price}
                    onChange={event => setCategoryForm({ ...categoryForm, default_price: event.target.value })}
                    placeholder="e.g. 25000"
                    required
                  />
                </label>

                <label>
                  Category Description
                  <textarea
                    rows="3"
                    value={categoryForm.description}
                    onChange={event => setCategoryForm({ ...categoryForm, description: event.target.value })}
                    placeholder="Describe what this room category includes..."
                  />
                </label>

                <div className="rooms-modal-actions">
                  <button type="button" className="rooms-secondary-button" onClick={() => setShowCategoryModal(false)} disabled={saving}>
                    Cancel
                  </button>
                  <button type="submit" className="rooms-primary-button" disabled={saving}>
                    {saving ? "Saving..." : "Create Category"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
